/**
 * Somebody's year as pictures to send: every slide of it, tall for a story or square for the rest. They
 * are the slides as they are when everything on them has come to rest, with the name on them of whoever
 * it is about, since the picture goes where nobody knows whose it is.
 */
import { resizeCover } from '$lib/api/books';
import type { Year, YearBook } from '$lib/api/schema';
import { cloth } from '$lib/cloth';
import { count } from '$lib/format';
import { PUBLIC_ORIGIN } from '$lib/site';
import { PAPERS, figures, rankings, spanOf, standing, tintsOf, weeksOf, type PaperId, type Ranking } from '$lib/sum';
import { EMBLEMS, LIGHTS, clockAt, figuresOf, height as pileOf, lasting, minutes, monthName, reachOf, recordsOf, sayingOf, scenesOf, sliceOf, thickness, thinkerOf, timeKinds, usualHour, type SceneId, type ThinkerId } from '$lib/year';
import { C, DEGRADED, SHADOW, avatar, box, card, clip, drawing, eye, facts, flat, front, heading, huesOf, momentOf, outline, passage, photograph, roomOf, seedOf, sheet, shelf, small, stars, titleSize, volume, watching, type Child, type Node, type Style, type Volume } from './og';
import { dyeBehind } from './faces';
import { SQUARE, STORY, WIDE, compose, encode, hung, type Pixels, type Size } from './scene';
import { sheetOf } from './sheet';

const INK = { sky: '#b7d5ee', lilac: '#cfc5f3', apricot: '#f6cfb3', butter: '#f0e2ac', rose: '#f3c1cb' };
interface Place { w: number; h: number }
const over = { position: 'absolute', left: 0, top: 0 };
const svg = ({ w, h }: Place, body: string, style = {}): Node => drawing(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${w} ${h}" width="${w}" height="${h}">${body}</svg>`, w, h, style);
const at = (n: number) => n.toFixed(1);

const volumes = (books: Pick<YearBook, 'title' | 'bookAuthor' | 'coverUrl'>[], size: 'M' | 'L' = 'M'): Promise<Volume[]> =>
	Promise.all(books.map(({ title, bookAuthor, coverUrl }) => volume(title, bookAuthor, resizeCover(coverUrl, size))));

/* ── What is on each ────────────────────────────────────────────────────── */

type Art = (y: Year, place: Place) => Child | Promise<Child>;

function hours(y: Year, { w, h }: Place): Child {
	const each = minutes(y) < 60 * 12 ? 10 : 60;
	const kinds = timeKinds(y);
	const marks = kinds.flatMap(({ hue, min }) => Array<string>(Math.max(1, Math.round(min / each))).fill(INK[hue]));
	const tall = h - 92;
	let side = Math.min(110, Math.sqrt((w * tall) / marks.length));
	while (Math.floor(w / side) * Math.floor(tall / side) < marks.length) side *= 0.99;
	const across = Math.floor(w / side);
	side = Math.min(110, w / across, tall / Math.ceil(marks.length / across));
	const size = side * 0.82;
	const field = marks.map((ink, i) => `<rect x="${at((i % across) * side)}" y="${at(Math.floor(i / across) * side)}" width="${at(size)}" height="${at(size)}" rx="${at(size * 0.24)}" fill="${ink}"/>`).join('');
	return box(
		{ flexDirection: 'column', justifyContent: 'space-between', width: w, height: h },
		svg({ w, h: tall }, field),
		box({ gap: 42 }, ...kinds.map(({ name, hue, min }) => box({ alignItems: 'center', gap: 14 }, box({ width: 24, height: 24, borderRadius: 6, background: INK[hue] }), small(`${name}, ${lasting(min).n.toLocaleString('en-GB')} ${lasting(min).unit}`, 30, { color: C.muted }))))
	);
}

async function wall(y: Year, { w, h }: Place): Promise<Child> {
	const all = y.books.all;
	if (all.length < 6) return fan(all, { w, h });
	const columns = 4;
	const gap = 26;
	const wide = Math.round((w - gap * (columns - 1)) / columns);
	const tall = Math.round(wide * 1.5);
	const down = Math.ceil(h / (tall + gap)) + 1;
	const some = await volumes(all.slice(0, columns * down));
	// As the columns stand on the slide: each a little further along than the one before.
	return box(
		{ position: 'relative', width: w, height: h, overflow: 'hidden' },
		...Array.from({ length: columns }, (_, c) =>
			box(
				{ position: 'absolute', left: c * (wide + gap), top: c % 2 ? -tall * 0.42 : 0, flexDirection: 'column', gap },
				...Array.from({ length: down }, (_, i) => front(some[(i * columns + c + (some.length < columns * 2 ? i : 0)) % some.length], tall, wide))
			)
		)
	);
}

async function fan(books: Parameters<typeof volumes>[0], { w, h }: Place): Promise<Child> {
	const held = await volumes(books.slice(0, 5), 'L');
	const n = held.length;
	const wide = Math.round(Math.min(w * 0.6, h * 0.56) * (1 - 0.05 * (n - 1)));
	const apart = Math.min((w * 0.92 - wide) / Math.max(1, n - 1), wide * 0.52);
	return box(
		{ position: 'relative', width: w, height: h },
		...held.map((book, i) => {
			const off = i - (n - 1) / 2;
			return box({ position: 'absolute', left: (w - wide) / 2 + off * apart, top: (h - wide * 1.5) / 2 + off * off * 12, transform: `rotate(${off * 6}deg)` }, front(book, Math.round(wide * 1.5), wide));
		})
	);
}

function tower(y: Year, { w, h }: Place): Child {
	const pile = y.books.all.slice(0, 40).toReversed();
	const pagesOf = (book: YearBook) => book.pageCount ?? 250;
	const all = pile.reduce((sum, book) => sum + pagesOf(book), 0);
	const tall = Math.min(h - 56, pile.length * 130);
	const long = w - 130;
	const cm = thickness(y.books.pages);
	const step = [1, 2, 5, 10, 20, 25, 50, 100, 200].find((s) => cm / s <= 9) ?? 500;
	const marks = Array.from({ length: Math.floor(cm / step) + 1 }, (_, i) => i * step);
	return box(
		{ position: 'relative', width: w, height: h, alignItems: 'flex-end' },
		box(
			{ flexDirection: 'column-reverse', alignItems: 'center', width: long, height: tall },
			...pile.map((book, i) => {
				const { paper, ink } = cloth(book.title);
				const high = (tall * pagesOf(book)) / all - 3;
				const size = Math.min(34, high * 0.6);
				const wide = (long * (80 + ((book.title.length * 37) % 17))) / 100;
				return box({ width: wide, height: high, marginTop: 3, marginLeft: [18, -14, 0][i % 3], paddingLeft: 26, alignItems: 'center', borderRadius: 7, background: paper, color: ink, overflow: 'hidden' },
					size > 13 && box({ fontFamily: 'Title', fontSize: size, lineHeight: 1.2, letterSpacing: '-0.01em' }, clip(book.title, Math.floor(wide / size / 0.5))));
			})
		),
		box({ position: 'absolute', left: long + 32, bottom: 0, width: 3, height: tall, background: C.hint }),
		...marks.map((mark) => box({ position: 'absolute', left: long + 32, bottom: (mark / cm) * tall - (mark ? 14 : 0), alignItems: mark ? 'center' : 'flex-end', gap: 12 }, box({ width: 18, height: 3, background: C.hint }), small(String(mark), 25, { lineHeight: 1.1 }))),
		box({ position: 'absolute', right: 0, bottom: tall + 14, fontFamily: 'Sans', fontSize: 32, color: C.ink }, pileOf(y.books.pages).cm)
	);
}

async function best(y: Year, { w, h }: Place): Promise<Child> {
	const books = y.books.best.slice(0, 5);
	const [[first], rest] = await Promise.all([volumes(books.slice(0, 1), 'L'), volumes(books.slice(1), 'M')]);
	const tall = h > w * 1.05;
	const about = (centred: boolean) =>
		box(
			{ flexDirection: 'column', gap: 12, alignItems: centred ? 'center' : 'flex-start', ...(centred ? {} : { flexShrink: 1 }) },
			heading(clip(first.title, 60), titleSize(first.title, 62, centred ? w : w * 0.5), centred ? { textAlign: 'center', justifyContent: 'center' } : {}),
			first.author && passage(clip(first.author, 40), 34, { marginTop: 0 }),
			books[0].rating && stars(books[0].rating, 38, { marginTop: 6 })
		);
	if (!tall) {
		// A ribbon hangs out of some.
		const large = h - 24;
		const wide = Math.round((large * 2) / 3);
		const each = Math.min(150, (w - wide - 44 - 3 * 18) / 4);
		return box({ width: w, height: h, gap: 44, alignItems: 'center' }, front(first, large, wide), box({ flexDirection: 'column', justifyContent: 'space-between', height: large, flexShrink: 1 }, about(false), box({ gap: 18 }, ...rest.map((book) => front(book, Math.round(each * 1.5), Math.round(each))))));
	}
	const each = Math.round((w - 3 * 32) / 4);
	const left = h - each * 1.5 - 60 - 56 - 240;
	const high = Math.round(Math.min(left, w * 0.9));
	return box(
		{ flexDirection: 'column', alignItems: 'center', justifyContent: 'space-between', width: w, height: h },
		box({ flexDirection: 'column', alignItems: 'center', gap: 34 }, front(first, high, Math.round((high * 2) / 3)), about(true)),
		box({ gap: 32, width: w, justifyContent: 'center' }, ...rest.map((book, i) => box({ flexDirection: 'column', gap: 16 }, front(book, Math.round(each * 1.5), each), books[i + 1].rating && stars(books[i + 1].rating!, 24))))
	);
}

async function others(y: Year, { w, h }: Place): Promise<Child> {
	const { writer, tags } = y.reading;
	const tall = h > w * 0.75;
	const size = Math.round(Math.min(w * 0.68, h * (tall ? 0.6 : 0.66)));
	const topics = tags.length > 0 && box({ flexWrap: 'wrap', justifyContent: 'center', gap: 14, width: tall ? w : w - size - 60 }, ...tags.slice(0, tall ? 5 : 4).map((tag) => box({ padding: '13px 28px 15px', borderRadius: 60, background: 'rgba(255,255,255,0.14)', fontFamily: 'Sans', fontSize: 31, lineHeight: 1.2 }, clip(tag, 24))));
	const name = writer && box({ flexDirection: 'column', alignItems: 'center', gap: 12 }, heading(`@${writer.username}`, Math.min(62, (w * 1.5) / writer.username.length)), passage(count(writer.essays, 'essay'), 34, { marginTop: 0 }));
	const face = writer && (await avatar(writer, size));
	return tall
		? box({ flexDirection: 'column', alignItems: 'center', justifyContent: 'center', gap: 44, width: w, height: h }, face, name, topics)
		: box({ alignItems: 'center', justifyContent: 'space-between', width: w, height: h }, face, box({ flexDirection: 'column', alignItems: 'center', justifyContent: 'center', gap: 36, width: w - (writer ? size + 60 : 0) }, name, topics));
}

const LINES = [96, 100, 94, 98, 61, 0, 99, 95, 100, 92, 97, 44, 0, 98, 93, 100, 96, 90, 72, 0, 97, 99, 94, 58];
async function written(y: Year, { w, h }: Place): Promise<Child> {
	const { loved } = y.essays;
	const top = loved ?? y.essays.longest;
	if (!top) return null;
	// It runs off the bottom when there is no room for all of it.
	const wide = Math.min(w * 0.8, h * 0.86);
	const high = Math.min(wide * 1.36, h * 0.94);
	const inset = Math.round(wide * 0.09);
	const image = loved?.cover ? await photograph({ ...roomOf(SQUARE), width: wide, height: Math.round(high * 0.33) }, loved.cover) : null;
	const leaf = (turn: number, background: string) => ({ position: 'absolute', left: (w - wide) / 2, top: (h - high) / 2, width: wide, height: high, borderRadius: 12, background, transform: `rotate(${turn}deg)` });
	return box(
		{ position: 'relative', width: w, height: h },
		...[8, -9, 4, -5].slice(-Math.min(4, y.essays.published - 1) || 4).map((turn, i) => box({ ...leaf(turn, i % 2 ? '#dedad2' : '#cdc9c1') })),
		box(
			{ ...leaf(-1.5, C.paper), flexDirection: 'column', overflow: 'hidden', color: C.print, boxShadow: SHADOW },
			image && box({ position: 'relative', width: wide, height: Math.round(high * 0.33) }, image),
			box(
				{ flexDirection: 'column', padding: inset },
				heading(clip(top.title, 80), titleSize(top.title, wide * 0.094, wide - inset * 2)),
				small(loved?.likeCount ? count(loved.likeCount, 'like') + (loved.commentCount ? `, ${count(loved.commentCount, 'comment')}` : '') : count(top.wordCount, 'word'), 29, { color: C.faded, margin: '18px 0 40px' }),
				...LINES.map((long) => box({ width: ((wide - inset * 2) * long) / 100, height: 9, marginBottom: 18, borderRadius: 2, background: long ? '#d2cec5' : 'transparent' }))
			)
		)
	);
}

async function company(y: Year, { w, h }: Place): Promise<Child> {
	const n = Math.min(900, y.people.heard || y.people.followers);
	const reach = Math.min(w, h) / 2;
	const inner = reach * (n < 40 ? 0.62 : 0.34);
	const outer = Math.min(reach * 0.97, Math.sqrt(inner ** 2 + n * 74 ** 2 * 0.34));
	const step = Math.sqrt((outer ** 2 - inner ** 2) / n);
	const dots = Array.from({ length: n }, (_, i) => {
		const r = Math.sqrt(inner ** 2 + (i + 0.7) * step ** 2);
		const angle = i * 2.399963;
		return `<circle cx="${at(w / 2 + Math.cos(angle) * r)}" cy="${at(h / 2 + Math.sin(angle) * r)}" r="${at((Math.min(68, step * 1.22) * (0.72 + (0.28 * r) / outer)) / 2)}" fill="${i < n * 0.62 ? INK.rose : INK.apricot}"/>`;
	}).join('');
	const face = Math.round(inner * 1.62);
	return box({ position: 'relative', width: w, height: h, alignItems: 'center', justifyContent: 'center' }, svg({ w, h }, dots, over), await avatar(y.reader, face));
}

function days(y: Year, { w, h }: Place): Child {
	const calendar = y.days.calendar ?? {};
	const most = Math.max(1, ...Object.values(calendar));
	const across = h > w ? 3 : 4;
	const down = 12 / across;
	const label = 38;
	const side = Math.min((w - 64 * (across - 1)) / across / 7, ((h - 26 * (down - 1)) / down - label) / 6);
	const [wide, high] = [side * 7, side * 6 + label];
	const [between, below] = [(w - wide * across) / (across - 1), Math.min(60, (h - high * down) / (down - 1))];
	const squares: string[] = [];
	const names: Child[] = [];
	// In a tall place they are spread over its width, and in a flat one they stay together.
	const gap = Math.min(between, 74);
	const [left, top] = [(w - wide * across - gap * (across - 1)) / 2, (h - high * down - below * (down - 1)) / 2];
	for (let m = 0; m < 12; m++) {
		const [x, z] = [left + (m % across) * (wide + gap), top + Math.floor(m / across) * (high + below)];
		names.push(small(monthName(m).slice(0, 3), 25, { position: 'absolute', left: x, top: z, lineHeight: 1 }));
		const first = (new Date(Date.UTC(y.year!, m, 1)).getUTCDay() + 6) % 7;
		for (let d = 0; d < new Date(Date.UTC(y.year!, m + 1, 0)).getUTCDate(); d++) {
			const things = calendar[`${y.year}-${String(m + 1).padStart(2, '0')}-${String(d + 1).padStart(2, '0')}`] ?? 0;
			const [i, j] = [(first + d) % 7, Math.floor((first + d) / 7)];
			squares.push(`<rect x="${at(x + i * side)}" y="${at(z + label + j * side)}" width="${at(side * 0.8)}" height="${at(side * 0.8)}" rx="${at(side * 0.24)}" fill="${things ? INK.butter : '#fff'}" opacity="${things ? at(0.4 + 0.6 * Math.sqrt(things / most)) : 0.11}"/>`);
		}
	}
	return box({ position: 'relative', width: w, height: h }, svg({ w, h }, squares.join(''), over), ...names);
}

const emblem = (id: ThinkerId, size: number, ink: string) => drawing(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 48 48" fill="none" stroke="${ink}" stroke-width="1.25" stroke-linecap="round" stroke-linejoin="round"><path d="${EMBLEMS[id]}"/></svg>`, size, size);
function thinker(y: Year, { w, h }: Place): Child {
	const of = thinkerOf(y);
	if (!of) return null;
	const tall = h > w;
	const high = Math.min(tall ? h - 220 : h, 1000);
	const wide = Math.round((high * 5) / 7);
	const face = box(
		{ flexDirection: 'column', alignItems: 'center', justifyContent: 'space-between', width: wide, height: high, padding: wide * 0.09, borderRadius: wide * 0.06, background: C.paper, color: C.print, boxShadow: SHADOW },
		box({ height: high * 0.62, alignItems: 'center' }, emblem(of.id, Math.round(wide * 0.6), C.print)),
		box({ flexDirection: 'column', alignItems: 'center', gap: 14 }, heading(of.name, wide * 0.118), small(of.kind, wide * 0.05, { color: C.faded }))
	);
	const why = (width: number, textAlign: string) => box({ flexDirection: 'column', width, alignItems: tall ? 'center' : 'flex-start' }, passage(of.because, 37, { color: C.ink, marginTop: 0, textAlign, textWrap: 'balance' }), passage(of.fact, 37, { marginTop: 12, textAlign, textWrap: 'balance', ...(tall ? { justifyContent: 'center' } : {}) }));
	return tall
		? box({ flexDirection: 'column', alignItems: 'center', justifyContent: 'space-between', width: w, height: h }, face, why(w * 0.92, 'center'))
		: box({ alignItems: 'center', justifyContent: 'space-between', width: w, height: h }, face, why(w - wide - 64, 'left'));
}

/** When they were here, all round the clock with midnight at the top. */
function clock(y: Year, { w, h }: Place): Child {
	const { hours } = y.days;
	const most = Math.max(1, ...hours);
	const size = Math.min(w, h);
	const slices = hours.map((n, hour) => `<path d="${sliceOf(hour, 42)}" fill="#fff" opacity="0.1"/>${n ? `<path d="${sliceOf(hour, reachOf(n / most))}" fill="${hour === usualHour(y) ? '#fff' : INK.butter}"/>` : ''}`).join('');
	const set = Math.round(size * 0.034);
	return box(
		{ position: 'relative', width: size, height: size },
		drawing(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100">${slices}</svg>`, size, size, over),
		...[0, 6, 12, 18].map((hour) => {
			const a = ((hour * 15 - 90) * Math.PI) / 180;
			return box({ position: 'absolute', left: size / 2 + Math.cos(a) * size * 0.468 - 70, top: size / 2 + Math.sin(a) * size * 0.468 - set * 0.65, width: 140, justifyContent: 'center' }, small(clockAt(hour), set));
		})
	);
}

async function records(y: Year, { w, h }: Place): Promise<Child> {
	const marks = recordsOf(y);
	const books = await volumes(marks.map(({ book }) => book), 'L');
	if (h > w) {
		// One under the other, each with its title beside it.
		const gap = 36;
		const high = Math.floor(Math.min(330, (h - gap * (marks.length - 1)) / marks.length));
		const wide = Math.round((high * 2) / 3);
		return box({ flexDirection: 'column', justifyContent: 'center', gap, width: w, height: h }, ...marks.map(({ kind, more, book }, i) =>
			box({ alignItems: 'center', gap: 44, width: w }, front(books[i], high, wide), box({ flexDirection: 'column', gap: 8, width: w - wide - 44 }, small(`${kind}, ${more}`, 31), heading(clip(book.title, 64), titleSize(book.title, 60, w - wide - 44)), book.bookAuthor && passage(clip(book.bookAuthor, 40), 33, { marginTop: 2 })))));
	}
	const gap = 40;
	const wide = Math.round(Math.min((w - gap * (marks.length - 1)) / marks.length, ((h - 112) * 2) / 3));
	return box({ justifyContent: 'center', alignItems: 'center', gap, width: w, height: h }, ...marks.map(({ kind, more }, i) => box({ flexDirection: 'column', gap: 4, width: wide }, front(books[i], Math.round(wide * 1.5), wide), heading(kind, 40, { marginTop: 18 }), small(more, 28))));
}

/** The one they read most, and who came after. */
async function ranked(y: Year, { w, h }: Place): Promise<Child> {
	const [top, ...rest] = y.books.topAuthors;
	const tall = h > w * 0.8;
	const after = rest.slice(0, tall ? 4 : 3);
	if (after.length < 2) return fan(top.covers, { w, h });
	const [each, set, wide] = tall ? [72, 42, w] : [60, 34, w * 0.5];
	const list = box({ flexDirection: 'column', width: wide }, ...after.map(({ author, books }, i) => box({ alignItems: 'center', height: each, gap: 22 }, box({ width: 34, fontFamily: 'Title', fontSize: set, color: C.hint }, String(i + 2)), box({ fontFamily: 'Title', fontSize: set, letterSpacing: '-0.02em', flexGrow: 1 }, clip(author, tall ? 34 : 20)), small(String(books), set * 0.8))));
	return tall
		? box({ flexDirection: 'column', justifyContent: 'space-between', width: w, height: h }, await fan(top.covers, { w, h: h - each * after.length - 24 }), list)
		: box({ alignItems: 'center', justifyContent: 'space-between', width: w, height: h }, await fan(top.covers, { w: w * 0.44, h }), list);
}

/* ── All of it ──────────────────────────────────────────────────────────── */

/** Figures in a box of their own height: the face leaves room over them that nothing stands in. */
const digits = (text: string, size: number, style: Style = {}) =>
	box({ height: size * 0.72, ...style }, box({ position: 'relative', top: size * 0.13, fontFamily: 'Title', fontSize: size, lineHeight: 0.72, letterSpacing: '-0.045em', whiteSpace: 'nowrap' }, text));

/** The picture that is meant to be sent. */
async function poster(y: Year, size: Size, paper: PaperId): Promise<{ node: Node; under: Pixels }> {
	const tall = size === STORY;
	const [side, top, bottom] = tall ? [56, 166, 108] : [52, 48, 46];
	const w = size.width - side * 2;
	const { username } = y.reader;
	const seed = seedOf(y.reader);
	const own = await dyeBehind(y.reader.avatarUrl);
	const books = await volumes(standing(y));
	const of = thinkerOf(y);
	const weeks = weeksOf(y);
	const soft = 'rgba(255,255,255,0.72)';

	const brand = tall ? 46 : 42;
	const head = box({ alignItems: 'center', justifyContent: 'space-between', width: w },
		box({ alignItems: 'center', gap: 20 }, await avatar(y.reader, tall ? 76 : 62), heading(`@${username}`, Math.min(tall ? 54 : 46, (w * 1.15) / Math.max(8, username.length)))),
		box({ alignItems: 'center', gap: 14, fontFamily: 'Title', fontSize: brand, lineHeight: 1, letterSpacing: '-0.035em' }, eye(brand + 4), 'Tractatus'));

	// The books stand in front of the year, a little way up its figures.
	const year = tall ? 456 : 392;
	const gap = tall ? 26 : 30;
	const wide = Math.round(tall ? (w - gap * 4) / 5 : 128);
	const upright = Math.round(wide * 1.5);
	const cover = books.length ? Math.round(upright * (tall ? 0.42 : 0.46)) : 0;
	const figure = Math.round(year * 0.72);
	const before = box({ position: 'relative', width: w, height: figure + (books.length ? upright - cover : 0) },
		box({ position: 'absolute', left: 0, top: 0, width: w, justifyContent: 'center' }, digits(String(y.year), year)),
		books.length > 0 && box({ position: 'absolute', left: 0, top: figure - cover, width: w, justifyContent: 'center', gap }, ...books.map((book) => front(book, upright, wide))));

	const column = (w - 56) / 2;
	const lists = tall && rankings(y);
	const row = ({ what, kind, more }: Ranking['rows'][number], i: number) => box({ alignItems: 'baseline', height: 46, gap: 12, width: lists && lists.length > 1 ? column : w },
		small(kind ?? String(i + 1), 25, { width: kind ? 104 : 22, color: soft }), box({ flexGrow: 1, fontFamily: 'Title', fontSize: 34, letterSpacing: '-0.02em' }, clip(what, lists && lists.length > 1 ? 24 : 44)), more && small(more, 25, { color: soft }));
	const ranks = lists && lists.length > 0 && box({ justifyContent: 'space-between', width: w }, ...lists.map(({ name, rows }) => box({ flexDirection: 'column' }, small(name, 27, { color: soft, marginBottom: 10 }), ...rows.map(row))));

	const facts = figures(y).slice(0, tall ? 9 : 6);
	const each = tall ? 88 : 90;
	const grid = box({ flexWrap: 'wrap', gap: tall ? '32px 0' : '30px 0', width: w }, ...facts.map(({ value, unit, label }) => box({ flexDirection: 'column', gap: 16, width: w / 3 }, box({ alignItems: 'flex-end', gap: 8 }, digits(value, each), unit && digits(unit, each * 0.5, { letterSpacing: 0 })), small(label, 28, { color: soft, lineHeight: 1.15 }))));

	let strip: Child = null;
	if (weeks) {
		const step = w / (weeks.weeks - 0.18);
		const tints = tintsOf(paper, seed, own, weeks.weeks);
		const squares = weeks.days.map(({ week, day, level }) => `<rect x="${at(week * step)}" y="${at(day * step)}" width="${at(step * 0.82)}" height="${at(step * 0.82)}" rx="${at(step * 0.22)}" fill="${level ? tints[week] : '#fff'}" opacity="${level ? at(level) : 0.1}"/>`).join('');
		strip = box({ flexDirection: 'column', gap: 12, width: w }, svg({ w, h: Math.round(step * 6.82) }, squares), box({ position: 'relative', width: w, height: 26 }, ...weeks.months.map(({ name, week }) => small(name, 22, { position: 'absolute', left: week * step, top: 0, lineHeight: 1.1, color: soft }))));
	}
	const host = new URL(PUBLIC_ORIGIN).host;
	const foot = tall && box({ alignItems: 'center', justifyContent: 'space-between', width: w },
		of ? box({ alignItems: 'center', gap: 20 }, emblem(of.id, 70, C.ink), box({ flexDirection: 'column', gap: 4 }, heading(of.name, 40), small(of.kind, 26, { color: soft }))) : small(spanOf(y.year!), 27, { color: soft }),
		box({ flexDirection: 'column', alignItems: 'flex-end', gap: 6 }, of && small(spanOf(y.year!), 26, { color: soft }), small(host, 26, { color: soft })));

	const node = box({ ...size, flexDirection: 'column', alignItems: 'center', justifyContent: 'space-between', padding: `${top}px 0 ${bottom}px`, color: C.ink }, head, before, ranks, facts.length > 0 && grid, strip, foot);
	const dye = PAPERS[paper].dye ?? own;
	const under = sheetOf(seed, size.width, tall ? 1180 : 900, { mood: dye ? [dye[1], dye[0], dye[2], dye[3], dye[4]] : undefined });
	return { node, under };
}

const ARTS: Record<Exclude<SceneId, 'open' | 'sum'>, Art> = {
	time: hours, books: wall, pages: tower, author: ranked, best, records, hour: clock, read: others, wrote: written, people: company, days, thinker
};

/* ── The picture ────────────────────────────────────────────────────────── */

export { paperAsked } from '$lib/sum';
export const shapeOf = (url: URL): Size => (url.searchParams.get('shape') === 'square' ? SQUARE : STORY);
/** Null when there is nothing of that kind to say about this year. */
export function sceneOf(y: Year, asked: string | null): SceneId | null {
	return scenesOf(y).find((id) => id === (asked ?? 'sum')) ?? null;
}

/** The figures of the year are windows onto the reader's own marbled sheet. */
async function opening(y: Year, size: Size, under: Pixels): Promise<Pixels> {
	const { width, height } = size;
	const tall = height > width;
	const digits = String(y.year);
	const set = { fontFamily: 'Title', lineHeight: 0.88, letterSpacing: '-0.05em', color: '#fff', fontSize: tall ? 730 : 436 };
	const mask = await flat(box({ ...size, flexDirection: 'column', alignItems: 'center', justifyContent: 'center', paddingTop: tall ? 130 : 120 }, ...(tall ? [digits.slice(0, 2), digits.slice(2)] : [digits]).map((row) => box(set, row))), size);
	const { paper } = await huesOf(y.reader);
	const marble = sheetOf(seedOf(y.reader), width, height, { mood: paper });
	for (let i = 0; i < width * height; i++) {
		const share = mask.data[i * 4 + 3] / 255;
		if (!share) continue;
		for (let n = 0; n < 3; n++) under.data[i * 4 + n] = under.data[i * 4 + n] * (1 - share) + Math.min(255, marble.data[i * 4 + n] * 1.12) * share;
		under.data[i * 4 + 3] = Math.max(under.data[i * 4 + 3], mask.data[i * 4 + 3]);
	}
	return under;
}

export async function yearPicture(y: Year, id: SceneId, size: Size, paper: PaperId = 'own'): Promise<{ picture: Uint8Array; complete: boolean }> {
	const finished = (node: Node, pixels: Pixels) => ({ picture: new Uint8Array(encode(pixels, 91)), complete: !JSON.stringify(node).includes(DEGRADED) });
	if (id === 'sum') {
		const { node, under } = await poster(y, size, paper);
		return finished(node, hung(under, await flat(node, size)));
	}
	const tall = size === STORY;
	// Phones put things of their own over the top and the bottom of a story.
	const [side, top, bottom] = tall ? [84, 168, 150] : [64, 56, 54];
	const w = size.width - side * 2;
	const say = sayingOf(y, id, false);
	const named = id === 'author';
	const { username } = y.reader;

	const head = box({ alignItems: 'center', justifyContent: 'space-between', width: w }, box({ alignItems: 'center', gap: 16, fontFamily: 'Title', fontSize: 46, lineHeight: 1, letterSpacing: '-0.035em' }, eye(50), 'Tractatus'), id !== 'open' && box({ fontFamily: 'Title', fontSize: 46, lineHeight: 1, letterSpacing: '-0.035em' }, String(y.year)));
	const foot = box({ alignItems: 'center', justifyContent: 'space-between', width: w }, box({ alignItems: 'center', gap: 18 }, await avatar(y.reader, 56), small(`@${username}`, 32, { color: C.ink })), small(new URL(PUBLIC_ORIGIN).host, 29));

	const number = say.n?.toLocaleString('en-GB') ?? '';
	const alone = say.n === undefined && !say.of;
	const words = box(
		{ flexDirection: 'column', width: w },
		id === 'open' ? passage(say.lead, 52, { marginTop: 0, color: C.ink, fontFamily: 'Title', width: w, justifyContent: 'center', textAlign: 'center' })
		: heading(say.lead, alone ? Math.min(tall ? 92 : 72, (w * 2.05) / Math.max(12, say.lead.length)) : Math.min(tall ? 56 : 46, (w * 2) / say.lead.length), alone ? {} : { letterSpacing: '-0.015em' }),
		number && heading(number, Math.min(tall ? 360 : 216, w / (number.length * 0.47)), { lineHeight: 0.86, letterSpacing: '-0.055em', marginTop: tall ? 30 : 18, marginLeft: -6 }),
		say.of && (named || id === 'hour' ? heading(say.of, id === 'hour' ? (tall ? 320 : 190) : titleSize(say.of, tall ? 176 : 116, w), { lineHeight: 0.96, marginTop: 14 }) : heading(say.of, tall ? 66 : 50, { marginTop: tall ? 12 : 4, letterSpacing: '-0.02em' })),
		tall && say.line && passage(say.line, 42, { marginTop: 18 })
	);

	/** How tall the words are is only known once they are set, and what is left is for the rest. */
	const high = await measured(words, w);
	const gaps = tall ? 56 : 34;
	const place = { w: id === 'books' && tall ? size.width : w, h: Math.floor(size.height - top - bottom - 50 - 56 - high - gaps * 3) };
	const art = id === 'open' ? box({ width: w, height: place.h }) : await ARTS[id](y, place);
	const node = box({ ...size, flexDirection: 'column', alignItems: 'center', justifyContent: 'space-between', padding: `${top}px 0 ${bottom}px`, color: C.ink }, head, words, box({ width: place.w, height: place.h, justifyContent: 'center' }, art), foot);

	let pixels = await flat(node, size);
	if (id === 'open') pixels = await opening(y, size, pixels);
	return finished(node, compose({ mood: LIGHTS[id], moment: momentOf(`${y.reader.userId}${id}`), source: 0.42, fall: tall ? 0.5 : 0.62 }, pixels));
}

async function measured(words: Node, width: number): Promise<number> {
	return Number(/height="([\d.]+)"/.exec(await outline(words, width))?.[1] ?? 0);
}

/** What goes with a link to it: the reader's best books on their own paper. */
export async function yearCard(y: Year, versioned: boolean): Promise<Response> {
	const room = roomOf(WIDE);
	const books = await volumes((y.books.best.length ? y.books.best : y.books.all).slice(0, 4), 'L');
	const [face, { mood, paper }] = await Promise.all([avatar(y.reader, 76), huesOf(y.reader)]);
	return card(WIDE, {
		kind: 'A year',
		mood,
		moment: `${y.reader.userId}${y.year}`,
		beside: [sheet(room, seedOf(y.reader), paper), shelf(room, books) ?? watching(room)],
		body: [heading(String(y.year), 210, { lineHeight: 0.86, letterSpacing: '-0.05em' }), box({ alignItems: 'center', gap: 20, marginTop: 34 }, face, heading(`@${y.reader.username}`, Math.min(54, (room.words * 1.5) / y.reader.username.length)))],
		foot: facts(...figuresOf(y).slice(0, 3).map(([value, label]): [string, string] => [value, label])),
		versioned,
		missing: books.some((book) => book.missing)
	});
}
