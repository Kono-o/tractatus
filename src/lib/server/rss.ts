import { escapeHtml } from '$lib/markdown/grammar';

export interface RssItem {
	title: string;
	path: string;
	author: string;
	date: string | null;
	html: string;
	cover?: string | null;
}

/** XML forbids most control characters and lone surrogates, even escaped, and one of them breaks the whole feed. */
// eslint-disable-next-line no-control-regex
const stripInvalid = (text: string) => text.replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f\ufffe\uffff]|[\ud800-\udbff](?![\udc00-\udfff])|(?<![\ud800-\udbff])[\udc00-\udfff]/g, '');
const xml = (text: string) => escapeHtml(stripInvalid(text));

const pubDate = (iso: string | null) => {
	if (!iso) return '';
	const parsed = new Date(iso);
	return Number.isFinite(parsed.getTime()) ? `<pubDate>${parsed.toUTCString()}</pubDate>` : '';
};

export function rss(origin: string, self: string, channel: { title: string; path: string; description: string }, items: RssItem[]): Response {
	const entries = items
		.map(
			(i) =>
				`<item><title>${xml(i.title || 'Untitled')}</title><link>${xml(origin + i.path)}</link><guid isPermaLink="true">${xml(origin + i.path)}</guid>` +
				`<dc:creator>${xml(i.author)}</dc:creator>${pubDate(i.date)}` +
				`<description>${xml(`${i.cover ? `<p><img src="${escapeHtml(stripInvalid(i.cover))}" alt=""></p>` : ''}${i.html}`)}</description></item>`
		)
		.join('');
	const body =
		'<?xml version="1.0" encoding="UTF-8"?><rss version="2.0" xmlns:atom="http://www.w3.org/2005/Atom" xmlns:dc="http://purl.org/dc/elements/1.1/"><channel>' +
		`<title>${xml(channel.title)}</title><link>${xml(origin + channel.path)}</link><description>${xml(channel.description)}</description>` +
		`<atom:link href="${xml(origin + self)}" rel="self" type="application/rss+xml"/><language>en</language>${entries}</channel></rss>`;
	return new Response(body, {
		headers: { 'content-type': 'application/rss+xml; charset=utf-8', 'cache-control': 'public, max-age=0, s-maxage=900, stale-while-revalidate=3600' }
	});
}
