export type ApiErrorKind = 'offline' | 'unauthorized' | 'forbidden' | 'notFound' | 'config' | 'server';

const MESSAGES: Record<ApiErrorKind, string> = {
	offline: 'You appear to be offline. Reconnect and try again.',
	unauthorized: 'Your session expired. Sign in again.',
	forbidden: 'You do not have access to this.',
	notFound: 'That no longer exists.',
	config: 'This app is not connected to a database yet.',
	server: 'The server had trouble with that request. Try again in a moment.'
};

/**
 * A failure around a call: transport, session or configuration. A refusal from the database (stale
 * draft, bad date, rate limit) is a successful round trip and comes back as an `{ok:false}`
 * envelope instead.
 */
export class ApiError extends Error {
	constructor(
		readonly kind: ApiErrorKind,
		/** Raw upstream message. For logs and for matching; never shown as-is. */
		readonly detail = '',
		readonly status = 0
	) {
		super(MESSAGES[kind]);
		this.name = 'ApiError';
	}
}

export function classify(status: number, code = ''): ApiErrorKind {
	if (status === 0) return 'offline';
	if (status === 401 || code === 'PGRST301' || code === 'PGRST303') return 'unauthorized';
	if (status === 403 || code === '42501') return 'forbidden';
	return 'server';
}

/** Something a person can read, whatever was thrown. */
export function errorMessage(error: unknown, fallback = 'Something went wrong. Try again.'): string {
	if (error instanceof ApiError) return error.message;
	return error instanceof Error && error.message ? error.message : fallback;
}
