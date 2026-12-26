import { MOODS, type Mood } from '$lib/light';
import { card, eye, heading, leaf, passage, row, sheaf, sizeOf, standing, titleSize, volume, words } from '$lib/server/og';
import type { Solid } from '$lib/server/scene';
import type { RequestHandler } from './$types';

interface SitePage {
	title: string;
	line: string;
	mood: Mood;
	things: () => Promise<Solid[]>;
}

const OPENING = 'The world is everything that is the case.\n\nThe world is the totality of facts, not of things. The world is determined by the facts, and by these being all the facts.\n\nFor the totality of facts determines both what is the case, and also all that is not the case.\n\nThe facts in logical space are the world.';
const page = async (title: string, by: string, text: string) => sheaf(title, [await leaf(title, by, text)]);

/** The site's own pages. Anything else asked for gets the front door. */
const PAGES: Record<string, SitePage> = {
	home: {
		title: 'Write. Read. Keep a record.',
		line: 'Essays, and the books behind them.',
		mood: MOODS.dusk,
		things: async () => [...(await page('The world', 'Proposition 1', OPENING)), standing(await volume('A reading diary', null), 330, 1060, 452, { turn: 24, lean: -5 })]
	},
	books: { title: 'What readers are finishing', line: 'And what they made of it.', mood: MOODS.books, things: async () => row(await Promise.all(['Middlemarch', 'The Waves', 'Austerlitz'].map((title) => volume(title, null)))) },
	about: { title: 'A quiet place to write', line: 'And to keep a record of what you read.', mood: MOODS.essays, things: () => page('The world', 'Proposition 1', OPENING) },
	app: {
		title: 'Tractatus for Android',
		line: 'Everything here, on your home screen.',
		mood: MOODS.dusk,
		things: async () => []
	},
	privacy: { title: 'What we keep about you', line: 'Very little, and here is all of it.', mood: MOODS.night, things: async () => [] },
	terms: { title: 'The terms', line: 'Short, so please read them.', mood: MOODS.night, things: async () => [] },
	developers: {
		title: 'Your writing, from anywhere',
		line: 'A key, an address, and everything you have written or read.',
		mood: MOODS.shelf,
		things: () => page('GET /v1/me', 'Answers with you', 'username: ada\n\nessays: 12\n\nbooks: 148\n\nfinished this year: 31\n\naverage rating: 3.9')
	}
};

export const GET: RequestHandler = async ({ url }) => {
	const size = sizeOf(url);
	const asked = url.searchParams.get('of') ?? '';
	const { title, line, mood, things } = PAGES[Object.hasOwn(PAGES, asked) ? asked : 'home'];
	const solids = await things();
	return card(size, { mood, solids, moment: title.length * 9 }, words(size, asked === 'books' ? 480 : 610, [heading(title, titleSize(title, asked === 'books' ? 92 : 100, asked === 'books' ? 480 : 610)), passage(line, 33, { marginTop: 24 })], solids.length ? [] : [eye(470, 1.2, { position: 'absolute', right: size.width === size.height ? 305 : 70, top: size.width === size.height ? 170 : 70 })]));
};
