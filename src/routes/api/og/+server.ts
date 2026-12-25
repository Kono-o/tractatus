import { bookplate, png } from '$lib/server/og';
import type { RequestHandler } from './$types';

/** The site's own pages. Anything else asked for gets the front door. */
const PAGES: Record<string, [title: string, line: string]> = {
	home: ['Write. Read. Keep a record.', 'Essays, and the books behind them.'],
	books: ['What readers are finishing', 'And what they made of it.'],
	about: ['A quiet place to write', 'And to keep a record of what you read.'],
	privacy: ['What we keep about you', 'Very little, and here is all of it.'],
	terms: ['The terms', 'Short, so please read them.']
};

export const GET: RequestHandler = ({ url }) => {
	const asked = url.searchParams.get('of') ?? '';
	const name = Object.hasOwn(PAGES, asked) ? asked : 'home';
	return png(bookplate(`tractatus-${name}`, ...PAGES[name]), false);
};
