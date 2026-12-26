import { getFeed } from '$lib/api/queries';
import { publicRpc } from '$lib/api/rpc';
import { essayHref } from '$lib/links';
import { required } from '$lib/load';
import { renderLead } from '$lib/markdown/lead';
import { rss } from '$lib/server/rss';
import type { RequestHandler } from './$types';

/** The latest essays by everyone: their openings, and a link to the rest. */
export const GET: RequestHandler = async ({ url, fetch }) => {
	const feed = await required(getFeed(publicRpc(fetch), { kind: 'essay', limit: 30 }), '');
	const items = feed.items.flatMap((e) =>
		e.kind === 'essay'
			? [{ title: e.title, path: essayHref(e.author.username, e.slug), author: `@${e.author.username}`, date: e.publishedAt, html: renderLead(e.lead), cover: e.cover?.url }]
			: []
	);
	return rss(url.origin, '/feed.xml', { title: 'Tractatus', path: '/', description: 'Essays from readers on Tractatus.' }, items);
};
