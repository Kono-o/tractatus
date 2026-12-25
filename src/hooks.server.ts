import type { Handle, HandleServerError } from '@sveltejs/kit';

/** Content-Security-Policy is set in svelte.config.js, where SvelteKit can add its nonces. */
export const handle: Handle = async ({ event, resolve }) => {
	const response = await resolve(event, {
		preload: ({ type, path }) => type === 'js' || type === 'css' || (type === 'font' && /(dm-serif-display|inter|source-serif-4)-latin-400-normal.*\.woff2$/.test(path))
	});
	if (!event.url.pathname.startsWith('/api/')) {
		response.headers.set('x-frame-options', 'DENY');
		response.headers.set('permissions-policy', 'camera=(self), microphone=(), geolocation=(), browsing-topics=()');
	}
	response.headers.set('x-content-type-options', 'nosniff');
	response.headers.set('referrer-policy', 'strict-origin-when-cross-origin');
	return response;
};

/** The reader gets a reference; the log line with the same reference has the reason. */
export const handleError: HandleServerError = ({ error, event, status }) => {
	if (status === 404) return { message: 'There is nothing at this address.' };
	const id = crypto.randomUUID().slice(0, 8);
	const { message, stack } = error instanceof Error ? error : { message: String(error), stack: undefined };
	console.error(JSON.stringify({ source: 'server', id, message, stack, route: event.route.id, method: event.request.method }));
	return { message: `Something went wrong on our side. If it keeps happening, quote ${id}.` };
};
