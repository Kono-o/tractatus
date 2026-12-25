import type { User } from '@supabase/supabase-js';
import { getSupabase, rpc } from './supabase';
import { isConfigured } from './rpc';
import { myProfile } from './queries';
import { resetPassword } from './mutations';
import type { MyProfile } from './schema';
import { authEmail, authErrorMessage, normalizeUsername, passwordProblem, usernameProblem } from './credentials';

const CACHE_KEY = 'tractatus:me';

/**
 * Who is signed in. The session lives in the browser only, so server-rendered pages are identical
 * for everyone and this store fills in the personal parts after hydration.
 */
class Auth {
	/** False until the stored session has been read. Render neither "sign in" nor a name before that. */
	ready = $state(false);
	user = $state.raw<User | null>(null);
	profile = $state.raw<MyProfile | null>(null);

	readonly signedIn = $derived(this.user !== null);
	readonly userId = $derived(this.user?.id ?? null);
	readonly username = $derived(this.profile?.username ?? null);

	#started = false;
	#generation = 0;

	start(): void {
		if (this.#started || typeof window === 'undefined') return;
		this.#started = true;
		if (!isConfigured) {
			this.ready = true;
			return;
		}

		const { auth } = getSupabase();
		// Fires INITIAL_SESSION straight away, then on every change in any tab. It must stay
		// synchronous: awaiting a Supabase call inside it deadlocks on the auth lock.
		auth.onAuthStateChange((event, session) => {
			const next = session?.user ?? null;
			const changed = next?.id !== this.user?.id;
			this.user = next;
			if (!next) this.#setProfile(null);
			else if (changed) {
				this.#restoreProfile(next.id);
				setTimeout(() => void this.refreshProfile(), 0);
			}
			this.ready = true;
		});
	}

	async refreshProfile(): Promise<void> {
		const generation = ++this.#generation;
		if (!this.user) return;
		try {
			const profile = await myProfile();
			// A slower answer for an account that has since signed out must not win.
			if (generation === this.#generation && this.user && profile) this.#setProfile(profile);
		} catch {
			// The cached card, if any, stays. Every page reports its own load failures.
		}
	}

	async signIn(username: string, password: string): Promise<void> {
		if (usernameProblem(username) || !password) throw new Error('Incorrect username or password.');
		await this.#run(() => getSupabase().auth.signInWithPassword({ email: authEmail(username), password }));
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
		const name = normalizeUsername(username);
		const problem = usernameProblem(name);
		if (problem) throw new Error(problem);
		try {
			await rpc('rename_username', { p_new_username: name });
		} catch (error) {
			throw new Error(authErrorMessage(error));
		}
		if (this.profile) this.#setProfile({ ...this.profile, username: name });
		// The sign-in address moved with the name; pick up a token that says so.
		void getSupabase().auth.refreshSession();
		return name;
	}

	async changePassword(password: string): Promise<void> {
		const problem = passwordProblem(password);
		if (problem) throw new Error(problem);
		await this.#run(() => getSupabase().auth.updateUser({ password }));
	}

	async signOut(scope: 'local' | 'global' = 'local'): Promise<void> {
		const { error } = await getSupabase().auth.signOut({ scope });
		if (error && scope === 'global') throw new Error(authErrorMessage(error));
		this.user = null;
		this.#setProfile(null);
	}

	/** After the row in auth.users is gone there is no session left to end on the server. */
	async forget(): Promise<void> {
		await this.signOut('local').catch(() => {});
	}

	patchProfile(patch: Partial<MyProfile>): void {
		if (this.profile) this.#setProfile({ ...this.profile, ...patch });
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
		try {
			const cached = JSON.parse(localStorage.getItem(CACHE_KEY) ?? 'null') as MyProfile | null;
			this.profile = cached?.userId === userId ? cached : null;
		} catch {
			this.profile = null;
		}
	}
}

export const auth = new Auth();
