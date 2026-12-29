import type { Year, YearBook } from '$lib/api/schema';
import { count, shortDate } from '$lib/format';

/**
 * What there is to say about somebody's year, and in which order. The slides, the pictures to send and
 * the page of numbers all take their words from here.
 */
export type SceneId = 'open' | 'time' | 'books' | 'pages' | 'author' | 'best' | 'records' | 'hour' | 'read' | 'wrote' | 'people' | 'days' | 'thinker' | 'sum';

/** Where the paper lies on each, across and down in hundredths of the screen, how large it is and how much of it is seen. */
export const POOLS: Record<SceneId, [x: number, y: number, size: number, share: number]> = {
	open: [0, 0, 1.35, 0.55], time: [16, -24, 1.2, 0.9], books: [-20, -26, 1.25, 0.9], pages: [22, 4, 1.2, 0.85], author: [-14, 18, 1.25, 0.9], best: [0, -8, 1.35, 0.95], records: [-24, -4, 1.3, 0.9],
	read: [0, -14, 1.3, 0.95], wrote: [16, 0, 1.35, 0.95], people: [0, 10, 1.3, 0.85], hour: [20, -26, 1.2, 0.9], days: [-20, -26, 1.2, 0.9], thinker: [0, -4, 1.35, 0.95], sum: [0, -8, 1.75, 0.9]
};

const sum = (all: readonly number[]) => all.reduce((a, b) => a + b, 0);
export const share = (part: number, of: number) => (of ? part / of : 0);
/** Where the largest one is. */
export const peak = (all: readonly number[]) => all.indexOf(Math.max(...all));

export const minutes = ({ time }: Year) => time.books + time.essays + time.writing;
/** What they were spent on. */
export const timeKinds = ({ time }: Year): { name: string; min: number }[] =>
	([['Books', time.books], ['Essays', time.essays], ['Writing', time.writing]] as const).flatMap(([name, min]) => (min ? [{ name, min }] : []));
/** "214 hours", or minutes while there are not three hours of them. */
export function lasting(min: number): { n: number; unit: string } {
	const n = min < 180 ? min : Math.round(min / 60);
	const unit = min < 180 ? 'minute' : 'hour';
	return { n, unit: n === 1 ? unit : `${unit}s` };
}
export const duration = (min: number) => `${lasting(min).n.toLocaleString('en-GB')} ${lasting(min).unit}`;

/** In centimetres. Three hundred pages of an ordinary paperback are two. */
export const thickness = (pages: number) => (pages / 300) * 2;
const TALL: [number, string][] = [
	[9, 'a coffee mug'], [15, 'a phone'], [24, 'a cat'], [30, 'a school ruler'], [45, 'a chair'], [75, 'a table'], [105, 'a door handle'],
	[140, 'a letterbox'], [175, 'most people'], [205, 'a door'], [305, 'a basketball hoop'], [450, 'a giraffe']
];
export function height(pages: number): { cm: string; than: string | null } {
	const cm = thickness(pages);
	const than = TALL.findLast(([tall]) => cm >= tall)?.[1] ?? null;
	return { cm: cm >= 100 ? `${(cm / 100).toFixed(1)} m` : `${cm < 10 ? cm.toFixed(1) : Math.round(cm)} cm`, than };
}

const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
export const WEEKDAYS = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday'];
export const monthName = (i: number) => MONTHS[i];
/** Around when they are here, or null when there is too little to go by. */
export function usualHour({ days }: Year): number | null {
	if (sum(days.hours) < 8) return null;
	// With the hours on either side, so that one busy minute does not decide it.
	return peak(days.hours.map((n, h, all) => n * 2 + all[(h + 23) % 24] + all[(h + 1) % 24]));
}
/** As somebody would say it. */
export const clockAt = (hour: number) => `${hour % 12 || 12} ${hour < 12 ? 'am' : 'pm'}`;
/** What to call somebody who is here then. */
export const owl = (hour: number) => (hour < 5 ? 'A night owl' : hour < 9 ? 'An early bird' : hour < 12 ? 'A morning reader' : hour < 17 ? 'An afternoon reader' : hour < 21 ? 'An evening reader' : 'A bedtime reader');
export const partOfDay = (hour: number) => (hour < 5 ? 'late at night' : hour < 9 ? 'early in the morning' : hour < 12 ? 'in the morning' : hour < 17 ? 'in the afternoon' : hour < 21 ? 'in the evening' : 'at night');

/* ── Whom they are like ─────────────────────────────────────────────────── */

export type ThinkerId = 'plato' | 'schopenhauer' | 'epicurus' | 'leibniz' | 'hegel' | 'wittgenstein' | 'nietzsche' | 'kierkegaard' | 'montaigne' | 'socrates' | 'kant' | 'beauvoir' | 'weil'
	| 'dostoevsky' | 'hemingway' | 'descartes' | 'woolf' | 'borges' | 'tolstoy' | 'proust' | 'dickens' | 'christie' | 'dickinson' | 'wilde'
	| 'hume' | 'aristotle' | 'spinoza' | 'orwell' | 'austen' | 'camus' | 'shelley' | 'confucius' | 'tagore' | 'murasaki' | 'voltaire';
export interface Thinker {
	id: ThinkerId;
	name: string;
	/** What kind of reader that makes them. */
	kind: string;
	/** What in the year says so. */
	because: string;
	/** And what it has to do with that person. */
	fact: string;
}

const THINKERS: Record<ThinkerId, { name: string; kind: string; fact: string; /** How well it fits, and why. Null when it does not. */ fits: (y: Year) => [score: number, because: string] | null }> = {
	plato: {
		name: 'Plato', kind: 'The devotee', fact: 'Plato put Socrates into nearly everything he wrote.',
		fits: ({ books: { topAuthors: [top], finished } }) => (top?.books >= 3 && share(top.books, finished) >= 0.3 ? [0.6 + share(top.books, finished) * 0.6, `${top.books} of ${count(finished, 'book')} were by ${top.author}.`] : null)
	},
	schopenhauer: {
		name: 'Schopenhauer', kind: 'The hard marker', fact: 'Schopenhauer called Hegel a charlatan, in print and more than once.',
		fits: ({ books: { averageRating: mean, ratings } }) => (sum(ratings) >= 4 && mean! < 3 ? [0.72 + (3 - mean!) / 2, `${mean!.toFixed(1)} stars on average, and few were spared.`] : null)
	},
	epicurus: {
		name: 'Epicurus', kind: 'The happy reader', fact: 'Epicurus held that a good life begins and ends with pleasure.',
		fits: ({ books: { averageRating: mean, ratings } }) => (sum(ratings) >= 4 && mean! >= 4.4 ? [0.55 + (mean! - 4.4) * 0.6, `${mean!.toFixed(1)} stars on average.`] : null)
	},
	leibniz: {
		name: 'Leibniz', kind: 'The polymath', fact: 'Leibniz worked on calculus, law, history and a machine that multiplies.',
		fits: ({ books: { authors, finished } }) => (authors >= 6 && share(authors, finished) >= 0.85 ? [0.52 + Math.min(0.25, authors / 80), `${authors} authors in ${count(finished, 'book')}.`] : null)
	},
	hegel: {
		name: 'Hegel', kind: 'The long hauler', fact: 'Hegel’s Science of Logic came out in three volumes.',
		fits: (y) => (paged(y).length >= 3 && usual(y) >= 420 ? [0.6 + Math.min(0.3, (usual(y) - 420) / 800), `${usual(y)} pages to a book, on average.`] : null)
	},
	wittgenstein: {
		name: 'Wittgenstein', kind: 'The one for short books', fact: 'Wittgenstein published one book of philosophy in his life. It has about 75 pages.',
		fits: (y) => (paged(y).length >= 3 && usual(y) <= 200 ? [0.6 + (200 - usual(y)) / 400, `${usual(y)} pages to a book, on average.`] : null)
	},
	nietzsche: {
		name: 'Nietzsche', kind: 'The rereader', fact: 'Nietzsche asked whether you would live the same life over and over.',
		fits: ({ books: { rereads, finished } }) => (rereads >= 2 && share(rereads, finished) >= 0.2 ? [0.76 + share(rereads, finished) * 0.4, `${rereads} of ${count(finished, 'book')} for the second time.`] : null)
	},
	kierkegaard: {
		name: 'Kierkegaard', kind: 'The reviewer', fact: 'Kierkegaard once reviewed a novel, and the review was a book.',
		fits: ({ books: { reviews, finished } }) => (reviews >= 4 && share(reviews, finished) >= 0.6 ? [0.58 + share(reviews, finished) * 0.14, `${reviews} of ${count(finished, 'book')} got a review.`] : null)
	},
	montaigne: {
		name: 'Montaigne', kind: 'The essayist', fact: 'Montaigne wrote 107 of them and gave the essay its name.',
		fits: ({ essays: { published }, books: { finished } }) => (published >= 3 ? [0.56 + Math.min(0.3, published / 40) + (published > finished ? 0.12 : 0), `${count(published, 'essay')} published.`] : null)
	},
	socrates: {
		name: 'Socrates', kind: 'The talker', fact: 'Socrates never wrote a book. He asked people questions.',
		fits: ({ people: { comments }, books: { finished }, essays: { published } }) => (comments >= 15 && comments > (finished + published) * 2 ? [0.7 + Math.min(0.25, comments / 400), `${count(comments, 'comment')} written.`] : null)
	},
	kant: {
		name: 'Kant', kind: 'The regular', fact: 'People are said to have set their clocks by Kant’s afternoon walk.',
		fits: ({ year, books: { months } }) => {
			const n = months.filter(Boolean).length;
			return year && n >= 9 ? [0.6 + (n - 9) * 0.05, `A book finished in ${n === 12 ? 'every month' : `${n} of 12 months`}.`] : null;
		}
	},
	beauvoir: {
		name: 'Beauvoir', kind: 'The diarist', fact: 'Simone de Beauvoir kept a diary as a student and another through the war.',
		fits: ({ year, days: { active } }) => (year && active >= 100 ? [0.62 + Math.min(0.25, (active - 100) / 600), `Here on ${active} days.`] : null)
	},
	dostoevsky: {
		name: 'Dostoevsky', kind: 'The night reader', fact: 'Dostoevsky wrote at night, with strong tea beside him.',
		fits: (y) => around(y, [22, 23, 0, 1, 2, 3], 0.64)
	},
	hemingway: {
		name: 'Hemingway', kind: 'The early riser', fact: 'Hemingway wrote as soon after first light as he could.',
		fits: (y) => around(y, [4, 5, 6, 7], 0.66)
	},
	descartes: {
		name: 'Descartes', kind: 'The late starter', fact: 'Descartes liked to stay in bed until late in the morning, and to think there.',
		fits: (y) => around(y, [10, 11, 12], 0.5)
	},
	woolf: {
		name: 'Virginia Woolf', kind: 'The common reader', fact: 'Woolf called her two books of essays on reading The Common Reader.',
		fits: ({ reading: { essays } }) => (essays >= 15 ? [0.58 + Math.min(0.25, essays / 300), `${count(essays, 'essay')} by others read.`] : null)
	},
	borges: {
		name: 'Borges', kind: 'The librarian', fact: 'Borges was director of the national library of Argentina for eighteen years.',
		fits: ({ books: { finished } }) => (finished >= 40 ? [0.7 + Math.min(0.25, (finished - 40) / 300), `${count(finished, 'book')} finished.`] : null)
	},
	tolstoy: {
		name: 'Tolstoy', kind: 'The one for thick books', fact: 'War and Peace has more than five hundred characters.',
		fits: ({ books: { longest } }) => (longest && (longest.pageCount ?? 0) >= 800 ? [0.62 + Math.min(0.2, (longest.pageCount! - 800) / 3000), `The longest had ${longest.pageCount!.toLocaleString('en-GB')} pages.`] : null)
	},
	proust: {
		name: 'Proust', kind: 'The long writer', fact: 'One sentence in Proust runs to more than 800 words.',
		fits: ({ essays: { published, words } }) => (published >= 2 && words / published >= 1800 ? [0.74, `${Math.round(words / published).toLocaleString('en-GB')} words to an essay, on average.`] : null)
	},
	dickens: {
		name: 'Dickens', kind: 'The serial reader', fact: 'Dickens published his novels in parts, a few chapters at a time.',
		fits: ({ days: { streak } }) => (streak && streak.days >= 14 ? [0.66 + Math.min(0.25, (streak.days - 14) / 200), `Here ${streak.days} days in a row.`] : null)
	},
	christie: {
		name: 'Agatha Christie', kind: 'The page turner', fact: 'Agatha Christie wrote 66 detective novels.',
		fits: ({ books: { quickest, finished } }) => (quickest && quickest.days <= 2 && finished >= 4 ? [0.57, `One book took ${quickest.days <= 1 ? 'a day' : 'two days'}.`] : null)
	},
	dickinson: {
		name: 'Emily Dickinson', kind: 'The quiet one', fact: 'Of almost 1,800 poems, about ten were printed while Dickinson lived.',
		fits: ({ books: { finished, reviews }, essays: { published }, people: { comments } }) => (finished >= 5 && !reviews && !published && !comments ? [0.56, `${count(finished, 'book')}, and not a word about them.`] : null)
	},
	wilde: {
		name: 'Oscar Wilde', kind: 'The crowd pleaser', fact: 'In 1895 two of Wilde’s plays ran in London at the same time.',
		fits: ({ essays: { likes } }) => (likes >= 25 ? [0.62 + Math.min(0.25, likes / 500), `${count(likes, 'like')} on essays.`] : null)
	},
	hume: {
		name: 'Hume', kind: 'The even judge', fact: 'Hume said that his first book fell dead-born from the press.',
		fits: ({ books: { averageRating: mean, ratings } }) => (sum(ratings) >= 6 && mean! >= 3 && mean! <= 3.7 ? [0.53, `${mean!.toFixed(1)} stars on average.`] : null)
	},
	aristotle: {
		name: 'Aristotle', kind: 'The one for every subject', fact: 'Aristotle wrote about logic, theatre, politics and the anatomy of fish.',
		fits: ({ essays: { published, tags } }) => (published >= 3 && tags.length >= 5 ? [0.66, 'Essays on five subjects and more.'] : null)
	},
	spinoza: {
		name: 'Spinoza', kind: 'The slow reader', fact: 'Spinoza ground lenses for a living, and published two books in his life.',
		fits: ({ books: { finished }, days: { active } }) => (finished && finished <= 5 && active >= 40 ? [0.6, `${count(finished, 'book')} over ${active} days here.`] : null)
	},
	orwell: {
		name: 'Orwell', kind: 'The working reviewer', fact: 'Orwell wrote an essay about how miserable it is to review books for money.',
		fits: ({ books: { reviews } }) => (reviews >= 15 ? [0.74 + Math.min(0.2, (reviews - 15) / 200), `${count(reviews, 'review')} written.`] : null)
	},
	austen: {
		name: 'Jane Austen', kind: 'The novel reader', fact: 'Sense and Sensibility was published as the work of “A Lady”.',
		fits: (y) => (paged(y).length >= 4 && usual(y) >= 260 && usual(y) <= 380 ? [0.44, `${usual(y)} pages to a book, on average.`] : null)
	},
	camus: {
		name: 'Camus', kind: 'The summer reader', fact: 'Camus grew up in Algiers, close to the beach, and kept writing about it.',
		fits: (y) => within(y, [5, 6, 7], 'June, July and August')
	},
	shelley: {
		name: 'Mary Shelley', kind: 'The winter reader', fact: 'Mary Shelley began Frankenstein indoors, in a summer that was cold and wet.',
		fits: (y) => within(y, [11, 0, 1], 'December, January and February')
	},
	confucius: {
		name: 'Confucius', kind: 'The teacher', fact: 'What Confucius said was written down by his students.',
		fits: ({ people: { followers } }) => (followers >= 10 ? [0.6 + Math.min(0.25, followers / 400), `${count(followers, 'new follower')}.`] : null)
	},
	tagore: {
		name: 'Tagore', kind: 'The traveller', fact: 'Tagore visited more than thirty countries.',
		fits: ({ reading: { writers } }) => (writers >= 8 ? [0.62 + Math.min(0.2, writers / 200), `Essays by ${writers} writers read.`] : null)
	},
	murasaki: {
		name: 'Murasaki Shikibu', kind: 'The deep reader', fact: 'The Tale of Genji has 54 chapters and is about a thousand years old.',
		fits: ({ books: { pages } }) => (pages >= 9000 ? [0.67 + Math.min(0.15, (pages - 9000) / 60000), `${pages.toLocaleString('en-GB')} pages read.`] : null)
	},
	voltaire: {
		name: 'Voltaire', kind: 'The letter writer', fact: 'More than 15,000 letters by Voltaire are known.',
		fits: ({ people: { comments } }) => (comments >= 6 ? [0.55, `${count(comments, 'comment')} written.`] : null)
	},
	weil: {
		name: 'Simone Weil', kind: 'The close reader', fact: 'Simone Weil called attention the rarest form of generosity.',
		fits: ({ books: { finished } }) => (finished ? [0.3, `${count(finished, 'book')}, and time taken over ${finished === 1 ? 'it' : 'them'}.`] : null)
	}
};
const paged = ({ books: { all } }: Year) => all.flatMap(({ pageCount }) => (pageCount ? [pageCount] : []));
/** For those who are here at such hours. */
function around(y: Year, hours: number[], score: number): [number, string] | null {
	const hour = usualHour(y);
	return hour !== null && hours.includes(hour) ? [score, `Mostly here around ${clockAt(hour)}.`] : null;
}
/** For those who finish most of their books in three months. */
function within({ year, books: { months, finished } }: Year, three: number[], names: string): [number, string] | null {
	const n = sum(three.map((m) => months[m] ?? 0));
	return year && finished >= 5 && share(n, finished) >= 0.55 ? [0.6 + share(n, finished) * 0.1, `${n} of ${count(finished, 'book')} in ${names}.`] : null;
}
const usual = (y: Year) => Math.round(sum(paged(y)) / (paged(y).length || 1));

export function thinkerOf(y: Year): Thinker | null {
	if (y.books.finished + y.essays.published < 3) return null;
	const [best] = (Object.keys(THINKERS) as ThinkerId[])
		.flatMap((id) => {
			const fit = THINKERS[id].fits(y);
			return fit ? [{ id, score: fit[0], because: fit[1] }] : [];
		})
		.sort((a, b) => b.score - a.score);
	if (!best) return null;
	const { name, kind, fact } = THINKERS[best.id];
	return { id: best.id, name, kind, fact, because: best.because };
}

/** Something of each, drawn with one line on 48 by 48. */
export const EMBLEMS: Record<ThinkerId, string> = {
	// The way out of the cave.
	plato: 'M8 40V25a16 16 0 0 1 32 0V40M4 40H44M16 40V27a8 8 0 0 1 16 0V40M24 11V5M34 14l4-5M14 14l-4-5',
	// Half a star.
	schopenhauer: 'M24 5V34.5L13 41 15.5 28 6 19.2 18.7 17.4zM24 5l5.3 12.4M33 18.2l3 .4M41.9 19.2l-4.4 4.1M34.7 25.9l-1.9 1.7 .5 3M34 34l.9 5.3L30.5 37.5',
	// The sun over a garden.
	epicurus: 'M14 30a10 10 0 0 1 20 0M4 30H44M24 13V7M12 18l-4-4M36 18l4-4M12 40c0-4-2-6-5-6 0 4 2 6 5 6zM12 40c0-4 2-6 5-6 0 4-2 6-5 6zM36 40c0-4-2-6-5-6 0 4 2 6 5 6zM36 40c0-4 2-6 5-6 0 4-2 6-5 6zM24 40c0-4-2-6-5-6 0 4 2 6 5 6zM24 40c0-4 2-6 5-6 0 4-2 6-5 6z',
	// His sign for a whole made of small parts.
	leibniz: 'M31 9.5C30 6.5 25.5 6.5 25 12L23 36c-.5 5.5-5 5.5-6 2.5M8 20h6M8 28h6M34 20h6M34 28h6',
	// Three volumes.
	hegel: 'M8 40V12h9V40zM19.5 40V8h9V40zM31 40V12h9V40zM8 18h9M8 34h9M19.5 14h9M19.5 34h9M31 18h9M31 34h9',
	// The ladder.
	wittgenstein: 'M17 43L20 5M31 43L28 5M18.9 13h10.2M18.2 21h11.6M17.6 29h12.8M17 37h14',
	// Round again.
	nietzsche: 'M24 24c-4-6-7-8-11-8a8 8 0 0 0 0 16c4 0 7-2 11-8zM24 24c4 6 7 8 11 8a8 8 0 0 0 0-16c-4 0-7 2-11 8z',
	// One or the other.
	kierkegaard: 'M24 43V27M24 27C24 18 12 19 12 7M24 27C24 18 36 19 36 7M7 12l5-5 5 5M31 12l5-5 5 5',
	// The tower he wrote in.
	montaigne: 'M14 42V16H34V42M11 16V9h5v4h5V9h6v4h5V9h5v7zM8 42H40M21 42V35a3 3 0 0 1 6 0V42M24 22v6',
	// Somebody asks and somebody answers.
	socrates: 'M6 10H30V26H17l-6 6V26H6zM35 18h7V34H37v6l-6-6H20V31',
	// Time for the walk.
	kant: 'M42 24a18 18 0 1 1-36 0 18 18 0 0 1 36 0zM24 24l7 6M24 24V13M24 6v2M24 40v2M6 24h2M40 24h2',
	// A page with a date on it.
	beauvoir: 'M12 6H36V42H12zM17 6V42M22 14h9M22 21h9M22 28h9M22 35h5',
	// A candle.
	dostoevsky: 'M24 7c4 5 6 7 6 11a6 6 0 0 1-12 0c0-4 2-6 6-11zM20 28h8v12h-8zM12 40H36M24 24v4',
	// The old man’s fish.
	hemingway: 'M6 24c8-11 20-11 28 0c-8 11-20 11-28 0zM34 24l9-8v16zM13 22v.1M20 17c3 4 3 10 0 14',
	// A curve on the axes he gave us.
	descartes: 'M10 6V38H42M14 33c6-2 8-19 14-19s4 11 13 10',
	// The lighthouse.
	woolf: 'M19 42l2-24h6l2 24M20 18v-6h8v6M24 12V8M8 42H40M33 14l8-3M33 17h8M15 14l-8-3M15 17H7',
	// A labyrinth.
	borges: 'M24 24h4v-5h-9v10h15V14H13v21h26V9H8v31',
	// A book that is mostly thickness.
	tolstoy: 'M8 12H40V38H8zM8 17H40M8 21H40M8 25H40M8 29H40M8 33H40M32 38v6l-3-2-3 2v-6',
	// Tea.
	proust: 'M10 22h24v8a10 10 0 0 1-10 10h-4a10 10 0 0 1-10-10zM34 25h3a4 4 0 0 1 0 9h-4M17 16c0-3 3-3 3-6M25 16c0-3 3-3 3-6',
	// A quill.
	dickens: 'M11 42c4-16 12-28 27-34c-1 12-9 20-21 22M25 22l-9 13M27 42h13',
	// A magnifying glass.
	christie: 'M31 20a11 11 0 1 1-22 0a11 11 0 0 1 22 0zM28 28l12 12M14 20a6 6 0 0 1 6-6',
	// A letter that was not sent.
	dickinson: 'M6 12H42V36H6zM6 12l18 14L42 12M6 36l13-13M42 36L29 23',
	// A mask.
	wilde: 'M12 8H36V22a12 12 0 0 1-24 0zM17 17c2-2 4-2 6 0M25 17c2-2 4-2 6 0M18 25c3 4 9 4 12 0M24 34v8',
	// Scales.
	hume: 'M24 8V40M16 40H32M10 14H38M10 14l-5 12h10zM38 14l-5 12h10zM5 26a5 5 0 0 0 10 0M33 26a5 5 0 0 0 10 0',
	// Everything in its class.
	aristotle: 'M24 6V16M10 24V16H38V24M24 16V24M6 24h8v8H6zM20 24h8v8h-8zM34 24h8v8h-8zM10 32v9M24 32v9M38 32v9',
	// A lens, and the light through it.
	spinoza: 'M24 6c8 10 8 26 0 36c-8-10-8-26 0-36zM4 18H18M4 30H18M31 18l13 6M31 30l13-6',
	// A typewriter.
	orwell: 'M12 22V8H36V22M6 22H42V38H6zM12 28v.1M18 28v.1M24 28v.1M30 28v.1M36 28v.1M14 33H34M18 14h12',
	// A house in the country.
	austen: 'M6 40V22L24 10 42 22V40M4 40H44M20 40V30h8V40M11 26h5v5h-5zM32 26h5v5h-5zM33 16V9h4v10',
	// The sun over the sea.
	camus: 'M32 17a8 8 0 1 1-16 0a8 8 0 0 1 16 0zM24 5V3M11 17H8M40 17h-3M14 7l-2-2M34 7l2-2M5 32q5-4 9.5 0t9.5 0 9.5 0 9.5 0M5 40q5-4 9.5 0t9.5 0 9.5 0 9.5 0',
	// Lightning.
	shelley: 'M27 4L12 27h11l-4 17L36 20H25z',
	// A scroll.
	confucius: 'M12 8h26a4 4 0 0 1 0 8H34V36a4 4 0 0 1-4 4H8a4 4 0 0 1 0-8h4zM12 32h14a4 4 0 0 1 4 8M19 15h8M19 21h8M19 27h8',
	// A boat.
	tagore: 'M6 30H42L36 40H12zM24 30V6L38 26H24M24 10L12 26H24',
	// A fan.
	murasaki: 'M24 40L6 21a26 26 0 0 1 36 0zM24 40L14 15M24 40V13M24 40L34 15',
	// Letters.
	voltaire: 'M8 18H34V36H8zM8 18l13 9 13-9M14 18V12H40V30H34',
	// An eye wide open.
	weil: 'M4 24C10 14 17 10 24 10s14 4 20 14c-6 10-13 14-20 14S10 34 4 24zM31 24a7 7 0 1 1-14 0 7 7 0 0 1 14 0z'
};

/* ── The scenes ─────────────────────────────────────────────────────────── */

export const isEmpty = (y: Year) => !y.books.finished && !y.essays.published && !y.reading.essays && !y.days.active;

const WORTH: Record<SceneId, (y: Year) => boolean> = {
	open: () => true,
	time: (y) => minutes(y) > 0,
	books: (y) => y.books.finished > 0,
	pages: (y) => y.books.pages > 0,
	author: (y) => y.books.topAuthors.length > 0,
	best: (y) => y.books.best.length > 0,
	records: (y) => recordsOf(y).length > 1,
	read: (y) => y.reading.essays > 0,
	wrote: (y) => y.essays.published > 0,
	people: (y) => y.people.heard + y.people.followers > 0,
	hour: (y) => usualHour(y) !== null,
	days: (y) => y.days.active > 0 && y.days.calendar !== null,
	thinker: (y) => thinkerOf(y) !== null,
	sum: () => true
};
export interface Mark {
	/** What it was the most of, and how much. */
	kind: string;
	more: string;
	book: YearBook;
}
/** The books that were the most of something. One that was several things is there once, for the first of them. */
export function recordsOf({ books: { first, all, longest, shortest, quickest } }: Year, most = 4): Mark[] {
	const marks = [
		first && { kind: 'First', more: shortDate(first.endDate), book: first },
		all[0] && { kind: 'Last', more: shortDate(all[0].endDate), book: all[0] },
		longest?.pageCount && { kind: 'Longest', more: count(longest.pageCount, 'page'), book: longest },
		shortest?.pageCount && { kind: 'Shortest', more: count(shortest.pageCount, 'page'), book: shortest },
		quickest && { kind: 'Quickest', more: count(quickest.days, 'day'), book: quickest }
	].flatMap((mark) => (mark ? [mark] : []));
	return marks.filter(({ book }, i) => marks.findIndex((other) => other.book.bookId === book.bookId) === i).slice(0, most);
}

/** A question before the answer: whom they read most, among others they read less. Null when it would be no question. */
export function guessOf({ books: { topAuthors }, reader }: Year): { right: string; among: string[] } | null {
	const [top, ...rest] = topAuthors;
	const others = rest.filter(({ books }) => books < top.books).slice(0, 2);
	if (!top || top.books < 2 || others.length < 2) return null;
	const among = [top.author, ...others.map(({ author }) => author)];
	// In an order that is not a hint, and the same each time.
	const turn = [...reader.userId].reduce((sum, c) => sum + c.charCodeAt(0), 0) % 3;
	return { right: top.author, among: [...among.slice(turn), ...among.slice(0, turn)] };
}

export const has = (y: Year, id: SceneId): boolean => WORTH[id](y);
/** Those there is something to say about. */
export const scenesOf = (y: Year): SceneId[] => EVERY.filter((id) => has(y, id));
/** All there are, for the reader's own year: what is still empty says how to fill it. */
export const EVERY = Object.keys(WORTH) as SceneId[];

/**
 * Few readers say how many pages a book has, and then the pages, the hours and the longest of them would
 * be missing from the year. `pagesOf` knows what the catalogue says.
 */
export function withPages(y: Year, pagesOf: (book: YearBook) => number | null): Year {
	const fill = <T extends YearBook>(book: T): T => (book.pageCount ? book : { ...book, pageCount: pagesOf(book) });
	const { books } = y;
	const all = books.all.map(fill);
	const found = all.flatMap(({ pageCount }, i) => (pageCount && !books.all[i].pageCount ? [pageCount] : []));
	if (!found.length) return y;
	const by = [...all, ...[books.longest, books.shortest].flatMap((book) => (book ? [book] : []))].filter(({ pageCount }) => pageCount).sort((a, b) => a.pageCount! - b.pageCount!);
	return {
		...y,
		// Whoever changes this on the copy means the year itself.
		get shared() { return y.shared; },
		set shared(on) { y.shared = on; },
		books: {
			...books, all, pages: books.pages + sum(found), best: books.best.map(fill), topAuthors: books.topAuthors.map((author) => ({ ...author, covers: author.covers.map(fill) })),
			first: books.first && fill(books.first), quickest: books.quickest && fill(books.quickest), shortest: by[0], longest: by.at(-1)!
		},
		// Until now they were taken for 250 pages each, at 1.4 minutes a page.
		time: { ...y.time, books: Math.max(1, Math.round(y.time.books + (sum(found) - found.length * 250) * 1.4)) }
	};
}

export interface Saying {
	/** What it is about, for a button and for whoever cannot see it. */
	name: string;
	/** Said before the number, or in place of one. */
	lead: string;
	n?: number;
	/** What is counted. */
	of?: string;
	/** What it comes to. */
	line?: string;
}

/** Said to the reader where there is nothing yet, and what to do about it as long as that year lasts. */
const NOTHING: Partial<Record<SceneId, Saying>> = {
	time: { name: 'Time spent', lead: 'You spent', n: 0, of: 'minutes reading and writing', line: 'Finished books and time on essays count.' },
	books: { name: 'Books', lead: 'You finished', n: 0, of: 'books', line: 'Finish one and it stands here.' },
	pages: { name: 'Pages', lead: 'That makes', n: 0, of: 'pages', line: 'Every finished book goes on the pile.' },
	author: { name: 'Author', lead: 'No author yet', line: 'Whoever you read most shows up here.' },
	best: { name: 'Favourites', lead: 'No favourites yet', line: 'Rate your books and the best ones show up here.' },
	records: { name: 'Records', lead: 'No records yet', line: 'After two books, the first, the longest and the quickest show up here.' },
	read: { name: 'Essays read', lead: 'You read', n: 0, of: 'essays by others', line: 'There are some in your feed.' },
	wrote: { name: 'Writing', lead: 'You published', n: 0, of: 'essays', line: 'The first one goes on this page.' },
	people: { name: 'Readers', lead: 'You heard back', n: 0, of: 'times', line: 'Likes, comments and new followers count.' },
	hour: { name: 'Busiest hour', lead: 'No usual hour yet', line: 'A few more books or essays and it shows.' },
	days: { name: 'Days', lead: 'You were here on', n: 0, of: 'days' },
	thinker: { name: 'Your philosopher', lead: 'Who do you read like?', line: 'Finish three books or essays and the card turns over.' }
};

/** `own` is whether it is said to the reader or about them. */
export function sayingOf(y: Year, id: SceneId, own = true): Saying {
	const nothing = !has(y, id) && NOTHING[id];
	if (nothing) return y.year && isOver(y.year) ? { ...nothing, lead: nothing.lead.replace(/ yet$/, ''), line: undefined } : nothing;
	const { books, essays, reading, days, people } = y;
	const [Who, their] = own ? ['You', 'your'] : [`@${y.reader.username}`, 'their'];
	const when = y.year ?? 'all this time';
	switch (id) {
		case 'open':
			return { name: `The year ${when}`, lead: own ? 'Your year in books and essays' : `@${y.reader.username}’s year in books and essays` };
		case 'time': {
			const { n, unit } = lasting(minutes(y));
			const days = minutes(y) / 60 / 24;
			return { name: 'Time spent', lead: `${Who} spent about`, n, of: `${unit} reading and writing`, line: days >= 2 ? `That is ${days < 10 ? days.toFixed(1).replace('.0', '') : Math.round(days)} days and nights.` : undefined };
		}
		case 'books': {
			const more = books.before === null ? 0 : books.finished - books.before;
			const line = books.goal && books.finished >= books.goal ? `${own ? 'Your' : 'Their'} goal was ${books.goal}.`
				: books.before && more > 0 ? `${more} more than the year before.`
				: books.goal ? `${books.finished} of the ${books.goal} ${own ? 'you' : 'they'} set out to read.`
				: books.finished > 2 && y.year ? `${monthName(peak(books.months))} was the busiest month.` : undefined;
			return { name: 'Books', lead: `${Who} finished`, n: books.finished, of: books.finished === 1 ? 'book' : 'books', line };
		}
		case 'pages': {
			const { cm, than } = height(books.pages);
			return { name: 'Pages', lead: own ? 'That makes' : `${Who} read`, n: books.pages, of: 'pages', line: than ? `A pile ${cm} high, taller than ${than}.` : `A pile ${cm} high.` };
		}
		case 'author': {
			const [top] = books.topAuthors;
			if (top.books === 1) return { name: 'Author', lead: `${Who} read`, of: top.author, line: books.authors > 1 ? `And ${count(books.authors - 1, 'other author')}, one book each.` : 'One book so far.' };
			return { name: 'Author', lead: `${Who} kept coming back to`, of: top.author, line: `${count(top.books, 'book')} by the same hand.` };
		}
		case 'best':
			return { name: 'Favourites', lead: own ? (books.best.length > 1 ? 'The ones you liked best' : 'The one you liked best') : `What ${Who} liked best` };
		case 'records':
			return { name: 'Records', lead: 'The ones that stood out' };
		case 'hour': {
			const hour = usualHour(y) ?? 0;
			return { name: 'Busiest hour', lead: own ? 'You were mostly here around' : `${Who} was mostly here around`, of: clockAt(hour), line: `${owl(hour)}, ${days.weekdays[peak(days.weekdays)] ? `and most of all on a ${WEEKDAYS[peak(days.weekdays)]}` : partOfDay(hour)}.` };
		}
		case 'read':
			return { name: 'Essays read', lead: `${Who} read`, n: reading.essays, of: `${reading.essays === 1 ? 'essay' : 'essays'} by ${count(reading.writers, 'writer')}`, line: reading.writer && reading.essays > 1 ? `Most of them by @${reading.writer.username}.` : undefined };
		case 'wrote': {
			const pages = Math.round(essays.words / 275);
			return { name: 'Writing', lead: `${Who} published`, n: essays.words, of: `words in ${count(essays.published, 'essay')}`, line: pages >= 10 ? `Printed, a book of ${pages} pages.` : undefined };
		}
		case 'people': {
			const { heard, followers } = people;
			if (!heard) return { name: 'Readers', lead: `${Who} found`, n: followers, of: followers === 1 ? 'new follower' : 'new followers' };
			return { name: 'Readers', lead: `${Who} heard back`, n: heard, of: heard === 1 ? 'time' : 'times', line: `In likes and comments${followers ? `, and from ${count(followers, 'new follower')}` : ''}.` };
		}
		case 'days': {
			return { name: 'Days', lead: `${Who} ${own ? 'were' : 'was'} here on`, n: days.active, of: days.active === 1 ? 'day' : 'days', line: days.streak && days.streak.days > 2 ? `${days.streak.days} of them in a row.` : undefined };
		}
		case 'thinker':
			return { name: 'Your philosopher', lead: `${Who} ${own ? 'read' : 'reads'} like` };
		default:
			return { name: 'All of it', lead: own ? 'Your year' : `@${y.reader.username}’s year` };
	}
}

/** Up to six figures that sum it up, the ones that count for most first. */
export function figuresOf(y: Year): [value: string, label: string][] {
	const n = (value: number, one: string, many = `${one}s`): [string, string][] => (value ? [[value.toLocaleString('en-GB'), value === 1 ? one : many]] : []);
	const time = lasting(minutes(y));
	return [
		...n(y.books.finished, 'book'), ...n(y.books.pages, 'page'), ...n(time.n, time.unit, time.unit), ...n(y.essays.published, 'essay written', 'essays written'),
		...n(y.reading.essays, 'essay read', 'essays read'), ...n(y.days.active, 'day here', 'days here'), ...n(y.essays.words, 'word written', 'words written')
	].slice(0, 6);
}

/** How many days a year stands at the head of the feed once it is over. */
export const WEEK = 7;
/** It comes on the first of January and stays for a week. Any other year can be looked at whenever they like. */
export function season(now = new Date()): number | null {
	return now.getMonth() === 0 && now.getDate() <= WEEK ? now.getFullYear() - 1 : null;
}
/** Whether the year is over, so that all of it can be told. */
export const isOver = (year: number, now = new Date()) => year < now.getFullYear();
