import { normalizeUsername } from '$lib/api/credentials';
import { getProfile } from '$lib/api/queries';
import { publicRpc } from '$lib/api/rpc';
import { count, monthYear } from '$lib/format';
import { avatar, box, card, colors, found, png } from '$lib/server/og';
import type { RequestHandler } from './$types';

export const GET: RequestHandler = async ({ params, url, fetch }) => {
	const profile = await found(getProfile(publicRpc(fetch), normalizeUsername(params.username)));
	return png(
		card(
			box(
				{ alignItems: 'center', gap: 48 },
				await avatar(profile, 190),
				box(
					{ flexDirection: 'column', gap: 14 },
					box({ fontFamily: 'DM', fontSize: profile.username.length > 14 ? 64 : 88, lineHeight: 1.05 }, profile.username),
					box({ fontFamily: 'Serif', fontSize: 34, color: colors.muted }, `${count(profile.essayCount, 'essay')}, ${count(profile.logCount, 'book')} logged`)
				)
			),
			profile.finishedThisYear ? `${count(profile.finishedThisYear, 'book')} finished this year` : `@${profile.username}`,
			profile.joinedAt ? `Since ${monthYear(profile.joinedAt)}` : null
		),
		url.searchParams.has('v')
	);
};
