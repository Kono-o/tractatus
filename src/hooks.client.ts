import type { HandleClientError } from '@sveltejs/kit';
import { page } from '$app/state';
import { ApiError } from '$lib/api/errors';
import { isNativeApp } from '$lib/native';
import { fillIn } from '$lib/older';

fillIn();

let left = 5;
const seen = new Set<string>();

function report(error: unknown): void {
	// Being offline is not a bug, and the Android app has no server of its own to tell.
	if (import.meta.env.DEV || error instanceof ApiError || isNativeApp()) return;
	const { message, stack } = error instanceof Error ? error : { message: String(error), stack: undefined };
	if (left <= 0 || seen.has(message)) return;
	left--;
	seen.add(message);
	navigator.sendBeacon?.('/api/errors', JSON.stringify({ message: message.slice(0, 500), stack: stack?.slice(0, 3500), route: page.route.id, version: __APP_VERSION__ }));
}

export const handleError: HandleClientError = ({ error, status }) => {
	console.error(error);
	if (status !== 404) report(error);
	return { message: status === 404 ? 'There is nothing at this address.' : 'Something went wrong on this page.' };
};

addEventListener('error', (event) => event.error && report(event.error));
addEventListener('unhandledrejection', (event) => report(event.reason));
