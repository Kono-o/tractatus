import { normalizeUsername } from '$lib/api/credentials';
import { getEssay } from '$lib/api/queries';
import { publicRpc } from '$lib/api/rpc';
import { readTime } from '$lib/format';
import { avatar, clip, found, heading, passage, png, seedOf, sheet, signature, spread, titleSize } from '$lib/server/og';
import type { RequestHandler } from './$types';

/** An essay: a pamphlet bound in its author's endpaper. */
export const GET: RequestHandler = async ({ params, url, fetch }) => {
	const essay = await found(getEssay(publicRpc(fetch), normalizeUsername(params.username), params.slug));
	const title = clip(essay.title || 'Untitled', 160);
	return png(
		spread(
			sheet(seedOf(essay.author), 168, 630),
			[
				heading(title, titleSize(title, 100)),
				essay.excerpt ? passage(clip(essay.excerpt, title.length > 70 ? 110 : 150), 33, { marginTop: 26 }) : null
			],
			signature(await avatar(essay.author, 52), essay.author.username, `${readTime(essay.wordCount).replace(/~|s$/g, '')} read`)
		),
		url.searchParams.has('v')
	);
};
