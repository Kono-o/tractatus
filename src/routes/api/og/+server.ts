import { box, card, colors, png } from '$lib/server/og';
import type { RequestHandler } from './$types';

export const GET: RequestHandler = () =>
	png(
		card(
			box(
				{ flexDirection: 'column', gap: 24 },
				box({ fontFamily: 'DM', fontSize: 84, lineHeight: 1.08 }, 'Write. Read. Keep a record.'),
				box({ fontFamily: 'Serif', fontSize: 32, color: colors.muted }, 'Essays, and the books behind them.')
			),
			'Essays, reviews, reading diaries',
			null
		),
		false
	);
