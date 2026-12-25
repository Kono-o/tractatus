import { normalizeUsername } from '$lib/api/credentials';
import { getEssay } from '$lib/api/queries';
import { publicRpc } from '$lib/api/rpc';
import { longDate, readTime } from '$lib/format';
import { avatar, box, card, clip, colors, found, png, titleSize } from '$lib/server/og';
import type { RequestHandler } from './$types';

export const GET: RequestHandler = async ({ params, url, fetch }) => {
	const essay = await found(getEssay(publicRpc(fetch), normalizeUsername(params.username), params.slug));
	const title = clip(essay.title || 'Untitled', 160);
	return png(
		card(
			box(
				{ flexDirection: 'column', gap: 26, width: '100%' },
				box({ fontFamily: 'DM', fontSize: titleSize(title), lineHeight: 1.12 }, title),
				essay.excerpt ? box({ fontFamily: 'Serif', fontSize: 30, lineHeight: 1.5, color: colors.muted }, clip(essay.excerpt, title.length > 70 ? 110 : 170)) : null
			),
			box({ alignItems: 'center', gap: 16 }, await avatar(essay.author, 44), essay.author.username),
			[longDate(essay.publishedAt), readTime(essay.wordCount).replace('~', '') + ' read'].filter(Boolean).join('  ·  ')
		),
		url.searchParams.has('v')
	);
};
