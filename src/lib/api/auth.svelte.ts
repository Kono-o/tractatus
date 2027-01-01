import type { Session, User } from '@supabase/supabase-js';
import { net } from '$lib/offline/net.svelte';
import { forgetUnsent } from '$lib/offline/unsent';
import { getSupabase, rpc, storedSession } from './supabase';
import { isConfigured, supabaseKey, supabaseUrl } from './rpc';
import { myProfile } from './queries';
import { resetPassword } from './mutations';
import type { MyProfile } from './schema';
import { authEmail, authErrorMessage, authenticator, halfway, normalizeUsername, passwordProblem, usernameProblem } from './credentials';

const CACHE_KEY = 'tractatus:me';

/** Which sessions to end. */
export type SignOutFrom = 'here' | 'others' | 'everywhere';

/**
 * Who is signed in. The session lives in the browser only, so server-rendered pages are identical
 * for everyone and this store fills in the personal parts after hydration.
 */
class Auth {
	/** False until the stored session has been read. Render neither "sign in" nor a name before that. */
	ready = $state(false);
	user = $state.raw<User | null>(null);
	profile = $state.raw<MyProfile | null>(null);

	/** Their password was right, and the code from their app is still to come. Until then nobody is signed in. */
	pending = $state.raw<User | null>(null);

	readonly signedIn = $derived(this.user !== null);
	readonly userId = $derived(this.user?.id ?? null);
	readonly username = $derived(this.profile?.username ?? null);
	/** Signing in asks for a code as well. */
	readonly twoFactor = $derived(authenticator(this.user) !== undefined);

	#started = false;
	#generation = 0;
	/** The reader asked for this session to end. */
	#leaving = false;

	/** `onlost` is told when a session ends that nobody here has ended: from another device, or by itself. */
	start(onlost?: () => void): void {
		if (this.#started || typeof window === 'undefined') return;
		this.#started = true;
		if (!isConfigured) {
			this.ready = true;
			return;
		}

		const { auth } = getSupabase();
		// Fires INITIAL_SESSION straight away, then on every change in any tab. It must stay
		// synchronous: awaiting a Supabase call inside it deadlocks on the auth lock.
		let heard = false;
		let token: string | undefined;
		let checking: string | undefined;
		let removed: string | undefined;
		// A still-valid access token can outlive its user or its server-side session.
		// Read the verdict before letting the SDK clear anything: the account may have
		// changed in this tab or another one while the request was in flight.
		const verify = async () => {
			const reader = this.userId ?? this.pending?.id;
			const current = token;
			if (!reader || !current || checking === current || this.#leaving || document.hidden || !navigator.onLine) return;
			checking = current;
			try {
				const response = await fetch(`${supabaseUrl}/auth/v1/user`, {
					headers: { apikey: supabaseKey, authorization: `Bearer ${current}`, 'X-Supabase-Api-Version': '2024-01-01' },
					cache: 'no-store', signal: AbortSignal.timeout(10_000)
				});
				if (![401, 403, 404].includes(response.status)) return;
				const body = await response.json();
				const reason = body?.code ?? body?.error_code;
				if (reason !== 'user_not_found' && reason !== 'session_not_found') return;
				const { data, error } = await auth.getSession();
				if (error || token !== current || this.#leaving || data.session?.access_token !== current || data.session.user.id !== reader) return;
				if (reason === 'user_not_found') removed = reader;
				await auth.signOut({ scope: 'local' });
			} catch {
				// A timeout, outage or unreadable response says nothing about the account.
			} finally {
				if (checking === current) checking = undefined;
				if (removed === reader) removed = undefined;
			}
		};
		const ask = () => void verify();
		const take = (event: string, session: Session | null) => {
			// At the start this means that there is none, or that it could not be renewed for want of a connection.
			if (event === 'INITIAL_SESSION') session ??= storedSession();
			heard = true;
			const previous = token;
			token = session?.access_token;
			if (token && !previous) setTimeout(ask, 0);
			this.pending = halfway(session) ? session!.user : null;
			const next = this.pending ? null : (session?.user ?? null);
			const changed = next?.id !== this.user?.id;
			// At the start nobody is known yet, but whoever was here last has left their card.
			const lost = event === 'SIGNED_OUT' && !this.#leaving && (this.user !== null || this.#cached() !== null);
			if (!next && this.user) {
				const deleted = removed === this.user.id;
				if (deleted) forgetUnsent(this.user.id);
				void net.forget(this.user.id, this.#leaving || deleted);
			}
			this.user = next;
			void net.follow(next?.id ?? null);
			if (!next) this.#setProfile(null);
			else if (changed) {
				this.#restoreProfile(next.id);
				setTimeout(() => void this.refreshProfile(), 0);
			}
			this.ready = true;
			if (lost) onlost?.();
		};
		auth.onAuthStateChange(take);
		// Renewing one is tried for half a minute. Whoever was here last need not wait for that.
		setTimeout(() => !heard && storedSession() && take('INITIAL_SESSION', null), navigator.onLine ? 2500 : 0);

		document.addEventListener('visibilitychange', ask);
		window.addEventListener('online', ask);
		window.addEventListener('pageshow', ask);
		setInterval(ask, 60_000);
	}

	async refreshProfile(): Promise<void> {
		const generation = ++this.#generation;
		const id = this.userId;
		if (!id) return;
		try {
			const profile = await myProfile();
			// A slower answer for an account that has since signed out must not win. A newer request
			// that is still out does, unless there is no name to show until it is back.
			if (profile && this.userId === id && (generation === this.#generation || !this.profile)) this.#setProfile(profile);
		} catch {
			// The cached card, if any, stays. Every page reports its own load failures.
		}
	}

	async signIn(username: string, password: string): Promise<void> {
		if (usernameProblem(username) || !password) throw new Error('Incorrect username or password.');
		await this.#run(() => getSupabase().auth.signInWithPassword({ email: authEmail(username), password }));
	}

	/** The second half of signing in, for whoever has an authenticator app. */
	async enterCode(code: string): Promise<void> {
		await this.#verify(authenticator(this.pending)?.id, code);
	}

	/** The key to give to an authenticator app. It counts once `finishTwoFactor` has seen a code from it. */
	async beginTwoFactor(): Promise<{ id: string; secret: string }> {
		const { mfa } = getSupabase().auth;
		let made: { id: string; secret: string } | undefined;
		await this.#run(async () => {
			const { data, error } = await mfa.listFactors();
			if (error) return { error };
			// What was begun before and never finished.
			for (const one of data.all) if (one.status === 'unverified') await mfa.unenroll({ factorId: one.id });
			const result = await mfa.enroll({ factorType: 'totp', friendlyName: 'Authenticator app', issuer: 'Tractatus' });
			if (result.data) made = { id: result.data.id, secret: result.data.totp.secret };
			return result;
		});
		return made!;
	}

	/** Every other session ends with this, as none of them has given a code. */
	finishTwoFactor(id: string, code: string): Promise<void> {
		return this.#verify(id, code);
	}

	async stopTwoFactor(code: string): Promise<void> {
		const id = authenticator(this.user)?.id;
		await this.#verify(id, code);
		const { auth } = getSupabase();
		await this.#run(() => auth.mfa.unenroll({ factorId: id! }));
		await this.#run(() => auth.refreshSession());
	}

	#verify(factorId: string | undefined, code: string): Promise<void> {
		if (!factorId) throw new Error('Your session expired. Sign in again.');
		return this.#run(() => getSupabase().auth.mfa.challengeAndVerify({ factorId, code: code.replace(/\D/g, '') }));
	}

	async signUp(username: string, password: string): Promise<void> {
		const name = normalizeUsername(username);
		const problem = usernameProblem(name) ?? passwordProblem(password);
		if (problem) throw new Error(problem);
		if ((await this.availability(name)) === false) throw new Error('That username is taken.');
		await this.#run(async () => {
			const result = await getSupabase().auth.signUp({
				email: authEmail(name),
				password,
				options: { data: { username: name } }
			});
			// Supabase disguises an existing account as a user with no identities.
			if (!result.error && !result.data.session) throw new Error('already registered');
			return result;
		});
	}

	/** With a recovery code. The code is spent and every session ended, so this signs in again. */
	async resetPassword(username: string, code: string, password: string): Promise<void> {
		const result = await resetPassword(normalizeUsername(username), code, password);
		if (!result.ok) throw new Error(result.message);
		await this.signIn(username, password);
	}

	/** Null when it could not be checked; the database has the final say either way. */
	async availability(username: string): Promise<boolean | null> {
		try {
			return await rpc<boolean>('is_username_available', { p_username: normalizeUsername(username) });
		} catch {
			return null;
		}
	}

	async rename(username: string): Promise<string> {
		const reader = this.userId;
		const name = normalizeUsername(username);
		const problem = usernameProblem(name);
		if (problem) throw new Error(problem);
		try {
			await rpc('rename_username', { p_new_username: name });
		} catch (error) {
			throw new Error(authErrorMessage(error));
		}
		if (this.userId !== reader) return name;
		this.patchProfile({ username: name });
		// The sign-in address moved with the name; pick up a token that says so.
		void getSupabase().auth.refreshSession();
		return name;
	}

	async changePassword(password: string): Promise<void> {
		const problem = passwordProblem(password);
		if (problem) throw new Error(problem);
		await this.#run(() => getSupabase().auth.updateUser({ password }));
	}

	/** Here it always works. For other devices the server has to be reached, and this throws when it is not. */
	async signOut(where: SignOutFrom = 'here'): Promise<void> {
		const { auth } = getSupabase();
		const reader = this.userId;
		if (where !== 'here') {
			// With a session that is over already, Supabase ends none of the others and does not say so.
			const { error } = await auth.getUser();
			if (error) throw new Error(authErrorMessage(error));
		}
		if (this.userId !== reader) return;
		this.#leaving = where !== 'others';
		try {
			const { error } = await auth.signOut({ scope: ({ here: 'local', others: 'others', everywhere: 'global' } as const)[where] });
			if (error && where !== 'here') throw new Error(authErrorMessage(error));
			if (where === 'others') return;
			// SIGNED_OUT can already have cleared this.user before signOut resolves.
			if (reader) forgetUnsent(reader);
			if (this.userId && this.userId !== reader) return;
			if (this.user) void net.forget(this.user.id, true);
			void net.follow(null);
			this.user = this.pending = null;
			this.#setProfile(null);
		} finally {
			this.#leaving = false;
		}
	}

	/** After the row in auth.users is gone there is no session left to end on the server. */
	async forget(): Promise<void> {
		await this.signOut().catch(() => {});
	}

	patchProfile(patch: Partial<MyProfile>): void {
		if (!this.profile) return;
		this.#generation++;
		this.#setProfile({ ...this.profile, ...patch });
	}

	async #run(call: () => Promise<{ error: Error | null }>): Promise<void> {
		try {
			const { error } = await call();
			if (error) throw error;
		} catch (error) {
			throw new Error(authErrorMessage(error));
		}
	}

	#setProfile(profile: MyProfile | null): void {
		this.profile = profile;
		if (!profile) this.#generation++;
		try {
			if (profile) localStorage.setItem(CACHE_KEY, JSON.stringify(profile));
			else localStorage.removeItem(CACHE_KEY);
		} catch {
			/* storage is a nicety here */
		}
	}

	/** Shows the reader's own name and avatar immediately on a return visit. */
	#restoreProfile(userId: string): void {
		const cached = this.#cached();
		this.profile = cached?.userId === userId ? cached : null;
	}

	#cached(): MyProfile | null {
		try {
			return JSON.parse(localStorage.getItem(CACHE_KEY) ?? 'null') as MyProfile | null;
		} catch {
			return null;
		}
	}
}

export const auth = new Auth();
