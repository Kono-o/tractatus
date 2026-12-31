import { PAGES } from '$lib/api/docs';
import { getFeed, getPopularTags, getRecentLists } from '$lib/api/queries';
import { publicRpc } from '$lib/api/rpc';
import { bookHref, essayHref, listHref, profileHref, reviewHref, tagHref } from '$lib/links';
import { escapeHtml } from '$lib/markdown/grammar';
import type { RequestHandler } from './$types';

export const GET: RequestHandler = async ({ url, fetch }) => {
	const call = publicRpc(fetch);
	const entries = new Map<string, string | null>(['/', '/books', '/about', '/app', ...PAGES.map((p) => p.href), '/privacy', '/terms'].map((path) => [path, null]));

	const walk = async (kind: 'essay' | 'log') => {
		let cursor: string | null = null;
		for (let i = 0; i < 20; i++) {
			const page = await getFeed(call, { kind, limit: 60, cursor });
			for (const item of page.items) {
				entries.set(profileHref(item.author.username), null);
				if (item.kind === 'essay') entries.set(essayHref(item.author.username, item.slug), item.publishedAt);
				else {
					entries.set(bookHref(item.bookId), null);
					// A rating alone is too thin a page to send anyone to.
					if (item.review) entries.set(reviewHref(item.author.username, item.bookId), item.createdAt);
				}
			}
			cursor = page.nextCursor;
			if (!page.hasMore || !cursor) break;
		}
	};
	const extras = async () => {
		const [tags, lists] = await Promise.all([getPopularTags(call, 50), getRecentLists(call, 50)]);
		for (const { tag } of tags) entries.set(tagHref(tag), null);
		for (const list of lists) entries.set(listHref(list.author.username, list.slug), list.updatedAt);
	};
	// The site map is worth having without them.
	await Promise.all([walk('essay').catch(() => {}), walk('log').catch(() => {}), extras().catch(() => {})]);

	const body = [...entries]
		.map(([path, date]) => {
			const parsed = date ? new Date(date) : null;
			const lastmod = parsed && Number.isFinite(parsed.getTime()) ? `<lastmod>${parsed.toISOString()}</lastmod>` : '';
			return `<url><loc>${escapeHtml(url.origin + path)}</loc>${lastmod}</url>`;
		})
		.join('');
	return new Response(`<?xml version="1.0" encoding="UTF-8"?><urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">${body}</urlset>`, {
		headers: { 'content-type': 'application/xml', 'cache-control': 'public, max-age=0, s-maxage=3600' }
	});
};
