import { readCapped } from '$lib/server/uploads';
import type { RequestHandler } from './$types';

const LIMIT = 6000;
const text = (value: unknown, max: number) => (typeof value === 'string' ? value.slice(0, max) : undefined);

/**
 * Failures in readers' browsers, written to the server log where failures here already are. Only
 * the message, stack, route and version: nothing about who it happened to.
 */
export const POST: RequestHandler = async ({ request, url }) => {
	if (request.headers.get('origin') !== url.origin) return new Response(null, { status: 403 });
	const raw = await readCapped(request, LIMIT);
	if (!raw) return new Response(null, { status: raw === null ? 413 : 400 });
	try {
		const report = JSON.parse(new TextDecoder().decode(raw));
		if (!report || typeof report !== 'object') return new Response(null, { status: 400 });
		console.error(
			JSON.stringify({ source: 'browser', message: text(report.message, 500), stack: text(report.stack, 4000), route: text(report.route, 200), version: text(report.version, 20) })
		);
	} catch {
		return new Response(null, { status: 400 });
	}
	return new Response(null, { status: 204 });
};
