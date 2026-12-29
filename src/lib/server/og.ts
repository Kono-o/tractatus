/**
 * Link preview cards, 1200×630. They are all built alike: our name, what this is and who made it down
 * the left, and beside that a sheet of marbled paper in the page's own colours with the thing itself
 * lying on it, a book, a shelf, the essay's first page. With `?shape=square` the sheet is above the
 * words instead, for sending as a picture.
 */
import { error } from '@sveltejs/kit';
import { read } from '$app/server';
import satori, { type Font } from 'satori';
import paperTile from '$lib/textures/paper.png?inline';
import clothTile from '$lib/textures/cloth.png?inline';
import { made, woven } from '$lib/texture';
import title from './fonts/title-latin.woff?url';
import titleExt from './fonts/title-latin-ext.woff?url';
import text from './fonts/text-latin.woff?url';
import textExt from './fonts/text-latin-ext.woff?url';
import sans from './fonts/sans-latin.woff?url';
import sansExt from './fonts/sans-latin-ext.woff?url';
import narrow from './fonts/back-narrow.woff?url';
import didone from './fonts/back-didone.woff?url';
import round from './fonts/back-round.woff?url';
import slab from './fonts/back-slab.woff?url';
import old from './fonts/back-old.woff?url';
import fat from './fonts/back-fat.woff?url';
import type { AuthorRef, BookStats, EssayCover } from '$lib/api/schema';
import { ApiError } from '$lib/api/errors';
import { cloth, fit } from '$lib/cloth';
import { count } from '$lib/format';
import { LASHES, SHUT, STROKE } from '$lib/eye';
import { fromDye, fromPixels, fromSeed, fromTitle, type Mood } from '$lib/light';
import { createMarked, picturesOf, plainText } from '$lib/markdown/grammar';
import { bind } from '$lib/binding';
import type { Place } from '$lib/shelf';
import letters from '$lib/letters.json';
import { EDGE as DRAWN, drawBack, footing, skinFrom, skinOf, type Face, type Skin } from '$lib/spine';
import { COVER, nearCover } from './covers';
import { PRESSED, STAMPS } from './drawings';
import { dyeBehind, measure } from './faces';
import { publicBase } from './r2';
import { SQUARE, WIDE, compose, encode, raster, type Paper, type Pixels, type Size } from './scene';
import { sheetOf } from './sheet';

export const C = { ink: '#ffffff', muted: '#d6d3d0', hint: '#a5a2a8', faint: 'rgba(255,255,255,0.2)', paper: '#f8f4ec', print: '#1d1a17', faded: '#7b746a' };

export type Style = Record<string, string | number>;
export type Node = { type: string; props: Record<string, unknown> };
export type Child = Node | string | null | undefined | false | 0;

export function el(type: string, props: Record<string, unknown>, children: Child[]): Node {
	const kept = children.filter((c): c is Node | string => Boolean(c));
	return { type, props: { ...props, children: kept.length === 1 ? kept[0] : kept } };
}
/** satori requires every element with several children to be flex, so they all are. */
export const box = (style: Style, ...children: Child[]) => el('div', { style: { display: 'flex', boxSizing: 'border-box', flexShrink: 0, ...style } }, children);

let fonts: Promise<Font[]> | undefined;
const loadFonts = () =>
	(fonts ??= Promise.all(
		[
			{ name: 'Title', url: title },
			{ name: 'Title', url: titleExt },
			{ name: 'Text', url: text },
			{ name: 'Text', url: textExt },
			{ name: 'Sans', url: sans },
			{ name: 'Sans', url: sansExt },
			{ name: 'Narrow', url: narrow },
			{ name: 'Didone', url: didone },
			{ name: 'Round', url: round },
			{ name: 'Slab', url: slab },
			{ name: 'Old', url: old },
			{ name: 'Fat', url: fat }
		].map(async ({ name, url }) => ({ name, data: await read(url).arrayBuffer(), weight: 400 as const, style: 'normal' as const }))
	));

/** Marks a card drawn without a picture it should have had, so it is not kept for long. */
export const DEGRADED = 'data-degraded';

/**
 * Pictures come only from hosts we chose. An avatar address is text a user can set, and this server
 * must not fetch whatever it says.
 */
async function picture(url: string | null | undefined): Promise<{ src: string; ratio: number } | null> {
	const base = publicBase();
	if (!url) return null;
	const [, cover] = /^https:\/\/covers\.openlibrary\.org\/b\/id\/([^/?]+)$/.exec(url) ?? [];
	if (cover && COVER.test(cover)) {
		const data = await nearCover(cover).catch(() => null);
		return data && { src: `data:image/jpeg;base64,${data.toString('base64')}`, ratio: shape(data) };
	}
	if (!((base && url.startsWith(`${base}/`)) || url.startsWith('https://covers.openlibrary.org/'))) return null;
	try {
		const response = await fetch(url, { signal: AbortSignal.timeout(6000) });
		const type = response.headers.get('content-type') ?? '';
		if (!response.ok || !/^image\/(jpeg|png)/.test(type)) return null;
		const data = Buffer.from(await response.arrayBuffer());
		// Open Library's "no cover" is a 1×1 pixel.
		if (data.length <= 500 || data.length >= 5_000_000) return null;
		return { src: `data:${type.split(';')[0]};base64,${data.toString('base64')}`, ratio: shape(data) };
	} catch {
		return null;
	}
}

/** Width over height. */
function shape(data: Buffer): number {
	const found = measure(data);
	return found ? found.width / found.height : 2 / 3;
}

export const image = (src: string, width: number, height: number, style: Style = {}, extra = {}): Node => el('img', { src, width, height, style: { width, height, flexShrink: 0, ...style }, ...extra }, []);
const TILES = { paper: paperTile, cloth: clothTile };
export const drawing = (svg: string, width: number, height: number, style: Style = {}): Node => image(`data:image/svg+xml;base64,${Buffer.from(woven(svg, TILES)).toString('base64')}`, width, height, style);

/* The words. */

export function clip(text: string, max: number): string {
	const flat = text.replace(/\s+/g, ' ').trim();
	if (flat.length <= max) return flat;
	return `${flat.slice(0, max).replace(/\s+\S*$/, '').replace(/[\s.,;:!?–-]+$/, '')}…`;
}

/** As much of it as fits, up to the end of a sentence if one ends in good time. An initial is not one. */
export function brief(text: string, max: number): string {
	const flat = text.replace(/\s+/g, ' ').trim();
	const whole = flat.length > max && /^.*[\p{Ll}\d]{2}[.!?]["'”’)]*(?=\s)/u.exec(flat.slice(0, max + 1))?.[0];
	return whole && whole.length > max * 0.35 ? whole : clip(flat, max);
}

/** Long titles step down in size instead of being cut, and so does one that is nearly short enough for one line. */
export const titleSize = (text: string, largest: number, width: number) =>
	Math.round(
		Math.max(
			34,
			Math.min(
				largest * (text.length > 110 ? 0.5 : text.length > 70 ? 0.6 : text.length > 40 ? 0.74 : text.length > 22 ? 0.88 : 1),
				(width * 2.1) / (text.length < 17 ? text.length : Math.max(...text.split(/[\s-]+/).map((word) => word.length)))
			)
		)
	);

/** Only a word that could never fit may be broken: satori would also break at an apostrophe. */
const whole = (text: string): Style => (/\S{27}/.test(text) ? { wordBreak: 'break-word' } : {});

export const heading = (text: string, size: number, style: Style = {}) => {
	const set = { fontFamily: 'Title', fontSize: size, lineHeight: 1.04, letterSpacing: '-0.032em', textWrap: 'balance', ...whole(text), ...style };
	if (text[0] !== '@') return box(set, text);
	// As in app.css: the title face's own @ is as large as a capital.
	return box({ ...set, alignItems: 'flex-end' }, box({ fontFamily: 'Sans', fontSize: size * 0.72, marginRight: size * 0.03, marginBottom: size * 0.1 }, '@'), text.slice(1));
};
export const passage = (text: string, size = 30, style: Style = {}) =>
	box({ marginTop: 20, fontFamily: 'Text', fontSize: size, lineHeight: 1.36, letterSpacing: '-0.005em', color: C.muted, ...whole(text), ...style }, text);
export const small = (text: string, size = 24, style: Style = {}) => box({ fontFamily: 'Sans', fontSize: size, lineHeight: 1.25, color: C.hint, ...style }, text);

/** The eye from the logo, shut as it is by night. */
export const eye = (size: number, stroke = STROKE, style: Style = {}, ink = C.ink) =>
	el('svg', { width: size, height: size, viewBox: '0 0 24 24', fill: 'none', stroke: ink, 'stroke-width': stroke, 'stroke-linecap': 'round', style: { flexShrink: 0, ...style } }, [el('path', { d: SHUT + LASHES.join('') }, [])]);

export function stars(value: number, size: number, style: Style = {}): Node {
	const d = 'M12 2l3.1 6.3 6.9 1-5 4.9 1.2 6.8L12 17.8 5.8 21 7 14.2l-5-4.9 6.9-1z';
	const svg = [1, 2, 3, 4, 5]
		.map((n) => {
			const part = Math.max(0, Math.min(1, value - n + 1)) * 24;
			return `<g transform="translate(${(n - 1) * 27} 0)" stroke-linejoin="round" stroke-width="1.6"><path d="${d}" fill="#fff" stroke="#fff" opacity=".2"/><clipPath id="c${n}"><rect width="${part}" height="24"/></clipPath><path d="${d}" fill="#fff" stroke="#fff" clip-path="url(#c${n})"/></g>`;
		})
		.join('');
	return drawing(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 132 24">${svg}</svg>`, Math.round((size * 132) / 24), size, style);
}

type Fact = [value: string | number, label: string];
/** Numbers and what they count, side by side. Those that count nothing are left out. */
export function facts(...all: (Fact | null | undefined | 0)[]): Node | null {
	const kept = all.filter((fact): fact is Fact => Boolean(fact));
	if (!kept.length) return null;
	const number = { fontFamily: 'Title', fontSize: 47, lineHeight: 1, letterSpacing: '-0.03em' };
	return box({ gap: 46 }, ...kept.map(([value, label]) => box({ flexDirection: 'column', gap: 5 }, box(number, value.toLocaleString('en-GB')), small(label, 23))));
}

/** Whose it is, and a note on it. */
export const byline = (face: Node, name: string, note: string) => box({ alignItems: 'center', gap: 20 }, face, box({ flexDirection: 'column', gap: 3 }, small(`@${name}`, 29, { color: C.ink }), small(note)));

/** What readers made of a book: the mean, and how many gave ½, 1, … 5 stars. */
export function verdict(mean: number, { ratings, distribution }: Pick<BookStats, 'ratings' | 'distribution'>): Node {
	const most = Math.max(...distribution);
	// They hang from a rail like bookmarks, as they do on the page.
	return box(
		{ alignItems: 'center', gap: 24 },
		box({ fontFamily: 'Title', fontSize: 80, lineHeight: 1, letterSpacing: '-0.045em' }, mean.toFixed(1)),
		box({ flexDirection: 'column', gap: 10 }, stars(mean, 27), small(`from ${count(ratings, 'reader')}`)),
		// With fewer there is nothing to compare.
		ratings > 4 &&
			drawing(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 175 76"><rect width="175" height="4" rx="2" fill="#fff" fill-opacity=".45"/>${distribution.map((n, i) => (n ? `<path d="M${i * 18} 4h13v${Math.max(12, (72 * n) / most)}l-6.5-5-6.5 5z" fill="#fff" fill-opacity="${n === most ? 1 : 0.5}"/>` : '')).join('')}</svg>`, 175, 76, { marginLeft: 24 })
	);
}

/* What lies beside them. */

/** The shape a card was asked for in. */
export const sizeOf = (url: URL): Size => (url.searchParams.get('shape') === 'square' ? SQUARE : WIDE);

/** How far the sheet is from the edge of the card. */
const [EDGE, SQUARE_EDGE] = [28, 48];
/** What is above it on a square card: our name, and the room around that. */
const [SQUARE_TOP, MASTHEAD, SQUARE_GAP] = [44, 46, 34];

/** The sheet of paper on a card, and how much width that leaves for words. A photograph gets a wider one. */
export function roomOf(size: Size, photograph = false) {
	if (size === SQUARE) return { width: size.width - SQUARE_EDGE * 2, height: 510, words: size.width - SQUARE_EDGE * 2 - 24 };
	const width = photograph ? 552 : 456;
	return { width, height: size.height - EDGE * 2, words: size.width - EDGE - width - 112 };
}
export type Room = ReturnType<typeof roomOf>;
const broad = (room: Room) => room.width > room.height * 1.5;

/**
 * The paper everything lies on, in a reader's own colours or in the ones given. It is only a mark: the
 * paper is laid under the rest when that is drawn, which is quicker than putting a picture in a drawing.
 */
export const sheet = (_room: Room, seed: string, mood?: Mood): Node => ({ type: 'paper', props: { seed, mood } });

/** A picture instead of paper, cropped around what its author chose. Null when it cannot be drawn here. */
export async function photograph(room: Room, { url, x, y }: Pick<EssayCover, 'url' | 'x' | 'y'>): Promise<Node | null> {
	const found = await picture(url);
	return found && image(found.src, room.width, room.height, { position: 'absolute', left: 0, top: 0, objectFit: 'cover', objectPosition: `${x}% ${y}%` });
}

export const seedOf = (of: AuthorRef) => of.avatarSeed || of.userId;

/** Somebody's light, and their paper: in the colours of their picture, or in the ones they were given. */
export async function huesOf(of: AuthorRef): Promise<{ mood: Mood; paper?: Mood }> {
	const dye = await dyeBehind(of.avatarUrl);
	if (!dye) return { mood: fromSeed(seedOf(of)) };
	const [field, shade, ...rest] = dye;
	return { mood: fromDye(dye), paper: [shade, field, ...rest] };
}

export async function avatar(of: AuthorRef, size: number, style: Style = {}): Promise<Node> {
	const found = await picture(of.avatarUrl);
	const frame = { borderRadius: size / 2, ...style };
	if (found) return image(found.src, size, size, { ...frame, objectFit: 'cover' });
	const drawn = `data:image/jpeg;base64,${Buffer.from(encode(sheetOf(seedOf(of), size * 2, size * 2), 94)).toString('base64')}`;
	return image(drawn, size, size, frame, of.avatarUrl ? { [DEGRADED]: '1' } : {});
}

export interface Volume {
	title: string;
	author: string | null;
	src: string | null;
	ratio: number;
	mood: Mood;
	/** What its back is made of. */
	skin: Skin;
	/** It has a cover, and the cover did not come. */
	missing: boolean;
}

/** A book, and the light its cover gives off. */
export async function volume(title: string, author: string | null | undefined, url: string | null | undefined): Promise<Volume> {
	const found = await picture(url);
	const about = { title, author: author ?? null };
	if (!found) return { ...about, src: null, ratio: 2 / 3, mood: fromTitle(title), skin: skinOf(title), missing: Boolean(url) };
	const { data } = raster(`<svg xmlns="http://www.w3.org/2000/svg" xmlns:xlink="http://www.w3.org/1999/xlink" width="24" height="36"><rect width="24" height="36" fill="#fff"/><image width="24" height="36" preserveAspectRatio="none" xlink:href="${found.src}"/></svg>`);
	return { ...about, src: found.src, ratio: Math.min(0.82, Math.max(0.6, found.ratio)), mood: fromPixels(data) ?? fromTitle(title), skin: skinFrom(data), missing: false };
}

/** How much smaller a title is set where the stamp takes some of its room. */
const NARROWER: Record<string, number> = { frame: 0.86, plate: 0.8, quarter: 0.86, bands: 0.92 };

/** So much of a colour in the cream of a label. */
const mixed = (hex: string, share: number) => `rgb(${[255, 253, 246].map((cream, i) => Math.round(cream + (parseInt(hex.slice(1 + i * 2, 3 + i * 2), 16) - cream) * share)).join(',')})`;

/** The cloth binding Cover.svelte gives a book without a picture. */
function bound({ title, author }: Volume, w: number, h: number): Node {
	const { paper, ink, pale, deep, stamp } = cloth(title);
	const u = w / 100;
	const over = { position: 'absolute', left: 0, top: 0, width: w, height: h };
	const framed = stamp === 'frame' || stamp === 'plate';
	const size = 100 * u * fit(title) * (NARROWER[stamp] ?? 1) * (title.length > 40 ? 0.8 : 1);
	const words = box({ fontFamily: 'Title', fontSize: size, lineHeight: 1.08, letterSpacing: '-0.02em', flexShrink: 1, ...(framed ? { justifyContent: 'center', textAlign: 'center' } : {}) }, clip(title, 60));
	const signed = author ? box({ fontFamily: 'Sans', fontSize: 6 * u, lineHeight: 1.3, opacity: 0.86, ...(stamp === 'waves' ? { marginTop: 3 * u } : stamp === 'bands' ? { marginLeft: 17 * u } : {}) }, clip(author, 26)) : null;
	const label =
		stamp === 'plate'
			? box({ width: '100%', justifyContent: 'center', padding: `${7 * u}px ${4 * u}px ${6 * u}px`, borderRadius: u, color: deep, background: mixed(pale, 0.3) }, words)
			: stamp === 'bands'
			? box({ width: w, height: 59 * u, alignItems: 'center', padding: `0 ${7 * u}px 0 ${17 * u}px`, color: deep, background: mixed(pale, 0.34) }, words)
			: words;
	const padding = framed ? [21, 11, 15, 22] : stamp === 'quarter' ? [11, 6, 8, 36] : stamp === 'bands' ? [45, 0, 8, 0] : [11, 8, 8, 17];
	return box(
		{ position: 'relative', width: w, height: h, background: paper, color: ink },
		stamp === 'quarter' && box({ ...over, width: 30 * u, background: deep, opacity: 0.4 }),
		drawing(STAMPS[stamp].replace(/(fill|stroke)='#fff'/g, `$1='${ink}'`), w, h, { ...over, opacity: 0.8 }),
		box({ ...over, background: 'linear-gradient(170deg, rgba(255,255,255,0.09), rgba(255,255,255,0) 45%, rgba(0,0,0,0.07))' }),
		box({ ...over, padding: padding.map((side) => `${side * u}px`).join(' '), flexDirection: 'column', justifyContent: stamp === 'waves' ? 'flex-start' : 'space-between', alignItems: framed ? 'center' : 'flex-start' }, label, signed)
	);
}

export const SHADOW = '0 2px 6px rgba(0,0,0,0.28), 0 22px 44px rgba(0,0,0,0.42)';

/** A book as tome.css draws it, with the same small things about it. Drawn in hundredths of its width. */
export function front(book: Volume, height: number, width = Math.round(height * book.ratio)): Node {
	const made = bind(book.title);
	const u = width / 100;
	const [one, two, three] = made.colours;
	const tall = height / u;
	const w = 100 - made.thick;
	const bw = Math.round(w * u);
	const lip = made.hard ? 0.9 : 0;
	const round = made.round ? 5 : 1.5;
	const stuff = { ink: '#17171a', paper: '#efece5', colour: 'url(#deep)' };
	const inks =
		`<defs><linearGradient id="dye" x2="0" y2="1"><stop stop-color="${one}"/><stop offset=".52" stop-color="${two}"/><stop offset="1" stop-color="${three}"/></linearGradient>` +
		`<linearGradient id="deep"><stop stop-color="${one}"/></linearGradient>` +
		`<linearGradient id="in" x1="${w}" x2="99.2" gradientUnits="userSpaceOnUse"><stop stop-color="#18120a" stop-opacity=".5"/><stop offset=".28" stop-color="#18120a" stop-opacity=".14"/><stop offset=".6" stop-color="#18120a" stop-opacity="0"/><stop offset="1" stop-color="#18120a" stop-opacity=".12"/></linearGradient>` +
		`<linearGradient id="hang" x2="0" y2="1"><stop stop-opacity=".32"/><stop offset=".36" stop-opacity="0"/></linearGradient>` +
		`<radialGradient id="pearl" cx="1" cy="0" r=".7"><stop stop-color="${two}" stop-opacity=".26"/><stop offset="1" stop-color="${two}" stop-opacity="0"/></radialGradient></defs>`;
	const svg = (wide: number, high: number, body: string) => drawing(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${wide} ${high}" width="${wide * u}" height="${high * u}">${inks}${body}</svg>`, wide * u, high * u, { position: 'absolute', left: 0, top: 0 });

	const leaves = `x="${w - 8}" y="${lip}" width="${107.2 - w}" height="${tall - 2 * lip}" rx="${round * 0.8}"`;
	let behind = `<rect width="100" height="${tall}" rx="${round}" fill="${made.hard ? '#8b867c' : '#d8d3c9'}"/><rect ${leaves} fill="${made.dyed ? 'url(#dye)' : '#f2eee5'}"/><rect ${leaves} fill="url(#in)"/>`;
	if (made.ribbon) {
		const { at, hang, lean } = made.ribbon;
		const strip = `<path d="M${at} ${tall - 3}h3v${hang}l-3-2.2Z"`;
		behind += `<g transform="rotate(${lean} ${at + 1.5} ${tall - 3})">${strip} fill="${two}"/>${strip} fill="url(#hang)"/></g>`;
	}
	if (made.flags) behind += [two, three].map((colour, i) => `<rect x="${w - 2}" y="${(made.flags! * tall) / 100 + i * 10}" width="${made.thick + 4.4 - i * 0.8}" height="4" rx=".8" fill="${colour}"/>`).join('');

	let above = '';
	if (made.spine) above += `<path d="M0 0H7V${tall}H0Z" fill="${stuff[made.spine]}"/>`;
	if (made.corners) above += `<path d="M${w - 9} 0H${w}V9ZM${w - 9} ${tall}H${w}V${tall - 9}Z" fill="${stuff[made.corners]}"/>`;
	if (made.finish === 'pearl') above += `<rect width="${w}" height="${tall}" fill="url(#pearl)"/>`;
	const pressed = made.press && book.src ? PRESSED[made.press.shape].replace("viewBox='0 0 200 300'", `viewBox='0 0 200 300' width='${bw}' height='${height}'`).replaceAll('#fff', '#808080') : null;

	const borderRadius = `${Math.round(0.6 * u)}px ${Math.round(round * u)}px ${Math.round(round * u)}px ${Math.round(0.6 * u)}px`;
	const over = { position: 'absolute', left: 0, top: 0, height };
	const spine = made.spine ? Math.round(7 * u) : 0;
	return box(
		{ position: 'relative', width, height },
		box({ ...over, width, borderRadius, boxShadow: SHADOW }),
		svg(104, tall + 14, behind),
		box(
			{ ...over, width: bw, borderRadius, overflow: 'hidden', background: '#fff' },
			book.src ? image(book.src, bw - spine, height, { objectFit: 'cover', marginLeft: spine }) : bound(book, bw, height),
			svg(w, tall, above),
			pressed && drawing(pressed, bw, height, { position: 'absolute', left: 0, top: 0, opacity: made.press?.shape === 'dots' ? 0.28 : 0.42, ...(made.press?.up && made.press.shape !== 'eye' ? { transform: 'scaleY(-1)' } : {}) }),
			box({ ...over, width: Math.round(bw * 0.13), background: 'linear-gradient(90deg, rgba(0,0,0,0.12), rgba(0,0,0,0) 12%, rgba(255,255,255,0.1) 28%, rgba(255,255,255,0) 38%, rgba(0,0,0,0.17) 49%, rgba(0,0,0,0.05) 57%, rgba(255,255,255,0.12) 66%, rgba(255,255,255,0))' })
		)
	);
}

/** The back of a book, standing or lying, as Spine.svelte draws it. */
export function spine(book: Volume, width: number, height: number, lying = false): Node {
	const { src, title, author, skin } = book;
	const [w, h] = lying ? [height, width] : [width, height];
	const { paper, art, shapes, lines } = drawBack({ title, author, skin, pictured: Boolean(src), w, h, least: 8, flat: lying });
	const over = (style: Style): Style => ({ position: 'absolute', left: 0, top: 0, width: w, height: h, ...style });
	const drawn = shapes.map(({ x, y, w, h, fill, round = 0, line, opacity = 1, turned }) =>
		`<rect x="${x.toFixed(2)}" y="${y.toFixed(2)}" width="${Math.max(0, w).toFixed(2)}" height="${Math.max(0, h).toFixed(2)}" rx="${round.toFixed(2)}" opacity="${opacity}" ${line ? `fill="none" stroke="${fill}" stroke-width="${line.toFixed(2)}"` : `fill="${fill}"`}${turned ? ` transform="rotate(45 ${x + w / 2} ${y + h / 2})"` : ''}/>`).join('');
	// It is drawn standing, and turned with everything on it when it lies.
	const standing = box(
		{ position: 'relative', width: w, height: h, borderRadius: Math.min(5, w * 0.12), overflow: 'hidden', background: paper },
		src && art?.whole && image(src, Math.round(w / DRAWN), h, { position: 'absolute', left: 0, top: 0 }),
		src && art?.whole && box(over({ background: paper, opacity: art.veil })),
		src && art && !art.whole && box(over({ top: art.y, height: art.h, overflow: 'hidden' }), image(src, w, art.h, { objectFit: 'cover' })),
		drawing(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${w} ${h}" width="${w}" height="${h}"><defs>${made('c', 'cloth')}</defs>${drawn}<rect width="${w}" height="${h}" fill="url(#c)"/></svg>`, w, h, over({})),
		...lines.map(({ text, x, y, size, long, face, track, fill, across, capitals }) => {
			// A line stands in the middle of its box by its own measure, and here by the height of its letters.
			const { up, down } = letters[face];
			const off = (footing(face, capitals) - (up - (up + down) / 2) / 1000) * size;
			const wide = long + size;
			return box(
				{ position: 'absolute', left: x - wide / 2, top: y - size / 2, width: wide, height: size, alignItems: 'center', justifyContent: 'center', ...(across ? {} : { transform: 'rotate(90deg)' }), color: fill, fontFamily: SET[face], fontSize: size, lineHeight: 1, letterSpacing: `${track}em`, whiteSpace: 'pre' },
				box({ position: 'relative', top: off }, text)
			);
		}),
		box(over({ background: 'linear-gradient(90deg, rgba(0,0,0,0.26), rgba(255,255,255,0.13) 22%, rgba(255,255,255,0) 46%, rgba(0,0,0,0.2))' }))
	);
	return lying ? box({ position: 'relative', width, height }, box({ position: 'absolute', left: (width - w) / 2, top: (height - h) / 2, transform: 'rotate(-90deg)' }, standing)) : standing;
}
/** What the faces of the backs are called here. */
const SET: Record<Face, string> = { serif: 'Title', sans: 'Sans', narrow: 'Narrow', didone: 'Didone', round: 'Round', slab: 'Slab', old: 'Old', fat: 'Fat' };

/** Books set out by shelf.ts, on the board they stand on. */
export const row = (places: Place<{ volume: Volume }>[], width: number, height: number, board = 'rgba(255,255,255,0.3)', thick = 12): Node =>
	box(
		{ position: 'relative', width, height: height + thick },
		...places.map(({ book: { volume }, x, w, h, faced, lean }) => box({ position: 'absolute', left: Math.round(x), top: Math.round(height - h), ...(lean ? { transform: `rotate(${lean.toFixed(1)}deg)`, transformOrigin: '0 100%' } : {}) }, faced ? front(volume, Math.round(h), Math.round(w)) : spine(volume, Math.max(3, Math.round(w)), Math.round(h)))),
		box({ position: 'absolute', left: -12, top: height, width: width + 24, height: thick, borderRadius: thick / 3, background: board })
	);

/** In the middle of the sheet. */
const centred = (room: Room, ...things: Child[]) => box({ position: 'absolute', left: 0, top: 0, width: room.width, height: room.height, alignItems: 'center', justifyContent: 'center' }, ...things);

/** Up to four books, squared up: the more there are, the smaller each. */
export function shelf(room: Room, books: Volume[]): Node | null {
	const [first, second, third, fourth] = books;
	const two = (height: number) => (book: Volume) => front(book, height, Math.round((height * 2) / 3));
	if (!first) return null;
	if (!second) return centred(room, front(first, broad(room) ? 420 : 436));
	if (broad(room)) return centred(room, box({ gap: 32 }, ...books.slice(0, 4).map(two(fourth ? 306 : third ? 336 : 372))));
	if (!third) return centred(room, box({ gap: 22 }, two(276)(first), two(276)(second)));
	if (!fourth) return centred(room, box({ gap: 20 }, two(384)(first), box({ flexDirection: 'column', gap: 20 }, two(182)(second), two(182)(third))));
	const row = (...books: Volume[]) => box({ gap: 22 }, ...books.map(two(243)));
	return centred(room, box({ flexDirection: 'column', gap: 22 }, row(first, second), row(third, fourth)));
}

/** An essay's first words, as a page running off the bottom of the sheet. Null when it opens with none. */
export function page(room: Room, head: string, source: string): Node | null {
	const paragraphs: string[] = [];
	let left = 700;
	for (const token of createMarked().lexer(source.slice(0, 6000))) {
		if (token.type !== 'paragraph' || left < 60 || picturesOf(token.tokens ?? [])) continue;
		const words = clip(plainText(token.tokens), left);
		if (words) paragraphs.push(words);
		left -= words.length + 40;
	}
	if (!paragraphs.length) return null;
	const [width, top] = broad(room) ? [620, 62] : [356, 72];
	const height = room.height - top;
	// A few words alone on a page are set larger.
	const size = left > 560 ? 38 : broad(room) ? 29 : 26;
	const leaf = (inset: number, y: number) => ({ position: 'absolute', left: (room.width - width) / 2 + inset, top: y, width: width - inset * 2, height: room.height - y, borderRadius: '10px 10px 0 0', background: C.paper });
	return box(
		{ position: 'absolute', left: 0, top: 0, width: room.width, height: room.height },
		box({ ...leaf(32, top - 26), opacity: 0.34 }),
		box({ ...leaf(16, top - 13), opacity: 0.6 }),
		box(
			{ ...leaf(0, top), padding: '34px 38px 0', flexDirection: 'column', overflow: 'hidden', color: C.print, boxShadow: SHADOW },
			small(head, 18, { marginBottom: 20, color: C.faded }),
			...paragraphs.map((words, i) => box({ fontFamily: 'Text', fontSize: size, lineHeight: 1.44, marginTop: i ? 16 : 0, ...whole(words) }, words)),
			// It goes on, and is not cut through the middle of a line.
			box({ position: 'absolute', left: 0, top: height - 120, width, height: 120, background: 'linear-gradient(to top, rgb(248,244,236) 12%, rgba(248,244,236,0))' })
		)
	);
}

/** Slips of paper, each with a title and a name. */
export const slips = (room: Room, items: { title: string; note: string }[]): Node =>
	centred(
		room,
		box(
			{ flexDirection: 'column', gap: 16 },
			...items.slice(0, 3).map(({ title, note }) =>
				box(
					{ flexDirection: 'column', gap: 9, width: broad(room) ? 640 : 372, padding: '24px 28px 22px', borderRadius: 18, background: C.paper, color: C.print, boxShadow: SHADOW },
					heading(clip(title, 62), 30, { lineHeight: 1.12, letterSpacing: '-0.02em' }),
					small(note, 19, { color: C.faded })
				)
			)
		)
	);

/** A dark slip with one of our addresses on it, and what it answers. */
export const answer = (room: Room, asked: string, lines: [name: string, value: string][]): Node =>
	centred(
		room,
		box(
			{ flexDirection: 'column', width: broad(room) ? 600 : 380, padding: '26px 30px 24px', borderRadius: 22, background: 'rgba(0,0,0,0.84)', boxShadow: SHADOW, fontFamily: 'Sans', fontSize: 23 },
			box({ marginBottom: 16, fontSize: 25 }, asked),
			...lines.map(([name, value]) => box({ justifyContent: 'space-between', padding: '9px 0' }, box({ color: C.hint }, name), box({}, value)))
		)
	);

/** Our eye, large, where there is nothing else to show. */
export const watching = (room: Room): Node => centred(room, eye(broad(room) ? 380 : 330, 1.25, { opacity: 0.94 }));


/* The card. */

export interface Card {
	/** What it is, in a word. */
	kind: string;
	/** The colours of the light it stands in, and a word that decides which moment of it. */
	mood: Mood;
	moment: string;
	/** What lies beside the words, from the bottom up. */
	beside: Child[];
	/** The words: the title and what follows from it, and the line at the foot. */
	body: Child[];
	foot?: Child;
	photograph?: boolean;
	/** The address had `?v=`, and will be another one when this changes. */
	versioned?: boolean;
	/** A picture that belongs on it did not come. */
	missing?: boolean;
}

/** What can be made smaller, in the words of a card. Letters only as long as they can be read in a chat. */
const SIZES = new Set(['fontSize', 'marginTop', 'marginBottom', 'gap', 'width', 'height', 'borderRadius']);
function shrunk(node: Child, by: number): Child {
	if (!node || typeof node === 'string') return node;
	const { style, children, ...rest } = node.props as { style?: Style; children?: Child | Child[] };
	return {
		type: node.type,
		props: {
			...rest,
			style: Object.fromEntries(Object.entries(style ?? {}).map(([name, value]) => [name, !SIZES.has(name) || typeof value !== 'number' ? value : name === 'fontSize' ? Math.max(value * by, Math.min(value, 27)) : value * by])),
			children: Array.isArray(children) ? children.map((child) => shrunk(child, by)) : shrunk(children ?? null, by)
		}
	};
}

/** The words, as large as there is room for: how many lines they take is only known once they are set. */
async function fitted(body: Child[], width: number, room: number): Promise<Node> {
	for (let size = 1; ; size *= 0.94) {
		const words = box({ flexDirection: 'column', width }, ...body.map((part) => shrunk(part, size)));
		const height = Number(/height="([\d.]+)"/.exec(await outline(words, width))?.[1]);
		if (height <= room || size < 0.5) return words;
	}
}

/** The same page always gets the same moment of the light, and its neighbour another. */
export const momentOf = (seed: string) => [...seed].reduce((sum, ch) => (sum * 31 + ch.charCodeAt(0)) % 997, 7);

/** A picture on its way out. One that lacks something is not kept for long. */
export function sent(picture: ArrayLike<number>, complete: boolean, versioned = false): Response {
	return new Response(new Uint8Array(picture), {
		headers: {
			'content-type': 'image/jpeg',
			// The Android app sends the picture itself, and is not of this origin.
			'access-control-allow-origin': '*',
			// Pages link to `?v=<revision>`, so a versioned address never changes meaning.
			'cache-control': !complete
				? 'public, max-age=60, s-maxage=300'
				: versioned
				? 'public, max-age=86400, s-maxage=2592000'
				: 'public, max-age=3600, s-maxage=86400, stale-while-revalidate=604800'
		}
	});
}

export async function card(size: Size, { kind, mood, moment, beside, body, foot, photograph = false, versioned = false, missing = false }: Card): Promise<Response> {
	const { width, height, words } = roomOf(size, photograph);
	const square = size === SQUARE;
	const borderRadius = 34;
	const masthead = box({ alignItems: 'center', justifyContent: 'space-between', width: words, height: MASTHEAD }, box({ alignItems: 'center', gap: 14, fontFamily: 'Title', fontSize: 42, lineHeight: 1, letterSpacing: '-0.035em' }, eye(46), 'Tractatus'), small(kind, 25, { color: C.muted }));
	const mark = beside.find((child): child is Node => Boolean(child) && typeof child === 'object' && child !== null && child.type === 'paper');
	const panel = box({ position: 'relative', width, height, borderRadius, overflow: 'hidden', ...(mark ? {} : { background: '#0e0e10' }) }, ...beside.filter((child) => child !== mark), box({ position: 'absolute', left: 0, top: 0, width, height, borderRadius, border: '1px solid rgba(255,255,255,0.14)' }));
	const said = await fitted(body, words, square ? (foot ? 258 : 340) : foot ? 320 : 400);
	const node = square
		? box({ ...size, padding: `${SQUARE_TOP}px ${SQUARE_EDGE}px 56px`, flexDirection: 'column', alignItems: 'center', gap: SQUARE_GAP, color: C.ink }, masthead, panel, box({ flexDirection: 'column', flexGrow: 1, justifyContent: 'center', width: words }, said), foot ? box({ width: words }, foot) : null)
		: box({ ...size, padding: `${EDGE}px ${EDGE}px ${EDGE}px 60px`, justifyContent: 'space-between', color: C.ink }, box({ flexDirection: 'column', justifyContent: 'space-between', height, padding: '24px 0 26px' }, masthead, said, foot ?? box({ height: 46 })), panel);
	const over = await flat(node, size);
	const { seed, mood: dye } = (mark?.props ?? {}) as { seed: string; mood?: Mood };
	const paper: Paper | undefined = mark && {
		// Shrunk to a phone's width, three dots of the picture are one of the screen.
		pixels: sheetOf(seed, width, height, { mood: dye, dense: 3 }),
		left: square ? SQUARE_EDGE : size.width - EDGE - width,
		top: square ? SQUARE_TOP + MASTHEAD + SQUARE_GAP : EDGE,
		radius: borderRadius
	};
	const picture = encode(compose({ mood, moment: momentOf(moment), source: square ? 0.5 : 0.68, fall: square ? 0.6 : 0.78 }, over, paper), 88);
	const complete = !missing && !JSON.stringify(node).includes(DEGRADED);
	return sent(picture, complete, versioned);
}

/** Without a height, it is as high as what is in it. */
export const outline = async (node: Node, width: number, height?: number): Promise<string> =>
	satori(node as unknown as Parameters<typeof satori>[0], { width, ...(height && { height }), fonts: await loadFonts() } as Parameters<typeof satori>[1]);
export const flat = async (node: Node, { width, height }: Size): Promise<Pixels> => raster(await outline(node, width, height));

export async function found<T>(read: Promise<T>): Promise<NonNullable<T>> {
	const value = await read.catch((e: unknown) => {
		if (e instanceof ApiError) error(503, 'Try again shortly.');
		throw e;
	});
	if (value === null || value === undefined) error(404, 'Nothing here.');
	return value;
}
