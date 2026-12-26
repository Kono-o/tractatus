import { asMarkdown } from '$lib/server/api/document';
import type { RequestHandler } from './$types';

/** All of /developers in one file, for a program that reads: an AI assistant, mostly. */
export const GET: RequestHandler = ({ url }) =>
	new Response(asMarkdown(url.origin), { headers: { 'content-type': 'text/markdown; charset=utf-8', 'cache-control': 'public, max-age=0, s-maxage=3600' } });
