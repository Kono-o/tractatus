import type { Session, User } from '@supabase/supabase-js';
import { ApiError } from './errors';

export const USERNAME = { min: 3, max: 24 };
export const PASSWORD = { min: 6, max: 72 };

/**
 * An account is a username and a password. Supabase identifies people by email, so the username is
 * mapped onto an address at a reserved domain that can never receive mail and is never displayed.
 */
export const authEmail = (username: string) => `tr_${normalizeUsername(username)}@example.com`;

export const normalizeUsername = (raw: string) => raw.trim().replace(/^@/, '').toLowerCase();

/** Null when acceptable; otherwise what to fix. */
export function usernameProblem(raw: string): string | null {
	const username = normalizeUsername(raw);
	if (username.length < USERNAME.min) return `Use at least ${USERNAME.min} characters.`;
	if (username.length > USERNAME.max) return `Use at most ${USERNAME.max} characters.`;
	if (!/^[a-z0-9_-]+$/.test(username)) return 'Use only letters, numbers, underscores and hyphens.';
	return null;
}

export function passwordProblem(raw: string): string | null {
	if ([...raw].length < PASSWORD.min) return `Use at least ${PASSWORD.min} characters.`;
	// bcrypt reads 72 bytes and silently ignores the rest.
	if (new TextEncoder().encode(raw).length > PASSWORD.max) return `Use at most ${PASSWORD.max} bytes. Some characters take more than one byte.`;
	return null;
}

/** Turns the auth server's vocabulary, and the username RPCs' exceptions, into an instruction. */
export function authErrorMessage(error: unknown): string {
	if (error instanceof ApiError && error.kind === 'offline') return error.message;
	const raw = error instanceof ApiError ? error.detail : error instanceof Error ? error.message : String(error ?? '');
	const code = typeof (error as { code?: unknown })?.code === 'string' ? (error as { code: string }).code : '';
	const text = `${code} ${raw}`.toLowerCase();
	const has = (...needles: string[]) => needles.some((needle) => text.includes(needle));

	if (has('mfa_verification', 'mfa_challenge_expired', 'invalid totp')) return 'That code is not right. It changes every 30 seconds, so try the one showing now.';
	if (has('insufficient_aal')) return 'Sign in again with a code from your authenticator app first.';
	if (has('_not_enabled')) return 'Two-factor authentication is not available right now.';
	if (has('invalid_credentials', 'invalid login')) return 'Incorrect username or password.';
	if (has('already registered', 'already exists', 'already taken', 'user_already_exists', '23505')) return 'That username is taken.';
	if (has('reserved')) return 'That name belongs to a page on this site. Try another.';
	if (has('invalid username')) return 'Use 3–24 letters, numbers, underscores or hyphens.';
	if (has('too many renames')) return 'You have renamed several times today. Try again tomorrow.';
	if (has('rate limit', 'rate_limit', 'too many')) return 'Too many attempts. Wait a minute and try again.';
	if (has('same_password', 'different from the old')) return 'That is already your password.';
	if (has('weak_password', 'weak password', 'pwned')) return 'That password is too easy to guess. Try a longer one.';
	if (has('signup_disabled', 'signups not allowed')) return 'New accounts are closed right now.';
	if (has('failed to fetch', 'network', 'load failed')) return 'You appear to be offline. Reconnect and try again.';
	if (has('not authenticated', 'session')) return 'Your session expired. Sign in again.';
	return 'That did not work. Try again in a moment.';
}

/** The authenticator app this account asks for a code from. */
export const authenticator = (user: User | null | undefined) => user?.factors?.find((one) => one.factor_type === 'totp' && one.status === 'verified');

/** The password was right, and the code is still to come. The database turns such a session away. */
export function halfway(session: Pick<Session, 'user' | 'access_token'> | null): boolean {
	if (!session || !authenticator(session.user)) return false;
	try {
		const raw = session.access_token.split('.')[1]?.replace(/-/g, '+').replace(/_/g, '/');
		if (!raw) return true;
		const part = raw.padEnd(Math.ceil(raw.length / 4) * 4, '=');
		return (JSON.parse(atob(part)) as { aal?: string }).aal !== 'aal2';
	} catch {
		return true;
	}
}

/** Password changes make sense only for accounts that have one. */
export function hasPassword(user: User | null): boolean {
	return Boolean(user?.identities?.some((i) => i.provider === 'email') ?? user?.app_metadata?.provider === 'email');
}
