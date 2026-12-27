import { getEssay, getProfile, listEssays } from '$lib/api/queries';
import { publicRpc } from '$lib/api/rpc';
import { essayHref, profileHref } from '$lib/links';
import { required, settle, usernameParam } from '$lib/load';
import { renderMarkdown } from '$lib/markdown/render';
import { rss } from '$lib/server/rss';
import type { RequestHandler } from './$types';

/** One author's latest essays, in full. */
export const GET: RequestHandler = async (event) => {
	const username = usernameParam(event);
	const call = publicRpc(event.fetch);
	const [profile, list] = await Promise.all([
		required(getProfile(call, username), `There is no reader called @${username}.`),
		required(listEssays(call, username, { limit: 10 }), '')
	]);
	settle(event, profile.username, `${profileHref(profile.username)}/feed.xml`);
	const items = await Promise.all(
		list.items.map(async (e) => {
			const full = await getEssay(call, username, e.slug).catch(() => null);
			// Without KaTeX's stylesheet a formula reads better as its source, and nothing can be clicked. Of a book only its picture is left.
			const html = full
				? renderMarkdown(full.content).html.replace(/<button[\s\S]*?<\/button>/g, '').replace(/<span class="tome[\s\S]*?(?=<\/a>)/g, (book) => /<img[^>]*>/.exec(book)?.[0] ?? '')
				: e.excerpt;
			return { title: e.title, path: essayHref(username, e.slug), author: `@${username}`, date: e.publishedAt, html, cover: e.cover?.url };
		})
	);
	const home = profileHref(username);
	return rss(event.url.origin, `${home}/feed.xml`, { title: `@${username} on Tractatus`, path: home, description: profile.bio || `Essays by @${username}.` }, items);
};
