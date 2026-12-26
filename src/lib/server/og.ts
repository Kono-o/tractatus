/**
 * Link preview cards, 1200×630. Every one stands in the light of the page it leads to, with the thing
 * itself in it (the book, the essay's first page, the shelf), our name above and theirs below. With
 * `?shape=square` the same card has the thing above the words, for sending as a picture.
 */
import { error } from '@sveltejs/kit';
import { read } from '$app/server';
import satori, { type Font } from 'satori';
import title from './fonts/title-latin.woff?url';
import titleExt from './fonts/title-latin-ext.woff?url';
import text from './fonts/text-latin.woff?url';
import textExt from './fonts/text-latin-ext.woff?url';
import sans from './fonts/sans-latin.woff?url';
import sansExt from './fonts/sans-latin-ext.woff?url';
import type { AuthorRef, EssayCover } from '$lib/api/schema';
import { ApiError } from '$lib/api/errors';
import { cloth, fit } from '$lib/cloth';
import { LASHES, SHUT, STROKE } from '$lib/eye';
import { fromPixels, fromTitle, type Mood } from '$lib/light';
import { createMarked, picturesOf, plainText } from '$lib/markdown/grammar';
import { marble } from '$lib/marble';
import { matrix } from '$lib/matrix';
import { publicBase } from './r2';
import { SQUARE, WIDE, compose, raster, rasterPng, type Pixels, type Scene, type Size, type Solid } from './scene';

export const colors = { ink: '#ffffff', muted: '#d2cfca', hint: '#b3b0b5', paper: '#f7f2e8', print: '#1d1a17', faded: '#7b746a' };
const C = colors;

type Style = Record<string, string | number>;
export type Node = { type: string; props: Record<string, unknown> };
type Child = Node | string | null | false;

function el(type: string, props: Record<string, unknown>, children: Child[]): Node {
	const kept = children.filter((c): c is Node | string => Boolean(c));
	return { type, props: { ...props, children: kept.length === 1 ? kept[0] : kept } };
}
/** satori requires every element with several children to be flex, so they all are. */
export const box = (style: Style, ...children: Child[]) => el('div', { style: { display: 'flex', boxSizing: 'border-box', ...style } }, children);

let fonts: Promise<Font[]> | undefined;
const loadFonts = () =>
	(fonts ??= Promise.all(
		[
			{ name: 'Title', url: title },
			{ name: 'Title', url: titleExt },
			{ name: 'Text', url: text },
			{ name: 'Text', url: textExt },
			{ name: 'Sans', url: sans },
			{ name: 'Sans', url: sansExt }
		].map(async ({ name, url }) => ({ name, data: await read(url).arrayBuffer(), weight: 400 as const, style: 'normal' as const }))
	));

/** Marks a card drawn without a picture it should have had, so it is not kept for long. */
const DEGRADED = 'data-degraded';

/**
 * Pictures come only from hosts we chose. An avatar address is text a user can set, and this server
 * must not fetch whatever it says.
 */
async function picture(url: string | null | undefined): Promise<{ src: string; ratio: number } | null> {
	const base = publicBase();
	if (!url || !((base && url.startsWith(`${base}/`)) || url.startsWith('https://covers.openlibrary.org/'))) return null;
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

/** Width over height, from the file's own header. */
function shape(data: Buffer): number {
	if (data[0] === 0x89) return data.readUInt32BE(16) / data.readUInt32BE(20);
	for (let at = 2; at + 9 < data.length; at += 2 + data.readUInt16BE(at + 2)) {
		if (data[at] !== 0xff) break;
		const kind = data[at + 1];
		if (kind >= 0xc0 && kind <= 0xcf && kind !== 0xc4 && kind !== 0xc8 && kind !== 0xcc) return data.readUInt16BE(at + 7) / data.readUInt16BE(at + 5);
	}
	return 2 / 3;
}

const drawing = (svg: string, width: number, height: number, style: Style = {}, extra = {}): Node =>
	el('img', { src: `data:image/svg+xml;base64,${Buffer.from(svg).toString('base64')}`, width, height, style: { width, height, flexShrink: 0, ...style }, ...extra }, []);

/** The shape a card was asked for in. */
export const sizeOf = (url: URL): Size => (url.searchParams.get('shape') === 'square' ? SQUARE : WIDE);

/** A picture over the whole card, going dark where the words are. Null when it cannot be drawn here. */
export async function backdrop({ url, x, y }: EssayCover, { width, height }: Size): Promise<Node[] | null> {
	const found = await picture(url);
	const whole = { position: 'absolute', left: 0, top: 0, width, height };
	return (
		found && [
			el('img', { src: found.src, width, height, style: { ...whole, objectFit: 'cover', objectPosition: `${x}% ${y}%` } }, []),
			box({ ...whole, background: 'linear-gradient(to top, rgba(0,0,0,0.94) 0%, rgba(0,0,0,0.78) 34%, rgba(0,0,0,0.24) 68%, rgba(0,0,0,0.42) 100%)' })
		]
	);
}

/** What Marble.svelte draws, for where there is no stylesheet. A tall sheet is a wide one on its side. */
function paper(seed: string, width: number, height: number, across: number): string {
	const tall = height > width;
	const ratio = Math.max(width, height) / Math.min(width, height);
	const { ground, draw } = marble(seed, { ratio });
	const cells = matrix(seed, { ratio, across });
	const [w, h] = [100 * ratio, 100];
	const cell = 'style="mix-blend-mode:overlay"';
	return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${tall ? `${h} ${w}` : `${w} ${h}`}" width="${width}" height="${height}">
<filter id="soft" x="-20%" y="-20%" width="140%" height="140%" color-interpolation-filters="sRGB"><feGaussianBlur stdDeviation="4.2"/></filter>
<filter id="grain" x="0" y="0" width="100%" height="100%" color-interpolation-filters="sRGB"><feTurbulence type="fractalNoise" baseFrequency="${0.85 * (Math.min(width, height) / 100)}" numOctaves="2"/><feColorMatrix values="1.6 0 0 0 -.3 1.6 0 0 0 -.3 1.6 0 0 0 -.3 0 0 0 0 1"/></filter>
<g${tall ? ' transform="translate(100 0) rotate(90)"' : ''}><rect width="${w}" height="${h}" fill="${ground}"/>
<g filter="url(#soft)" transform="translate(${-0.06 * w} -6) scale(1.12)"><rect x="${-w}" y="-100" width="${3 * w}" height="300" fill="${ground}"/>${draw('i')}</g>
<g ${cell}>${cells.draw('m')}</g>
<rect width="${w}" height="${h}" filter="url(#grain)" opacity=".16" ${cell}/></g></svg>`;
}

export const seedOf = (of: AuthorRef) => of.avatarSeed || of.userId;

export async function avatar(of: AuthorRef, size: number, style: Style = {}): Promise<Node> {
	const found = await picture(of.avatarUrl);
	const frame = { width: size, height: size, borderRadius: size / 2, flexShrink: 0, ...style };
	if (found) return el('img', { src: found.src, width: size, height: size, style: { ...frame, objectFit: 'cover' } }, []);
	// Blur and grain are slow to work out, and at half the size nobody can tell.
	const drawn = size > 200 ? size / 2 : size * 2;
	const src = `data:image/png;base64,${rasterPng(paper(seedOf(of), drawn, drawn, size < 80 ? 9 : 18)).toString('base64')}`;
	return el('img', { src, width: size, height: size, style: frame, ...(of.avatarUrl ? { [DEGRADED]: '1' } : {}) }, []);
}

const flat = async (node: Node, width: number, height: number): Promise<Pixels> =>
	raster(await satori(node as unknown as Parameters<typeof satori>[0], { width, height, fonts: await loadFonts() }));

export interface Volume {
	face: Pixels;
	mood: Mood;
	/** It has a cover, and the cover did not come. */
	missing: boolean;
}

/** A book's front, from its cover or else bound in cloth, and the light it gives off. */
export async function volume(title: string, url: string | null | undefined): Promise<Volume> {
	const found = await picture(url);
	if (found) {
		const [width, height] = [Math.round(600 * Math.min(0.82, Math.max(0.56, found.ratio))), 600];
		const face = raster(`<svg xmlns="http://www.w3.org/2000/svg" xmlns:xlink="http://www.w3.org/1999/xlink" width="${width}" height="${height}"><rect width="${width}" height="${height}" fill="#fff"/><image width="${width}" height="${height}" preserveAspectRatio="xMidYMid slice" xlink:href="${found.src}"/></svg>`);
		return { face, mood: fromPixels(thumbnail(face)) ?? fromTitle(title), missing: false };
	}
	const { paper, ink } = cloth(title);
	const face = await flat(
		box(
			{ width: 400, height: 600, padding: '52px 36px 44px 60px', background: paper, color: ink, fontFamily: 'Title', fontSize: Math.round(400 * Math.min(fit(title), title.length > 40 ? 0.105 : 1)), lineHeight: 1.08, letterSpacing: '-0.02em', overflow: 'hidden' },
			clip(title, 70)
		),
		400,
		600
	);
	return { face, mood: fromTitle(title), missing: Boolean(url) };
}

function thumbnail({ width, height, data }: Pixels): Uint8Array {
	const small = new Uint8Array(24 * 36 * 4);
	for (let j = 0; j < 36; j++) for (let i = 0; i < 24; i++) small.set(data.subarray((Math.floor(((j + 0.5) / 36) * height) * width + Math.floor(((i + 0.5) / 24) * width)) * 4).subarray(0, 4), (j * 24 + i) * 4);
	return small;
}

/** One book, turned to show its spine. */
export const standing = ({ face }: Volume, height: number, x: number, y: number, more: Partial<Solid> = {}): Solid => ({ face, height, x, y, depth: Math.round(height * 0.115), turn: 27, tip: 13, lean: 1.5, ...more });

/** Up to three books side by side in the right half: as many as can be told apart in a chat window. */
export function row(books: Volume[]): Solid[] {
	const shown = books.slice(0, 3);
	const height = [0, 480, 400, 335][shown.length];
	const step = height * 0.6;
	return shown.map((book, i) => standing(book, height, 882 + (i - (shown.length - 1) / 2) * step, 330, { turn: 28, tip: 10, lean: 0 }));
}

const PAGE = [620, 880] as const;

/** An essay's first page, as it would be printed. Null when it opens with no words to print. */
export async function leaf(title: string, by: string, source: string): Promise<Pixels | null> {
	const paragraphs: string[] = [];
	let room = 900;
	for (const token of createMarked().lexer(source.slice(0, 6000))) {
		if (token.type !== 'paragraph' || room < 60 || picturesOf(token.tokens ?? [])) continue;
		const words = clip(plainText(token.tokens), room);
		if (words) paragraphs.push(words);
		room -= words.length + 40;
	}
	if (!paragraphs.length) return null;
	const [width, height] = PAGE;
	// A few words alone on a page are set larger.
	const size = room > 740 ? 40 : 27;
	return flat(
		box(
			{ flexDirection: 'column', width, height, padding: '64px 62px 0', background: C.paper, color: C.print, overflow: 'hidden' },
			heading(clip(title, 90), titleSize(title, title.length > 45 ? 60 : 54, 496), { flexShrink: 0 }),
			box({ marginTop: 16, marginBottom: 34, flexShrink: 0, fontFamily: 'Sans', fontSize: 23, color: C.faded }, by),
			...paragraphs.map((words, i) => box({ fontFamily: 'Text', fontSize: size, lineHeight: 1.5, marginTop: i ? 20 : 0, flexShrink: 0, ...whole(words) }, words))
		),
		width,
		height
	);
}

/** The paper an author's pages are bound in. */
export const endpaper = (seed: string): Pixels => raster(paper(seed, PAGE[0] / 2, PAGE[1] / 2, 20));

/** Pages lying on their endpaper, running off the bottom of the card. The last is on top. */
export const sheaf = (seed: string, pages: (Pixels | null)[]): Solid[] =>
	[endpaper(seed), ...pages.filter((page) => page !== null)].map((face, i, all) => {
		const under = all.length - 1 - i;
		return { face, height: 700, x: 925 + under * 34, y: 440 + under * 4, turn: -16, tip: 10, lean: 3 + under * 5.5 };
	});

export function stars(value: number, size: number): Node {
	const d = 'M12 2l3.1 6.3 6.9 1-5 4.9 1.2 6.8L12 17.8 5.8 21 7 14.2l-5-4.9 6.9-1z';
	const svg = [1, 2, 3, 4, 5]
		.map((n) => {
			const part = Math.max(0, Math.min(1, value - n + 1)) * 24;
			return `<g transform="translate(${(n - 1) * 27} 0)" stroke-linejoin="round" stroke-width="1.6"><path d="${d}" fill="#2b2b30" stroke="#2b2b30"/><clipPath id="c${n}"><rect width="${part}" height="24"/></clipPath><path d="${d}" fill="${C.ink}" stroke="${C.ink}" clip-path="url(#c${n})"/></g>`;
		})
		.join('');
	return drawing(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 132 24">${svg}</svg>`, Math.round((size * 132) / 24), size);
}

export function clip(text: string, max: number): string {
	const flat = text.replace(/\s+/g, ' ').trim();
	if (flat.length <= max) return flat;
	return `${flat.slice(0, max).replace(/\s+\S*$/, '').replace(/[\s.,;:!?–-]+$/, '')}…`;
}

/** Long titles step down in size instead of being cut, and so does one with a word too long for its column. */
export const titleSize = (text: string, largest: number, width: number) =>
	Math.round(
		Math.max(
			34,
			Math.min(
				largest * (text.length > 110 ? 0.5 : text.length > 70 ? 0.6 : text.length > 40 ? 0.74 : text.length > 22 ? 0.88 : 1),
				(width * 2.1) / Math.max(...text.split(/[\s-]+/).map((word) => word.length))
			)
		)
	);

/** Only a word that could never fit may be broken: satori would also break at an apostrophe. */
const whole = (text: string): Style => (/\S{27}/.test(text) ? { wordBreak: 'break-word' } : {});

export const heading = (text: string, size: number, style: Style = {}) =>
	box({ fontFamily: 'Title', fontSize: size, lineHeight: 1.03, letterSpacing: '-0.032em', textWrap: 'balance', ...whole(text), ...style }, text);
export const passage = (text: string, size: number, style: Style = {}) =>
	box({ fontFamily: 'Text', fontSize: size, lineHeight: 1.36, letterSpacing: '-0.005em', color: C.muted, ...style }, text);

/** The eye from the logo, shut as it is by night. */
export const eye = (size: number, stroke = STROKE, style: Style = {}) =>
	el('svg', { width: size, height: size, viewBox: '0 0 24 24', fill: 'none', stroke: C.ink, 'stroke-width': stroke, 'stroke-linecap': 'round', style }, [el('path', { d: SHUT + LASHES.join('') }, [])]);

const wordmark = box({ alignItems: 'center', gap: 13, fontFamily: 'Title', fontSize: 38, letterSpacing: '-0.035em' }, eye(40), 'Tractatus');

/** Who, then what: the last line of a card. */
export const signature = (face: Child, name: Child, ...notes: Child[]) =>
	box({ alignItems: 'center', gap: 18, marginTop: 34, fontFamily: 'Sans', fontSize: 29, color: C.hint }, face, name ? box({ color: C.ink }, name) : null, ...notes.map((note) => (note ? box({}, note) : null)));

/**
 * The words: our name at the top, and everything else gathered at the bottom, `width` wide. On a
 * square card they have the whole width, and it goes dark behind them.
 */
export const words = (size: Size, width: number, body: Child[], behind: Child[] = []) =>
	box(
		{ position: 'relative', ...size, color: C.ink },
		...behind,
		size === SQUARE && !behind.length ? box({ position: 'absolute', left: 0, top: 480, width: size.width, height: size.height - 480, background: 'linear-gradient(to top, rgba(0,0,0,0.96) 0%, rgba(0,0,0,0.9) 46%, rgba(0,0,0,0) 100%)' }) : null,
		box({ position: 'absolute', left: 0, top: 0, flexDirection: 'column', justifyContent: 'space-between', ...size, padding: size === SQUARE ? '58px 68px 64px' : '50px 64px 56px' }, wordmark, box({ flexDirection: 'column', width: size === SQUARE ? 944 : width }, ...body))
	);

/** What stood beside the words, now above them: in the middle, and as large as there is room for. */
function above(solids: Solid[]): Solid[] {
	if (!solids.length) return solids;
	const wide = ({ height, width, face }: Solid) => width ?? (height * face.width) / face.height;
	const [left, right] = [Math.min(...solids.map((s) => s.x - wide(s) / 2)), Math.max(...solids.map((s) => s.x + wide(s) / 2))];
	const tall = Math.max(...solids.map((s) => s.height));
	// Pages run down behind the words. A book has to stand clear of them.
	const pages = tall > 600;
	const scale = Math.min(pages ? 1.1 : 500 / tall, 880 / (right - left));
	const y = pages ? 130 + (tall * scale) / 2 : 385;
	const middle = solids.reduce((sum, s) => sum + s.y, 0) / solids.length;
	return solids.map((s) => ({ ...s, x: 540 + (s.x - (left + right) / 2) * scale, y: y + (s.y - middle) * scale, height: s.height * scale, ...(s.width ? { width: s.width * scale } : {}), ...(s.depth ? { depth: s.depth * scale } : {}) }));
}

export async function card(size: Size, scene: Scene, node: Node, { versioned = false, missing = false } = {}): Promise<Response> {
	const image = compose({ ...scene, size, solids: size === SQUARE ? above(scene.solids ?? []) : scene.solids }, await flat(node, size.width, size.height));
	const complete = !missing && !JSON.stringify(node).includes(DEGRADED);
	return new Response(new Uint8Array(image), {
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

/** The same page always gets the same moment of the light, and its neighbour another. */
export const momentOf = (seed: string) => [...seed].reduce((sum, ch) => (sum * 31 + ch.charCodeAt(0)) % 997, 7);

export async function found<T>(read: Promise<T>): Promise<NonNullable<T>> {
	const value = await read.catch((e: unknown) => {
		if (e instanceof ApiError) error(503, 'Try again shortly.');
		throw e;
	});
	if (value === null || value === undefined) error(404, 'Nothing here.');
	return value;
}
