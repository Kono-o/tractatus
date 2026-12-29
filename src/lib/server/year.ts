/**
 * Somebody's year as pictures to send: every slide of it, tall for a story or square for the rest. They
 * are the slides as they are when everything on them has come to rest, with the name on them of whoever
 * it is about, since the picture goes where nobody knows whose it is.
 */
import { MOST_AT_ONCE, normalizeOlid, openLibraryPages, resizeCover } from '$lib/api/books';
import type { Year, YearBook } from '$lib/api/schema';
import type { Dye } from '$lib/dye';
import type { Mood } from '$lib/light';
import { count } from '$lib/format';
import { PUBLIC_ORIGIN } from '$lib/site';
import { shelve } from '$lib/shelf';
import { dress } from '$lib/spine';
import { faceDye, quiet } from '$lib/marble';
import { REACH, SPARK, STAMP, TILT, cloths, duotone, icon, legible, marksOf, perforated, ribbon, sealing, stampsOf, thanksFor, ICONS, type IconId, type Stamp } from '$lib/poster';
import { calendar, cloth, label, likeness, seal, stamp, tape } from '$lib/slides';
import { APART, keepsakes, openBook, type Drawn } from '$lib/spread';
import { dyeOn, inksOf, shelfOf, spanOf, spread, type Paper } from '$lib/sum';
import { made } from '$lib/texture';
import { EMBLEMS, POOLS, clockAt, figuresOf, height as pileOf, lasting, monthName, recordsOf, sayingOf, scenesOf, thickness, thinkerOf, timeKinds, usualHour, withPages, type SceneId, type ThinkerId } from '$lib/year';
import { C, DEGRADED, SHADOW, avatar, box, clip, drawing, eye, flat, front, heading, image, outline, passage, photograph, roomOf, row, seedOf, sent, small, spine, stars, titleSize, volume, type Child, type Node, type Style, type Volume } from './og';
import { dyeBehind } from './faces';
import { portraits } from './portraits';
import { SQUARE, STORY, WIDE, encode, lit, raster, type Pixels, type Pool, type Size } from './scene';
import { sheetOf } from './sheet';

const BOARD = 'rgba(255,255,255,0.3)';
interface Place { w: number; h: number }
const over = { position: 'absolute', left: 0, top: 0 };
const svg = ({ w, h }: Place, body: string, style = {}): Node => drawing(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${w} ${h}" width="${w}" height="${h}">${body}</svg>`, w, h, style);
const at = (n: number) => n.toFixed(1);
/** What makes a sheet of so many dots paper. */
const creased = (w: number, h: number, from = 0, round = 0): Node => svg({ w, h }, `<defs>${made('p', 'paper', from, from, 2.3)}</defs><rect width="${w}" height="${h}" rx="${round}" fill="url(#p)"/>`, over);

const volumes = (books: Pick<YearBook, 'title' | 'bookAuthor' | 'coverUrl'>[], size: 'M' | 'L' = 'M'): Promise<Volume[]> =>
	Promise.all(books.map(({ title, bookAuthor, coverUrl }) => volume(title, bookAuthor, resizeCover(coverUrl, size))));

/** How many pages each has, for how thick it is: as the reader counted them, or else the catalogue. Not knowing is no reason to wait long. */
async function pagesOf(books: Pick<YearBook, 'bookId' | 'pageCount'>[]): Promise<(number | null)[]> {
	const ids = books.map(({ bookId, pageCount }) => (pageCount ? null : normalizeOlid(bookId)));
	const asked = [...new Set(ids.filter((id) => id !== null))].sort();
	const found: Record<string, number> = {};
	for (const some of await Promise.all(Array.from({ length: Math.ceil(asked.length / MOST_AT_ONCE) }, (_, i) => openLibraryPages(fetch, asked.slice(i * MOST_AT_ONCE, (i + 1) * MOST_AT_ONCE), 2500).catch(() => ({}))))) Object.assign(found, some);
	return books.map(({ pageCount }, i) => pageCount ?? found[ids[i] ?? ''] ?? null);
}

/** The year with those pages in it, for all that is said about them. */
export async function counted(y: Year): Promise<Year> {
	const pages = await pagesOf(y.books.all);
	const of = new Map(y.books.all.map(({ bookId }, i) => [bookId, pages[i]]));
	return withPages(y, ({ bookId }) => of.get(bookId) ?? null);
}

const FACES = import.meta.glob<string>('../thinkers/*.jpg', { query: '?inline', import: 'default' });

/* ── What is on each ────────────────────────────────────────────────────── */

type Art = (y: Year, place: Place, /** Three colours of the paper, to draw with. */ inks: readonly string[]) => Child | Promise<Child>;

/** A bookmark for what the time went into, each as long as it took. */
function ribbons(y: Year, { w, h }: Place, inks: readonly string[]): Child {
	const kinds = timeKinds(y);
	const most = Math.max(...kinds.map(({ min }) => min));
	const tall = h - 214;
	const lane = w / kinds.length;
	const wide = Math.min(lane * 0.62, 236);
	const signs: Record<string, IconId> = { Books: 'books', Essays: 'read', Writing: 'wrote' };
	const drawn = kinds.map(({ name, min }, i) => {
		const long = tall * (0.36 + 0.64 * Math.sqrt(min / most));
		const sway = (d: number) => lane * (i + 0.5) + Math.sin(2.1 - d * 3.4 + i * 1.7) * 26 * d * d;
		const steps = Array.from({ length: 31 }, (_, n) => ({ y: (n / 30) * long, x: sway((n / 30) * (long / tall)) }));
		const side = (by: number) => steps.map(({ x, y }) => `${at(x + by)} ${at(y)}`);
		const end = steps[30];
		const satin = Array.from({ length: 13 }, (_, n) => {
			const bend = Math.sin(2.1 - (n / 12) * (long / tall) * 5.4 + i * 1.7);
			return `<stop offset="${at(n / 12)}" stop-color="${bend > 0 ? '#fff' : '#000'}" stop-opacity="${(Math.abs(bend) * (bend > 0 ? 0.3 : 0.17)).toFixed(3)}"/>`;
		}).join('');
		const shape = `M${side(-wide / 2).join('L')}L${at(end.x)} ${at(end.y - wide * 0.36)}L${side(wide / 2).reverse().join('L')}Z`;
		return `<linearGradient id="s${i}" x2="0" y2="1">${satin}</linearGradient><path d="${shape}" fill="${inks[i % 3]}"/><path d="${shape}" fill="url(#c)"/><path d="${shape}" fill="url(#s${i})"/>${[-1, 1].map((by) => `<path d="M${side(by * (wide / 2 - 14)).slice(0, 30).join('L')}" fill="none" stroke="${legible(inks[i % 3])}" stroke-opacity=".42" stroke-width="3" stroke-dasharray="13 10"/>`).join('')}<path d="${shape}" fill="url(#under)"/><g transform="translate(${at(lane * (i + 0.5) - 29)} 36) scale(2.4)" fill="none" stroke="${legible(inks[i % 3])}" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round">${ICONS[signs[name]]}</g>`;
	});
	return box(
		{ flexDirection: 'column', justifyContent: 'space-between', width: w, height: h },
		svg({ w, h: tall }, `<defs>${made('c', 'cloth')}<linearGradient id="under" gradientUnits="userSpaceOnUse" x1="0" x2="0" y1="0" y2="64"><stop stop-opacity=".4"/><stop offset="1" stop-opacity="0"/></linearGradient></defs>${drawn.join('')}<rect width="${w}" height="12" rx="4" fill="#c9c6d2"/>`),
		box({ width: w }, ...kinds.map(({ name, min }) => {
			const { n, unit } = lasting(min);
			return box({ flexDirection: 'column', alignItems: 'center', gap: 6, width: lane }, heading(n.toLocaleString('en-GB'), 86, { lineHeight: 1 }), small(unit, 28, { color: C.muted }), small(name, 33, { color: C.ink }));
		}))
	);
}

/** All of them on shelves, with the best turned to the front. */
async function shelves(y: Year, { w, h }: Place): Promise<Child> {
	const some = y.books.all.slice(0, 60).toReversed();
	if (some.length < 5) return fan(some, { w, h });
	const liked = new Set(y.books.best.slice(0, Math.max(1, Math.floor(some.length / 7))).map(({ bookId }) => bookId));
	const [drawn, pages] = await Promise.all([volumes(some), pagesOf(some)]);
	const books = drawn.map((volume, i) => ({ volume, title: some[i].title, pageCount: pages[i], faced: liked.has(some[i].bookId) }));
	const gap = h > w ? 72 : 44;
	const { high, rows } = shelve(books, w - 24, h, { most: 560, gap, faced: ({ faced }) => faced });
	return box({ flexDirection: 'column', alignItems: 'center', justifyContent: 'center', gap: gap - 14, width: w, height: h }, ...rows.map((places) => row(places, w - 24, high, BOARD, 14)));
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

async function tower(y: Year, { w, h }: Place, inks: readonly string[]): Promise<Child> {
	const strip = cloth(inks[2]);
	const on = legible(strip);
	const pile = y.books.all.slice(0, 36).toReversed();
	const [drawn, known] = await Promise.all([volumes(pile), pagesOf(pile)]);
	const pages = known.map((n) => n ?? 250);
	const all = pages.reduce((sum, n) => sum + n, 0);
	const tall = Math.min(h - 56, pile.length * 150);
	const long = w - 130;
	const cm = thickness(y.books.pages);
	const step = [1, 2, 5, 10, 20, 25, 50, 100, 200].find((s) => cm / s <= 9) ?? 500;
	const marks = Array.from({ length: Math.floor(cm / step) + 1 }, (_, i) => i * step);
	return box(
		{ position: 'relative', width: w, height: h, alignItems: 'flex-end' },
		box(
			{ flexDirection: 'column-reverse', alignItems: 'center', width: long, height: tall },
			...pile.map((book, i) => {
				const { tall: reach, luck } = dress(book.title);
				return box({ marginTop: 3, marginLeft: (luck - 0.5) * 90 }, spine(drawn[i], Math.round((long * (62 + (reach - 0.8) * 150)) / 100), Math.max(4, Math.round((tall * pages[i]) / all - 3)), true));
			})
		),
		svg({ w: 92, h: tall }, `<defs>${made('c', 'cloth')}<linearGradient id="r"><stop stop-color="#fff" stop-opacity=".16"/><stop offset=".3" stop-color="#fff" stop-opacity="0"/><stop offset="1" stop-opacity=".14"/></linearGradient></defs>${[strip, 'url(#c)', 'url(#r)'].map((fill) => `<rect width="92" height="${at(tall)}" rx="5" fill="${fill}"/>`).join('')}<path d="${Array.from({ length: Math.floor(cm / (step / 5)) + 1 }, (_, i) => `M0 ${at(tall - (i * step * tall) / 5 / cm)}h${i % 5 ? 12 : 0}`).join('')}" stroke="${on}" stroke-width="2.5" opacity=".5"/>`, { position: 'absolute', left: long + 32, bottom: 0 }),
		...marks.map((mark) => box({ position: 'absolute', left: long + 32, bottom: (mark / cm) * tall - (mark ? 14 : 0), alignItems: mark ? 'center' : 'flex-end', gap: 9 }, box({ width: 24, height: 3, background: on }), small(String(mark), 25, { lineHeight: 1.1, color: on }))),
		box({ position: 'absolute', right: 0, bottom: tall + 14, fontFamily: 'Sans', fontSize: 34, color: C.ink }, pileOf(y.books.pages).cm)
	);
}

async function best(y: Year, { w, h }: Place, inks: readonly string[]): Promise<Child> {
	/** What it was given is pressed on its corner. */
	const sealed = async (book: Node, high: number, out = 0.09) => box({ position: 'relative' }, book, y.books.best[0].rating && (await laid(seal(String(y.books.best[0].rating), inks[0], 'stars'), (high * 0.24) / 130, undefined, { position: 'absolute', right: -high * out, bottom: -high * 0.04 })));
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
		return box({ width: w, height: h, gap: 44, alignItems: 'center' }, await sealed(front(first, large, wide), large, -0.03), box({ flexDirection: 'column', justifyContent: 'space-between', height: large, flexShrink: 1 }, about(false), box({ gap: 18 }, ...rest.map((book) => front(book, Math.round(each * 1.5), Math.round(each))))));
	}
	const each = Math.round((w - 3 * 32) / 4);
	const left = h - each * 1.5 - 60 - 56 - 240;
	const high = Math.round(Math.min(left, w * 0.9));
	return box(
		{ flexDirection: 'column', alignItems: 'center', justifyContent: 'space-between', width: w, height: h },
		box({ flexDirection: 'column', alignItems: 'center', gap: 34 }, await sealed(front(first, high, Math.round((high * 2) / 3)), high), about(true)),
		box({ gap: 32, width: w, justifyContent: 'center' }, ...rest.map((book, i) => box({ flexDirection: 'column', gap: 16 }, front(book, Math.round(each * 1.5), each), books[i + 1].rating && stars(books[i + 1].rating!, 24))))
	);
}

async function others(y: Year, { w, h }: Place, inks: readonly string[]): Promise<Child> {
	const { writer, tags } = y.reading;
	const tall = h > w * 0.75;
	const size = Math.round(Math.min(w * 0.94, h * (tall ? 0.74 : 0.9)));
	const tint = (i: number) => inks[i % 3];
	const labels = await Promise.all(tags.slice(0, tall ? 5 : 4).map((tag, i) => laid(label(clip(tag, 24), tint(i)), 1.6)));
	const topics = labels.length > 0 && box({ flexWrap: 'wrap', justifyContent: 'center', gap: 20, width: tall ? w : w - size - 60 }, ...labels);
	const k = size / STAMP.h;
	const face = writer && (await laid(stamp(`@${writer.username}`, count(writer.essays, 'essay'), inks[0], true), k, await avatar(writer, Math.round(148 * k))));
	return tall
		? box({ flexDirection: 'column', alignItems: 'center', justifyContent: 'center', gap: 60, width: w, height: h }, face, topics)
		: box({ alignItems: 'center', justifyContent: 'space-evenly', width: w, height: h }, face, topics);
}

const LINES = [96, 100, 94, 98, 61, 0, 99, 95, 100, 92, 97, 44, 0, 98, 93, 100, 96, 90, 72, 0, 97, 99, 94, 58];
async function written(y: Year, { w, h }: Place, inks: readonly string[]): Promise<Child> {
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
		...[8, -9, 4, -5].slice(-Math.min(4, y.essays.published - 1) || 4).map((turn, i) => box({ ...leaf(turn, i % 2 ? '#dedad2' : '#cdc9c1'), overflow: 'hidden' }, creased(wide, high, i * 90))),
		box(
			{ ...leaf(-1.5, C.paper), flexDirection: 'column', overflow: 'hidden', color: C.print, boxShadow: SHADOW },
			creased(wide, high),
			image && box({ position: 'relative', width: wide, height: Math.round(high * 0.33) }, image),
			box(
				{ flexDirection: 'column', padding: inset },
				heading(clip(top.title, 80), titleSize(top.title, wide * 0.094, wide - inset * 2)),
				small(loved?.likeCount ? count(loved.likeCount, 'like') + (loved.commentCount ? `, ${count(loved.commentCount, 'comment')}` : '') : count(top.wordCount, 'word'), 29, { color: C.faded, margin: '18px 0 40px' }),
				...LINES.map((long) => box({ width: ((wide - inset * 2) * long) / 100, height: 9, marginBottom: 18, borderRadius: 2, background: long ? '#d2cec5' : 'transparent' }))
			)
		),
		// The tape and the seal lie on it, turned as it is.
		box({ position: 'absolute', left: (w - wide) / 2, top: (h - high) / 2, width: wide, height: high, transform: 'rotate(-1.5deg)' },
			await laid(tape(inks[2]), (wide * 0.32) / 150, undefined, { position: 'absolute', left: wide * 0.34, top: -high * 0.028 }),
			loved?.likeCount && (await laid(seal(loved.likeCount.toLocaleString('en-GB'), inks[0], 'liked'), (wide * 0.29) / 130, undefined, { position: 'absolute', left: wide * 0.77, top: high * 0.7 })))
	);
}

/* Both on 22 by 22, around the middle. */
const HEART = 'M0 9.4C-6.6 4.6-10.4.9-10.4-3.4-10.4-6.7-7.9-9-5-9-2.9-9-1-7.9 0-6 1-7.9 2.9-9 5-9 7.9-9 10.4-6.7 10.4-3.4 10.4.9 6.6 4.6 0 9.4Z';
const WORD = 'M-6-9H6a4.5 4.5 0 0 1 4.5 4.5V1A4.5 4.5 0 0 1 6 5.5H-.5L-6 10V5.5a4.5 4.5 0 0 1-4.5-4.5V-4.5A4.5 4.5 0 0 1-6-9Z';
async function company(y: Year, { w, h }: Place, inks: readonly string[]): Promise<Child> {
	const { likes, comments } = y.essays;
	const n = Math.min(900, y.people.heard || y.people.followers);
	const reach = Math.min(w, h) / 2;
	const inner = reach * (n < 40 ? 0.62 : 0.34);
	const outer = Math.min(reach * 0.97, Math.sqrt(inner ** 2 + n * (n < 40 ? 118 : 74) ** 2 * 0.34));
	const step = Math.sqrt((outer ** 2 - inner ** 2) / n);
	const dots = Array.from({ length: n }, (_, i) => {
		const r = Math.sqrt(inner ** 2 + (i + 0.7) * step ** 2);
		const angle = i * 2.399963;
		const size = Math.min(n < 40 ? 108 : 68, step * 1.22) * (0.72 + (0.28 * r) / outer);
		const heart = i < n * (likes + comments ? likes / (likes + comments) : 1);
		return `<path transform="translate(${at(w / 2 + Math.cos(angle) * r)} ${at(h / 2 + Math.sin(angle) * r)}) scale(${(size / 22).toFixed(3)})" d="${heart ? HEART : WORD}" fill="${inks[heart ? 1 : 2]}"${size > 46 ? ' stroke="#fbfaff" stroke-width="1.8" stroke-linejoin="round" paint-order="stroke"' : ''}/>`;
	}).join('');
	const face = Math.round(inner * 1.3);
	return box({ position: 'relative', width: w, height: h, alignItems: 'center', justifyContent: 'center' }, svg({ w, h }, dots, over), box({ position: 'absolute', left: w / 2 - face * 0.67, top: h / 2 - face * 0.67 }, drawing(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 130 130">${sealing(cloth(inks[0]))}</svg>`, face * 1.34, face * 1.34)), await avatar(y.reader, face, { position: 'absolute', left: (w - face) / 2, top: (h - face) / 2 }));
}

/** The year on the wall, with the months side by side as they fill the place best. */
async function days(y: Year, { w, h }: Place, inks: readonly string[]): Promise<Child> {
	const fits = (one: Drawn) => Math.min((w - 24) / one.w, (h - 30) / one.h);
	const [best] = [2, 3, 4, 6].map((across) => calendar(y, inks, across)).sort((a, b) => fits(b) - fits(a));
	return box({ width: w, height: h, alignItems: 'center', justifyContent: 'center' }, await laid(best, fits(best)));
}

async function thinker(y: Year, { w, h }: Place, inks: readonly string[]): Promise<Child> {
	const of = thinkerOf(y);
	if (!of) return null;
	const tall = h > w;
	const high = Math.min(tall ? h - 220 : h, 1000);
	const wide = Math.round((high * 5) / 7);
	const k = wide / 500;
	const face = box({ borderRadius: 26 * k, boxShadow: SHADOW }, await laid(likeness(of, inks), k, printed(await FACES[`../thinkers/${of.id}.jpg`](), Math.round(332 * k), Math.round(404 * k), duotone(inks[0]))));
	const why = (width: number, textAlign: string) => box({ flexDirection: 'column', width, alignItems: tall ? 'center' : 'flex-start' }, passage(of.because, 37, { color: C.ink, marginTop: 0, textAlign, textWrap: 'balance' }), passage(of.fact, 37, { marginTop: 12, textAlign, textWrap: 'balance', ...(tall ? { justifyContent: 'center' } : {}) }));
	return tall
		? box({ flexDirection: 'column', alignItems: 'center', justifyContent: 'space-between', width: w, height: h }, face, why(w * 0.92, 'center'))
		: box({ alignItems: 'center', justifyContent: 'space-between', width: w, height: h }, face, why(w - wide - 64, 'left'));
}

/** The hours as books, each as tall as it was busy: the morning, and under it or beside it the evening. */
async function dayShelf(y: Year, { w, h }: Place, inks: readonly string[]): Promise<Child> {
	const said = usualHour(y);
	const flag = said === null ? null : label(clockAt(said), inks[1], said > 6 && said < 18 ? 'time' : 'hour');
	const { hours } = y.days;
	const most = Math.max(1, ...hours);
	const usual = usualHour(y);
	const known = y.books.all;
	const drawn = await volumes(hours.map((_, hour) => known[(hour * 7) % Math.max(1, known.length)] ?? { title: `The hour of ${clockAt(hour)}`, bookAuthor: null, coverUrl: null }));
	const tall = h > w * 0.72;
	const wide = tall ? w : w / 2;
	const high = (tall ? h / 2 - 24 : h) - 118;
	const step = wide / 12;
	const flags = flag && usual !== null ? [await laid(flag, 1.3, undefined, { position: 'absolute', left: Math.min(wide - flag.w * 1.3, Math.max(0, ((usual % 12) + 0.5) * step - flag.w * 0.65)), top: 0 })] : [];
	const half = (from: number) =>
		box(
			{ position: 'relative', width: wide, height: high + 118 },
			...hours.slice(from, from + 12).map((n, i) => {
				const long = Math.round(high * (0.14 + 0.86 * Math.sqrt(n / most)));
				const it = from + i === usual;
				return n > 0 && box({ position: 'absolute', left: i * step, top: 56 + high - long - (it ? 14 : 0), opacity: it ? 1 : 0.78 }, spine(drawn[from + i], Math.floor(step - 2), long));
			}),
			flag && usual !== null && usual >= from && usual < from + 12 && flags[0],
			box({ position: 'absolute', left: 0, top: 56 + high, width: wide, height: 12, borderRadius: 4, background: BOARD }),
			...[0, 3, 6, 9].map((hour) => small(clockAt(from + hour), 27, { position: 'absolute', left: hour * step, top: 82 + high, lineHeight: 1, color: C.muted }))
		);
	return box({ flexDirection: tall ? 'column' : 'row', justifyContent: 'space-between', width: w, height: h }, half(0), half(12));
}

async function records(y: Year, { w, h }: Place, inks: readonly string[]): Promise<Child> {
	const marks = recordsOf(y);
	const books = await volumes(marks.map(({ book }) => book), 'L');
	const tints = spread(inks, Math.max(2, marks.length));
	const labels = await Promise.all(marks.map(({ kind, more }, i) => laid(label(h > w ? `${kind}, ${more}` : kind, tints[i]), h > w ? 1.35 : 1.15)));
	if (h > w) {
		// One under the other, each with its title beside it.
		const gap = 36;
		const high = Math.floor(Math.min(330, (h - gap * (marks.length - 1)) / marks.length));
		const wide = Math.round((high * 2) / 3);
		return box({ flexDirection: 'column', justifyContent: 'center', gap, width: w, height: h }, ...marks.map(({ book }, i) =>
			box({ alignItems: 'center', gap: 44, width: w }, front(books[i], high, wide), box({ flexDirection: 'column', gap: 16, width: w - wide - 44 }, labels[i], heading(clip(book.title, 64), titleSize(book.title, 60, w - wide - 44)), book.bookAuthor && passage(clip(book.bookAuthor, 40), 33, { marginTop: 2 })))));
	}
	const gap = 40;
	const wide = Math.round(Math.min((w - gap * (marks.length - 1)) / marks.length, ((h - 112) * 2) / 3));
	return box({ justifyContent: 'center', alignItems: 'center', gap, width: w, height: h }, ...marks.map(({ more }, i) => box({ flexDirection: 'column', gap: 10, width: wide }, front(books[i], Math.round(wide * 1.5), wide), box({ marginTop: 14 }, labels[i]), small(more, 28))));
}

const writersOf = (y: Year) => y.books.topAuthors.slice(0, 5).map(({ author }) => author);
/** The one they read most, and who came after. */
async function ranked(y: Year, { w, h }: Place, inks: readonly string[]): Promise<Child> {
	const [top, ...rest] = y.books.topAuthors;
	const tall = h > w * 0.8;
	const after = rest.slice(0, tall ? 4 : 3);
	const { found, complete } = await portraits(writersOf(y));
	const late = complete ? {} : { [DEGRADED]: '1' };
	/** Their books, and whoever wrote them on a stamp in front. */
	const held = async (place: Place): Promise<Child> => {
		const own = found.find(({ name }) => name === top.author);
		if (!own) return fan(top.covers, place);
		const k = Math.min(place.w * 0.46 / STAMP.w, place.h * 0.86 / STAMP.h);
		const node = box({ position: 'relative', width: place.w, height: place.h }, box({ position: 'absolute', left: place.w * 0.32, top: 0 }, await fan(top.covers, { w: place.w * 0.68, h: place.h * 0.94 })), await laid(stamp(top.author, count(top.books, 'book'), inks[0]), k, printed(own.src, Math.round(176 * k), Math.round(174 * k), duotone(inks[0])), { position: 'absolute', left: place.w * 0.02, top: place.h - STAMP.h * k - 26 }));
		Object.assign(node.props, late);
		return node;
	};
	const mini = (name: string, ink: string, high: number): Child => {
		const one = found.find((some) => some.name === name);
		const wide = Math.round(high * 0.86);
		return box({ padding: 4, borderRadius: 4, background: '#fbfaff' }, one ? image(printed(one.src, wide * 2, high * 2, duotone(ink)), wide, high) : box({ width: wide, height: high, alignItems: 'center', justifyContent: 'center', background: cloth(ink), color: legible(cloth(ink)), fontFamily: 'Title', fontSize: high * 0.7, lineHeight: 1 }, name[0]));
	};
	if (after.length < 2) return held({ w, h });
	const [each, set, wide] = tall ? [72, 42, w] : [60, 34, w * 0.5];
	const own = await Promise.all(after.map(({ covers }) => volumes(covers.slice(0, tall ? 5 : 3))));
	const list = box({ flexDirection: 'column', width: wide }, ...after.map(({ author, books }, i) => box({ alignItems: 'center', height: each, gap: 22 }, box({ width: 34, fontFamily: 'Title', fontSize: set, color: C.hint }, String(i + 2)), mini(author, inks[(i + 1) % 3], each - 22), box({ fontFamily: 'Title', fontSize: Math.min(set, (wide - 250) / (author.length * 0.44)), letterSpacing: '-0.02em', flexGrow: 1, whiteSpace: 'nowrap' }, author), box({ alignItems: 'flex-end', gap: 3, height: each - 12, marginRight: 6 }, ...own[i].map((book) => spine(book, 22, Math.round((each - 12) * dress(book.title).tall)))), small(String(books), set * 0.8))));
	return tall
		? box({ flexDirection: 'column', justifyContent: 'space-between', width: w, height: h }, await held({ w, h: h - each * after.length - 24 }), list)
		: box({ alignItems: 'center', justifyContent: 'space-between', width: w, height: h }, await held({ w: w * 0.46, h }), list);
}

/* ── All of it ──────────────────────────────────────────────────────────── */

/** Figures in a box of their own height: the face leaves room over them that nothing stands in. */
const digits = (text: string, size: number, style: Style = {}) =>
	box({ height: size * 0.72, ...style }, box({ position: 'relative', top: size * 0.13, fontFamily: 'Title', fontSize: size, lineHeight: 0.72, letterSpacing: '-0.045em', whiteSpace: 'nowrap' }, text));

/** Books on a board, as wide as the place, with some of them turned to the front. */
async function stood(y: Year, width: number, high: number, fronts: number, sides: number, board: string): Promise<Node | null> {
	const shown = shelfOf(y, fronts, sides);
	if (!shown.length) return null;
	const some = shown.map(({ book }) => book);
	const [drawn, pages] = await Promise.all([volumes(some), pagesOf(some)]);
	const books = drawn.map((volume, i) => ({ volume, title: some[i].title, pageCount: pages[i], faced: shown[i].faced }));
	const { rows } = shelve(books, width, high, { rows: 1, gap: 0, most: high, centred: true, faced: ({ faced }) => faced });
	return row(rows[0], width, high, board, 12);
}

/** A photograph in two inks, cut to size, with the head at the top of it. */
function printed(src: string, w: number, h: number, [dark, light]: readonly [string, string]): string {
	const { data } = raster(`<svg xmlns="http://www.w3.org/2000/svg" xmlns:xlink="http://www.w3.org/1999/xlink" width="${w}" height="${h}"><image width="${w}" height="${h}" preserveAspectRatio="xMidYMin slice" xlink:href="${src}"/></svg>`);
	// As much between dark and light as there is room for, whatever light it was taken in.
	const greys = Array.from({ length: w * h }, (_, i) => data[i * 4] * 0.299 + data[i * 4 + 1] * 0.587 + data[i * 4 + 2] * 0.114);
	const sorted = Float32Array.from(greys).sort();
	const [low, top] = [sorted[Math.floor(w * h * 0.02)], sorted[Math.floor(w * h * 0.98)]];
	const [from, to] = [dark, light].map((hex) => [1, 3, 5].map((n) => parseInt(hex.slice(n, n + 2), 16)));
	for (let i = 0; i < data.length; i += 4) {
		const grey = Math.min(1, Math.max(0, (greys[i / 4] - low) / Math.max(24, top - low)));
		for (let n = 0; n < 3; n++) data[i + n] = from[n] + (to[n] - from[n]) * grey;
		data[i + 3] = 255;
	}
	return `data:image/jpeg;base64,${Buffer.from(encode({ width: w, height: h, data }, 90)).toString('base64')}`;
}

/** Bookmarks from under the shelf, as wide together as it is. */
function hung(y: Year, w: number, long: number, inks: readonly string[]): Node {
	const marks = marksOf(y);
	const gap = w * 0.021;
	const wide = (w - gap * (marks.length - 1)) / marks.length;
	const tints = cloths(inks, marks.length);
	return box({ position: 'relative', width: w, height: long }, ...marks.flatMap(({ id, value, unit, label }, i) => {
		const h = long * REACH[i];
		const left = i * (wide + gap);
		const { shape, threads } = ribbon(wide, h);
		const ink = legible(tints[i]);
		const k = Math.min(wide, h * 0.8);
		const set = Math.min(k * 0.42, (wide * 0.76) / ((value.length + (unit ? 1 : 0)) * 0.44));
		return [
			svg({ w: wide, h: h + 20 }, `<defs>${made('c', 'cloth')}<filter id="b" x="-20%" y="-20%" width="140%" height="140%"><feGaussianBlur stdDeviation="7"/></filter><linearGradient id="s" x2="0" y2="1"><stop stop-color="#000" stop-opacity=".34"/><stop offset=".1" stop-color="#000" stop-opacity="0"/><stop offset=".55" stop-color="#fff" stop-opacity=".09"/><stop offset="1" stop-color="#000" stop-opacity=".1"/></linearGradient></defs><path d="${shape}" transform="translate(0 9)" opacity=".34" filter="url(#b)"/><path d="${shape}" fill="${tints[i]}"/><path d="${shape}" fill="url(#c)"/><path d="${shape}" fill="url(#s)"/><path d="${threads}" stroke="${ink}" stroke-opacity=".34" stroke-width="2" stroke-dasharray="7 5" fill="none"/>`, { position: 'absolute', left, top: 0 }),
			box({ position: 'absolute', left, top: 0, width: wide, height: h - wide * 0.31, flexDirection: 'column', alignItems: 'center', justifyContent: 'flex-end' },
				drawing(icon(id, ink), k * 0.24, k * 0.24, { marginBottom: k * 0.09 }),
				box({ alignItems: 'flex-end', gap: 4, color: ink }, digits(value, set), unit && digits(unit, set * 0.5, { letterSpacing: 0 })),
				small(label, Math.min(k * 0.15, (wide * 1.6) / label.length), { color: ink, marginTop: k * 0.075, lineHeight: 1.1 }))
		];
	}));
}

/** One of the drawings, so many times as large, with its words and its pictures set on it. */
async function laid({ w, h, art, over: above, words, plates, tilt }: Drawn, k: number, face?: string | Node, style: Style = {}): Promise<Node> {
	const covers = await volumes(plates.flatMap(({ book }) => book ?? []));
	// What a shadow or a ribbon needs around it.
	const out = 16;
	const layer = (body: string) => drawing(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="${-out} ${-out} ${w + out * 2} ${h + out * 2}">${body}</svg>`, (w + out * 2) * k, (h + out * 2) * k, { position: 'absolute', left: -out * k, top: -out * k });
	return box({ position: 'relative', width: w * k, height: h * k, ...style, ...(tilt ? { transform: `rotate(${tilt}deg)` } : {}) },
		layer(art),
		...plates.map(({ x, y, w, h, round = 0, arch, book }) => {
			const src = book ? covers.shift()! : (face as string);
			const place = { position: 'absolute', left: x * k, top: y * k };
			if (!book && typeof face === 'object') return box(place, face);
			if (!book && !face) return null;
			return typeof src === 'object' && !src.src ? box(place, front(src, h * k, w * k)) : image(typeof src === 'object' ? src.src! : src!, w * k, h * k, { ...place, ...(arch ? { borderTopLeftRadius: round * k, borderTopRightRadius: round * k } : { borderRadius: round * k }), objectFit: 'cover' });
		}),
		above && layer(above),
		...words.map(({ x, y, size, text, ink, face, from = 'start' }) =>
			box({ position: 'absolute', left: (from === 'start' ? x : x - w) * k, top: (y - size * (face === 'title' ? 0.735 : 0.86)) * k, width: w * k * (from === 'middle' ? 2 : 1), ...(from === 'middle' ? { left: (x - w) * k } : {}), justifyContent: from === 'start' ? 'flex-start' : from === 'end' ? 'flex-end' : 'center', fontFamily: face === 'title' ? 'Title' : 'Sans', fontSize: size * k, lineHeight: 1, letterSpacing: face === 'title' ? '-0.025em' : 0, whiteSpace: 'nowrap', color: ink }, text)));
}

/** What lies below the book, next to each other. */
async function strewn(y: Year, w: number, inks: readonly string[]): Promise<Node | null> {
	const thinker = thinkerOf(y);
	const things = keepsakes(y, thinker, inks);
	if (!things.length) return null;
	const face = thinker && printed(await FACES[`../thinkers/${thinker.id}.jpg`](), 156, 188, duotone(inks[0]));
	const k = Math.min(1, w / (3 * APART + 910));
	return box({ width: w, justifyContent: 'center', gap: APART * k }, ...(await Promise.all(things.map((thing) => laid(thing, k, face ?? undefined)))));
}

/** Writers and books on stamps, a little askew, and the postmark over the last of them. */
async function posted(y: Year, stamps: Stamp[], h: number, apart: number, inks: readonly string[]): Promise<{ row: Node | null; credits: string[] }> {
	const k = h / STAMP.h;
	const w = STAMP.w * k;
	const { found, complete } = await portraits(stamps.flatMap(({ author }) => author ?? []));
	const tints = cloths(inks, Math.max(2, stamps.length));
	const [inner, high] = [Math.round(w * 0.82), Math.round(h * 0.65)];
	const drawn = await Promise.all(stamps.map(async ({ author, book, name, note }, i) => {
		const face = author && found.find((one) => one.name === author);
		const [volume] = face ? [] : await volumes([book], 'L');
		const [dark, light] = duotone(tints[i]);
		const art = face ? image(printed(face.src, inner, high, [dark, light]), inner, high)
			: box({ width: inner, height: high, alignItems: 'center', justifyContent: 'center', background: tints[i] }, front(volume, Math.round(high * 0.86), Math.round(high * 0.86 * Math.min(0.72, volume.ratio))));
		const set = Math.min(27 * k, (inner * 0.98) / (name.length * 0.47));
		return box({ position: 'relative', width: w, height: h, transform: `rotate(${TILT[i % 4]}deg)` },
			svg({ w: w + 30, h: h + 30 }, `<defs>${made('p', 'paper', i * 97, i * 61)}<filter id="b" x="-20%" y="-20%" width="140%" height="140%"><feGaussianBlur stdDeviation="8"/></filter></defs><g transform="translate(15 10)"><path d="${perforated(w, h, 5.4 * k)}" transform="translate(0 8)" opacity=".36" filter="url(#b)"/><path d="${perforated(w, h, 5.4 * k)}" fill="#fbfaff"/><path d="${perforated(w, h, 5.4 * k)}" fill="url(#p)"/></g>`, { position: 'absolute', left: -15, top: -10 }),
			box({ position: 'absolute', left: (w - inner) / 2, top: (w - inner) / 2, width: inner, flexDirection: 'column', color: dark },
				art,
				box({ fontFamily: 'Title', fontSize: set, lineHeight: 1, height: 27 * k, alignItems: 'flex-end', marginTop: 9 * k, letterSpacing: '-0.02em', whiteSpace: 'nowrap' }, name),
				small(note, 18.5 * k, { color: dark, lineHeight: 1.1, marginTop: 5 * k, opacity: 0.8 })));
	}));
	const n = stamps.length;
	const sealed = legible(cloths(inks, 1)[0]);
	const row = n > 0 && box({ position: 'relative', width: w * n + apart * (n - 1), height: h, gap: apart }, ...drawn,
		box({ position: 'absolute', right: -32 * k, top: -46 * k, width: 122 * k, height: 122 * k, transform: 'rotate(12deg)' },
			drawing(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 130 130">${sealing(cloths(inks, 1)[0])}<circle cx="65" cy="65" r="49" fill="none" stroke="${sealed}" stroke-opacity=".5" stroke-width="2" stroke-dasharray="4 4.55"/></svg>`, 122 * k, 122 * k, over),
			box({ position: 'absolute', left: 0, top: 27 * k, width: 122 * k, flexDirection: 'column', alignItems: 'center', color: sealed }, eye(38 * k, 1.9, {}, sealed), box({ fontFamily: 'Title', fontSize: 29 * k, lineHeight: 1, marginTop: -4 * k }, String(y.year)))));
	// With a portrait still to come it is not kept for long.
	if (row && !complete) row.props[DEGRADED] = '1';
	return { row: row || null, credits: found.flatMap(({ credit }) => credit ?? []) };
}

/** The picture that is meant to be sent. */
async function poster(y: Year, size: Size, inks: readonly string[]): Promise<Node> {
	const tall = size === STORY;
	const [side, top, bottom] = tall ? [56, 112, 44] : [52, 32, 18];
	const w = size.width - side * 2;
	const { username } = y.reader;
	const soft = 'rgba(255,255,255,0.8)';
	const between = { display: 'flex', alignItems: 'center', justifyContent: 'space-between', width: w };

	const brand = tall ? 44 : 38;
	const head = box(between,
		box({ alignItems: 'center', gap: 20 }, await avatar(y.reader, tall ? 96 : 76), heading(`@${username}`, Math.min(tall ? 84 : 64, (w * 1.28) / Math.max(8, username.length)), { lineHeight: 1.1 })),
		box({ alignItems: 'center', gap: 12, fontFamily: 'Title', fontSize: brand, lineHeight: 1, letterSpacing: '-0.035em' }, eye(brand + 4), username.length < 13 && 'Tractatus'));

	// The books stand in front of the year, a little way up its figures, and the bookmarks hang below them.
	const year = tall ? 412 : 300;
	const high = tall ? 296 : 216;
	const books = await stood(y, w, high, tall ? 3 : 4, tall ? 4 : 6, 'rgba(255,255,255,0.5)');
	const figure = Math.round(year * 0.72);
	const cover = books ? Math.round(high * (tall ? 0.42 : 0.36)) : 0;
	const board = figure + (books ? high + 12 - cover : 34);
	const long = tall ? 262 : 226;
	const before = box({ position: 'relative', width: w, height: board + long },
		box({ position: 'absolute', left: 0, top: 0, width: w, justifyContent: 'center' }, digits(String(y.year), year)),
		box({ position: 'absolute', left: 12, top: board - 2 }, hung(y, w - 24, long, inks)),
		books ? box({ position: 'absolute', left: 0, top: figure - cover }, books) : box({ position: 'absolute', left: 0, top: board - 12, width: w, height: 12, borderRadius: 4, background: 'rgba(255,255,255,0.5)' }));

	const thinker = thinkerOf(y);
	const stamps = stampsOf(y, tall ? 4 : 3);
	const { row, credits } = await posted(y, stamps, tall ? 250 : 202, tall ? 44 : 14, inks);
	const open = openBook(y, inks, tall || !row);
	const book = open && (await laid(open, (tall ? w : row ? 420 : 700) / open.w));
	const middle = tall || !row ? book : box({ width: w, alignItems: 'center', justifyContent: 'space-between' }, row, book);
	const things = await strewn(y, tall ? w : w * 0.8, inks);

	const host = new URL(PUBLIC_ORIGIN).host;
	const by = thanksFor(thinker, credits);
	const tiny = (thinker || row) && small(by, Math.min(tall ? 17 : 14, (w * 1.95) / by.length), { color: 'rgba(255,255,255,0.6)', lineHeight: 1.1 });
	const foot = tall ? box({ flexDirection: 'column', gap: 8, width: w }, box(between, small(host, 25, { color: C.ink, lineHeight: 1.1 }), small(spanOf(y.year!), 25, { color: soft, lineHeight: 1.1 })), tiny) : tiny && box({ width: w, justifyContent: 'center' }, tiny);

	// A few glints where nothing is to be read.
	const glints: [x: number, y: number, r: number][] = tall ? [[60, 326, 2.6], [36, 392, 1.2], [1024, 310, 3], [1046, 380, 1.3]] : [[80, 196, 2.3], [48, 252, 1.2], [1002, 180, 2.6], [1036, 246, 1.3]];
	const shine = svg({ w: size.width, h: size.height }, glints.map(([x, z, r], i) => `<path d="${SPARK}" transform="translate(${x} ${z}) scale(${r})" fill="${i % 3 ? inks[i % 3] : '#fff'}"/>`).join(''), over);

	return box({ ...size, position: 'relative', flexDirection: 'column', alignItems: 'center', justifyContent: 'space-between', padding: `${top}px 0 ${bottom}px`, color: C.ink }, shine, head, before, tall && row, middle, things, foot);
}

const ARTS: Record<Exclude<SceneId, 'open' | 'sum'>, Art> = {
	time: ribbons, books: shelves, pages: tower, author: ranked, best, records, hour: dayShelf, read: others, wrote: written, people: company, days, thinker
};

/* ── The picture ────────────────────────────────────────────────────────── */

export { paperAsked } from '$lib/sum';
export const shapeOf = (url: URL): Size => (url.searchParams.get('shape') === 'square' ? SQUARE : STORY);
/** Null when there is nothing of that kind to say about this year. */
export function sceneOf(y: Year, asked: string | null): SceneId | null {
	return scenesOf(y).find((id) => id === (asked ?? 'sum')) ?? null;
}

/** The sheet all of it stands on, and where it is lit: as behind the slide, on a phone. */
function lying(y: Year, dye: Dye | null, id: SceneId, { width, height }: Size): { under: Pixels; pool: Pool } {
	const seed = seedOf(y.reader);
	const [x, z, size, share] = POOLS[id];
	// It is out of focus, so half the dots will do.
	const sheet = id === 'open' || id === 'sum' ? seed : `${seed} ${id}`;
	return { under: sheetOf(sheet, width / 2, height / 2, { mood: inOrder(dye ?? quiet(sheet)) }), pool: { x: 0.5 + (x / 100) * 1.44, y: 0.5 + (z / 100) * 0.92, across: 0.72 * size, down: 0.46 * size, share } };
}
/** A light begins with its shade, and a dye with its field. */
const inOrder = ([field, shade, ...rest]: Dye): Mood => [shade, field, ...rest];
/** What they made their own is read off their picture, unless other colours were asked for. */
const dyed = async (y: Year, paper: Paper): Promise<Dye | null> => dyeOn(paper) ?? (await dyeBehind(y.reader.avatarUrl));

/** The figures of the year are windows onto the reader's own marbled sheet. */
async function opening(y: Year, size: Size, over: Pixels, dye: Dye | null): Promise<Pixels> {
	const { width, height } = size;
	const tall = height > width;
	const digits = String(y.year);
	const set = { fontFamily: 'Title', lineHeight: 0.88, letterSpacing: '-0.05em', color: '#fff', fontSize: tall ? 670 : 400 };
	const mask = await flat(box({ ...size, flexDirection: 'column', alignItems: 'center', justifyContent: 'center', paddingTop: tall ? 104 : 76 }, ...(tall ? [digits.slice(0, 2), digits.slice(2)] : [digits]).map((row) => box(set, row))), size);
	const marble = sheetOf(seedOf(y.reader), width, height, { mood: inOrder(dye ?? quiet(seedOf(y.reader))) });
	for (let i = 0; i < width * height; i++) {
		const share = mask.data[i * 4 + 3] / 255;
		if (!share) continue;
		for (let n = 0; n < 3; n++) over.data[i * 4 + n] = over.data[i * 4 + n] * (1 - share) + Math.min(255, marble.data[i * 4 + n] * 1.16 + 8) * share;
		over.data[i * 4 + 3] = Math.max(over.data[i * 4 + 3], mask.data[i * 4 + 3]);
	}
	return over;
}

/** Bits of paper in the air, where they do not lie on anything that is to be read. */
function confetti({ width: w, height: h }: Size, inks: readonly string[], many: number, clear: (x: number, y: number) => boolean): Node {
	let luck = 7;
	const next = () => ((luck = (Math.imul(luck, 1103515245) + 12345) & 0x7fffffff) >>> 8) / 0x7fffff;
	const bits = Array.from({ length: many }, (_, i) => {
		const [x, y, turn, flip] = [next() * w, next() * h, next() * 360, 0.25 + next() * 0.75];
		const long = i % 3 ? 20 + next() * 20 : 14;
		return clear(x / w, y / h) ? `<rect transform="translate(${at(x)} ${at(y)}) rotate(${at(turn)}) scale(1 ${flip.toFixed(2)})" x="${at(-long / 2)}" y="-5" width="${at(long)}" height="${i % 3 ? 10 : 14}" fill="${inks[i % 3]}"/>` : '';
	});
	return svg({ w, h }, bits.join(''), over);
}

export async function yearPicture(y: Year, id: SceneId, size: Size, paper: Paper = 'own'): Promise<{ picture: Uint8Array; complete: boolean }> {
	// The last one is in the colours of their face, whether that is a photograph or was painted for them.
	const dye = (await dyed(y, paper)) ?? (id === 'sum' ? faceDye(seedOf(y.reader)) : null);
	const inks = inksOf(paper, seedOf(y.reader), dye);
	const { under, pool } = lying(y, dye, id, size);
	const finished = (node: Node, pixels: Pixels) => ({ picture: new Uint8Array(encode(lit(under, pixels, pool), 91)), complete: !JSON.stringify(node).includes(DEGRADED) });
	if (id === 'sum') {
		const node = await poster(y, size, inks);
		return finished(node, await flat(node, size));
	}
	const tall = size === STORY;
	// Phones put things of their own over the top and the bottom of a story.
	const [side, top, bottom] = tall ? [84, 160, 150] : [64, 48, 52];
	const w = size.width - side * 2;
	const say = sayingOf(y, id, false);
	const named = id === 'author';
	const { username } = y.reader;
	const name = `@${username}`;

	const brand = (set: number) => box({ alignItems: 'center', gap: 14, fontFamily: 'Title', fontSize: set, lineHeight: 1, letterSpacing: '-0.035em' }, eye(set + 4), 'Tractatus');
	const head = id === 'open' ? box({ width: w, height: 84, justifyContent: 'center', alignItems: 'center' }, brand(52))
		: box({ alignItems: 'center', justifyContent: 'space-between', width: w, height: 84 }, box({ alignItems: 'center', gap: 20 }, await avatar(y.reader, 84), heading(name, Math.min(68, (w * 1.2) / Math.max(9, name.length)), { lineHeight: 1.1 })), box({ fontFamily: 'Title', fontSize: 56, lineHeight: 1, letterSpacing: '-0.035em' }, String(y.year)));
	const foot = id === 'open' ? box({ flexDirection: 'column', alignItems: 'center', width: w }, heading(name, Math.min(tall ? 190 : 118, (w * 1.7) / Math.max(7, name.length)), { lineHeight: 1.12, letterSpacing: '-0.045em' }), small(new URL(PUBLIC_ORIGIN).host, 29, { marginTop: 22 }))
		: box({ alignItems: 'center', justifyContent: 'space-between', width: w, height: 44 }, brand(40), small(new URL(PUBLIC_ORIGIN).host, 29));

	const of = id === 'thinker' ? thinkerOf(y) : null;
	const credits = id === 'author' ? (await portraits(writersOf(y))).found : [];
	const by = (of || credits.length > 0) && small(thanksFor(of, credits.flatMap(({ credit }) => credit ?? [])), 17, { position: 'absolute', left: side, bottom: bottom - 34, width: w, color: 'rgba(255,255,255,0.6)', lineHeight: 1.1 });

	const number = say.n?.toLocaleString('en-GB') ?? '';
	const alone = say.n === undefined && !say.of;
	const words = box(
		{ flexDirection: 'column', width: w },
		id === 'open' ? passage('A year in books and essays', 52, { marginTop: 0, color: C.ink, fontFamily: 'Title', width: w, justifyContent: 'center', textAlign: 'center' })
		: heading(say.lead, alone ? Math.min(tall ? 92 : 72, (w * 2.05) / Math.max(12, say.lead.length)) : Math.min(tall ? 56 : 46, (w * 2) / say.lead.length), alone ? {} : { letterSpacing: '-0.015em' }),
		number && heading(number, Math.min(tall ? 340 : 200, w / (number.length * 0.47)), { lineHeight: 0.86, letterSpacing: '-0.055em', marginTop: tall ? 30 : 18, marginLeft: -6 }),
		say.of && (named || id === 'hour' ? heading(say.of, id === 'hour' ? (tall ? 300 : 180) : titleSize(say.of, tall ? 176 : 116, w), { lineHeight: 0.96, marginTop: 14 }) : heading(say.of, tall ? 66 : 50, { marginTop: tall ? 12 : 4, letterSpacing: '-0.02em' })),
		tall && say.line && passage(say.line, 42, { marginTop: 18, color: C.muted })
	);

	/** How tall the words are is only known once they are set, and what is left is for the rest. */
	const [high, last] = await Promise.all([measured(words, w), measured(foot, w)]);
	const gaps = tall ? 54 : 32;
	const place = { w, h: Math.floor(size.height - top - bottom - 84 - last - high - gaps * 3) };
	const art = id === 'open' ? box({ width: w, height: place.h }) : await ARTS[id](y, place, inks);
	const node = box({ ...size, position: 'relative', flexDirection: 'column', alignItems: 'center', justifyContent: 'space-between', padding: `${top}px 0 ${bottom}px`, color: C.ink }, head, words, box({ width: place.w, height: place.h, justifyContent: 'center' }, art), foot, by, id === 'open' && confetti(size, inks, 150, (x, z) => z > (tall ? 0.2 : 0.24) && z < (tall ? 0.79 : 0.76)));

	const pixels = await flat(node, size);
	return finished(node, id === 'open' ? await opening(y, size, pixels, dye) : pixels);
}

async function measured(words: Node, width: number): Promise<number> {
	return Number(/height="([\d.]+)"/.exec(await outline(words, width))?.[1] ?? 0);
}

/** What goes with a link to it: whose it is, the year, and their books in front of it, on their own paper. */
export async function yearCard(y: Year, versioned: boolean): Promise<Response> {
	const { width, height } = WIDE;
	const side = 56;
	const w = width - side * 2;
	const name = `@${y.reader.username}`;
	const dye = (await dyed(y, 'own')) ?? faceDye(seedOf(y.reader));
	const inks = inksOf('own', seedOf(y.reader), dye);
	const high = 206;
	const [face, books] = await Promise.all([avatar(y.reader, 96), stood(y, w, high, 5, 9, 'rgba(255,255,255,0.42)')]);
	const node = box(
		{ ...WIDE, position: 'relative', color: C.ink },
		confetti(WIDE, inks, 84, (x, z) => (z > 0.2 && z < 0.6 && x > 0.915) || (z < 0.23 && x > 0.4 && x < 0.74)),
		box({ position: 'absolute', left: side, top: 36, width: w, alignItems: 'center', justifyContent: 'space-between' },
			box({ alignItems: 'center', gap: 24 }, face, heading(name, Math.min(92, (w * 1.35) / Math.max(9, name.length)), { lineHeight: 1.1, letterSpacing: '-0.04em' })),
			box({ alignItems: 'center', gap: 14, fontFamily: 'Title', fontSize: 44, lineHeight: 1, letterSpacing: '-0.035em' }, eye(48), 'Tractatus')),
		box({ position: 'absolute', left: side - 10, top: books ? 158 : 210 }, digits(String(y.year), books ? 350 : 420)),
		box({ position: 'absolute', left: books ? 838 : 880, top: books ? 160 : 230, flexDirection: 'column', gap: books ? 18 : 30 }, ...figuresOf(y).slice(0, 3).map(([value, label]) => box({ alignItems: 'flex-end', gap: 14 }, digits(value, 74), box({ fontFamily: 'Sans', fontSize: 31, lineHeight: 1 }, label)))),
		books && box({ position: 'absolute', left: side, top: height - high - 12 - 34 }, books)
	);
	const under = sheetOf(seedOf(y.reader), width / 2, height / 2, { mood: inOrder(dye) });
	const pixels = lit(under, await flat(node, WIDE), { x: 0.5, y: 0.34, across: 1.15, down: 1.25, share: 0.86 });
	return sent(encode(pixels, 89), !JSON.stringify(node).includes(DEGRADED), versioned);
}
