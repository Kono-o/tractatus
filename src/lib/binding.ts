import { MOODS } from './light';

/**
 * How a book is made. Each has its own shape and one or two small things about it, and keeps them wherever
 * it appears: all of it is thrown with its title as the seed. Colour, from the app's own light, is kept to
 * what sticks out at the edges, so that the picture stays as it is. tome.css draws it.
 */

/** What the light does on the front. */
const FINISHES = ['matte', 'matte', 'satin', 'satin', 'pearl'] as const;
const STUFFS = ['ink', 'ink', 'paper', 'paper', 'colour'] as const;
/** Varnished onto the front, away from the title: only the line goes all the way round. */
const PRESSED = ['dots', 'dots', 'arcs', 'steps', 'line', 'eye'] as const;

type Stuff = (typeof STUFFS)[number];
export interface Binding {
	/** Three colours of one light, from its deep end to its bright one. */
	colours: readonly [string, string, string];
	finish: (typeof FINISHES)[number];
	/** In boards, or in paper. */
	hard: boolean;
	/** The corners away from the spine are cut round. */
	round: boolean;
	/** The edges of the pages are dyed. */
	dyed: boolean;
	/** How thick it is, in hundredths of its width. */
	thick: number;
	corners?: Exclude<Stuff, 'colour'>;
	spine?: Stuff;
	press?: { shape: (typeof PRESSED)[number]; up: boolean };
	ribbon?: { at: number; hang: number; lean: number };
	/** Flags stuck in to find a page again, so far down. */
	flags?: number;
}

/** The same title always throws the same numbers. How it is spaced, capitalised and punctuated does not count. */
function dice(title: string): () => number {
	// Any number to begin with would do. After this one the books on the first pages are all different.
	let seed = 0x811c9dc5 + 5738;
	for (const ch of title.normalize('NFKC').toLowerCase().replace(/[^\p{L}\p{N}]+/gu, ' ').trim()) seed = Math.imul(seed ^ ch.codePointAt(0)!, 0x01000193);
	return () => {
		seed = (seed + 0x6d2b79f5) | 0;
		let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
		t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
		return ((t ^ (t >>> 14)) >>> 0) / 2 ** 32;
	};
}

const LIGHTS = Object.values(MOODS);

export function bind(title: string): Binding {
	const next = dice(title);
	const one = <T>(of: readonly T[]) => of[Math.floor(next() * of.length)];
	const between = (low: number, high: number) => Math.round(low + next() * (high - low));

	const [, deep, middle, bright] = one(LIGHTS);
	const book: Binding = {
		colours: [deep, middle, bright],
		finish: one(FINISHES),
		hard: next() < 0.65,
		round: next() < 0.2,
		dyed: next() < 0.4,
		thick: between(36, 62) / 10
	};
	// One of each kind at most, so that they never crowd each other or the picture.
	const kinds = [
		() => {
			book.corners = next() < 0.6 ? 'ink' : 'paper';
			[book.hard, book.round] = [true, false];
		},
		() => (book.spine = one(STUFFS)),
		() => (book.press = { shape: one(PRESSED), up: next() < 0.25 }),
		() => (next() < 0.7 ? (book.ribbon = { at: between(24, 78), hang: between(9, 13), lean: between(-5, 5) }) : (book.flags = between(9, 60)))
	];
	for (let left = next() < 0.45 ? 1 : 2; left > 0; left--) kinds.splice(Math.floor(next() * kinds.length), 1)[0]();
	// Cut from the same cloth.
	if (book.corners && book.spine) book.spine = book.corners;
	return book;
}

/**
 * What tome.css needs to draw it: classes for the book itself, for what is between its pages and for what
 * lies on its front, and the numbers as a style. Shared by Cover.svelte and the books inside essays, which
 * are plain HTML.
 */
export function furnish(title: string): { style: string; whole: string; under: string[]; on: string[] } {
	const { colours, finish, hard, round, dyed, thick, corners, spine, press, ribbon, flags } = bind(title);
	const style = [`--one:${colours[0]}`, `--two:${colours[1]}`, `--three:${colours[2]}`, `--thick:${thick}`];
	if (ribbon) style.push(`--at:${ribbon.at}%`, `--hang:${ribbon.hang}`, `--lean:${ribbon.lean}deg`);
	if (flags) style.push(`--at:${flags}%`);
	// The eye would be upside down.
	if (press?.up && press.shape !== 'eye') style.push('--flip:-1');
	return {
		style: style.join(';'),
		whole: [!hard && 'soft', round && 'rounded', dyed && 'edge-dyed', spine && 'taped', finish === 'pearl' && 'pearly'].filter(Boolean).join(' '),
		under: ribbon ? ['ribbon'] : flags ? ['flags'] : [],
		on: [spine && `tape of-${spine}`, corners && `corners of-${corners}`, `skin finish-${finish}${press ? ` press press-${press.shape}` : ''}`].filter((name) => typeof name === 'string')
	};
}
