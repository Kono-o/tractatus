import { normalizeUsername } from '$lib/api/credentials';
import { getEssay } from '$lib/api/queries';
import { publicRpc } from '$lib/api/rpc';
import { readTime } from '$lib/format';
import { fromSeed } from '$lib/light';
import { avatar, backdrop, card, clip, found, heading, leaf, momentOf, passage, seedOf, sheaf, signature, titleSize, words } from '$lib/server/og';
import type { RequestHandler } from './$types';

/** An essay: its title over its cover, or beside its own first page. */
export const GET: RequestHandler = async ({ params, url, fetch }) => {
	const essay = await found(getEssay(publicRpc(fetch), normalizeUsername(params.username), params.slug));
	const title = clip(essay.title || 'Untitled', 150);
	const seed = seedOf(essay.author);
	const [face, behind] = await Promise.all([avatar(essay.author, 54), essay.cover ? backdrop(essay.cover) : null]);
	const signed = signature(face, essay.author.username, `${readTime(essay.wordCount).replace(/~|s$/g, '')} read`);
	const options = { versioned: url.searchParams.has('v'), missing: Boolean(essay.cover && !behind) };
	const scene = { mood: fromSeed(seed), moment: momentOf(essay.id) };
	if (behind) {
		const said = title.length < 60 && essay.summary ? passage(clip(essay.summary, 110), 32, { marginTop: 20 }) : null;
		return card(scene, words(980, [heading(title, titleSize(title, 108, 980)), said, signed], behind), options);
	}
	const solids = sheaf(seed, [await leaf(title, essay.author.username, essay.content)]);
	return card({ ...scene, solids }, words(560, [heading(title, titleSize(title, 96, 560)), signed]), options);
};
