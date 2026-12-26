import { MOODS, type Mood } from '$lib/light';
import { answer, card, heading, page, passage, roomOf, sheet, shelf, sizeOf, small, titleSize, volume, watching, type Child, type Room } from '$lib/server/og';
import type { RequestHandler } from './$types';

interface SitePage {
	kind: string;
	title: string;
	line: string;
	mood: Mood;
	thing: (room: Room) => Child | Promise<Child>;
}

const OPENING = 'The world is everything that is the case.\n\nThe world is the totality of facts, not of things. The world is determined by the facts, and by these being all the facts.\n\nFor the totality of facts determines both what is the case, and also all that is not the case.\n\nThe facts in logical space are the world.';
const CLASSICS = [['Beyond Good and Evil', 'Friedrich Nietzsche'], ['The Ego and Its Own', 'Max Stirner'], ['Philosophical Investigations', 'Ludwig Wittgenstein'], ['The Foundations of Arithmetic', 'Gottlob Frege']];
const classics = async (room: Room) => shelf(room, await Promise.all(CLASSICS.map(([title, author]) => volume(title, author, null))));

/** The site's own pages. Anything else asked for gets the front door. */
const PAGES: Record<string, SitePage> = {
	home: { kind: 'Essays and books', title: 'Write. Read. Keep a record.', line: 'A quiet place for essays, and for the books behind them.', mood: MOODS.dusk, thing: classics },
	books: { kind: 'Books', title: 'What readers are finishing', line: 'And what they made of it.', mood: MOODS.books, thing: classics },
	about: { kind: 'About', title: 'A quiet place to write', line: 'And to keep a record of what you read.', mood: MOODS.essays, thing: (room) => page(room, 'Tractatus, 1921', OPENING) },
	app: { kind: 'Android app', title: 'Tractatus for Android', line: 'Your essays and your diary, in your pocket. Free, and it updates itself.', mood: MOODS.dusk, thing: watching },
	privacy: { kind: 'Privacy', title: 'What we keep about you', line: 'Very little, and here is all of it.', mood: MOODS.night, thing: watching },
	terms: { kind: 'Terms', title: 'The terms', line: 'Short, so please read them.', mood: MOODS.night, thing: watching },
	developers: {
		kind: 'API',
		title: 'Your writing, from anywhere',
		line: 'A key, an address, and everything you have written or read.',
		mood: MOODS.shelf,
		thing: (room) => answer(room, 'GET /api/v1/me', [['username', 'ada'], ['essays', '12'], ['books', '148'], ['finished this year', '31'], ['average rating', '3.9']])
	}
};

export const GET: RequestHandler = async ({ url }) => {
	const size = sizeOf(url);
	const room = roomOf(size);
	const asked = url.searchParams.get('of') ?? '';
	const { kind, title, line, mood, thing } = PAGES[Object.hasOwn(PAGES, asked) ? asked : 'home'];
	return card(size, { kind, mood, moment: title, beside: [sheet(room, title, mood), await thing(room)], body: [heading(title, titleSize(title, 104, room.words)), passage(line, 33)], foot: small(url.host, 25) });
};
