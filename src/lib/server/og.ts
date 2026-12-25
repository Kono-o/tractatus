/**
 * Link preview cards, 1200×630. Each kind of page has its own layout, and they share the site's type,
 * its marbled endpapers and one signature along the bottom.
 */
import { error } from '@sveltejs/kit';
import { read } from '$app/server';
import { Resvg } from '@resvg/resvg-js';
import satori, { type Font } from 'satori';
import title from './fonts/title-latin.woff?url';
import titleExt from './fonts/title-latin-ext.woff?url';
import text from './fonts/text-latin.woff?url';
import textExt from './fonts/text-latin-ext.woff?url';
import sans from './fonts/sans-latin.woff?url';
import sansExt from './fonts/sans-latin-ext.woff?url';
import type { AuthorRef } from '$lib/api/schema';
import { ApiError } from '$lib/api/errors';
import { cloth, fit } from '$lib/cloth';
import { marble } from '$lib/marble';
import { publicBase } from './r2';

const C = { bg: '#000000', ink: '#ffffff', muted: '#bcb9b4', hint: '#959299', surf: '#161619', apricot: '#f6cfb3', sky: '#b7d5ee' };
const [WIDTH, HEIGHT] = [1200, 630];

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

/**
 * Pictures come only from hosts we chose. An avatar address is text a user can set, and this server
 * must not fetch whatever it says.
 */
async function picture(url: string | null | undefined): Promise<string | null> {
	const base = publicBase();
	if (!url || !((base && url.startsWith(`${base}/`)) || url.startsWith('https://covers.openlibrary.org/'))) return null;
	try {
		const response = await fetch(url, { signal: AbortSignal.timeout(6000) });
		const type = response.headers.get('content-type') ?? '';
		if (!response.ok || !/^image\/(jpeg|png)/.test(type)) return null;
		const data = Buffer.from(await response.arrayBuffer());
		// Open Library's "no cover" is a 1×1 pixel.
		return data.length > 500 && data.length < 5_000_000 ? `data:${type.split(';')[0]};base64,${data.toString('base64')}` : null;
	} catch {
		return null;
	}
}

/** Marks a card drawn without a picture it should have had, so it is not kept for long. */
const DEGRADED = 'data-degraded';

const drawing = (svg: string, width: number, height: number, style: Style = {}, extra = {}): Node =>
	el('img', { src: `data:image/svg+xml;base64,${Buffer.from(svg).toString('base64')}`, width, height, style: { width, height, flexShrink: 0, ...style }, ...extra }, []);

/** An endpaper cut to size. A tall strip is a wide sheet turned on its side. */
export function sheet(seed: string, width: number, height: number, style: Style = {}): Node {
	const tall = height > width;
	const ratio = Math.max(width, height) / Math.min(width, height);
	const { ground, inks } = marble(seed, { ratio, detail: 90 });
	const [w, h] = tall ? [100, 100 * ratio] : [100 * ratio, 100];
	const paths = inks.map(({ d, fill }) => `<path d="${d}" fill="${fill}"/>`).join('');
	return drawing(
		`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${w} ${h}" width="${width}" height="${height}"><rect width="${w}" height="${h}" fill="${ground}"/>${tall ? `<g transform="translate(100 0) rotate(90)">${paths}</g>` : paths}</svg>`,
		width,
		height,
		style
	);
}

export const seedOf = (of: AuthorRef) => of.avatarSeed || of.userId;

export async function avatar(of: AuthorRef, size: number): Promise<Node> {
	const src = await picture(of.avatarUrl);
	const frame = { width: size, height: size, borderRadius: size / 2, flexShrink: 0 };
	if (src) return el('img', { src, width: size, height: size, style: { ...frame, objectFit: 'cover' } }, []);
	const { ground, inks } = marble(seedOf(of), { detail: 48 });
	return drawing(
		`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100" width="${size}" height="${size}"><rect width="100" height="100" fill="${ground}"/>${inks.map(({ d, fill }) => `<path d="${d}" fill="${fill}"/>`).join('')}</svg>`,
		size,
		size,
		frame,
		of.avatarUrl ? { [DEGRADED]: '1' } : {}
	);
}

const SHADOW = '0 26px 48px rgba(0,0,0,0.38), 0 4px 10px rgba(0,0,0,0.22)';

/** `reverse` prints the binding the other way round, for a cover lying on its own cloth. */
export async function cover(url: string | null, title: string, height: number, style: Style = {}, reverse = false): Promise<Node> {
	const width = Math.round((height * 2) / 3);
	const frame = { width, height, borderRadius: Math.round(height / 50), flexShrink: 0, boxShadow: SHADOW, ...style };
	const src = await picture(url);
	if (src) return el('img', { src, width, height, style: { ...frame, objectFit: 'cover' } }, []);
	const { paper, ink } = cloth(title);
	const plain = box(
		{
			...frame,
			padding: `${Math.round(width * 0.11)}px ${Math.round(width * 0.09)}px ${Math.round(width * 0.1)}px ${Math.round(width * 0.15)}px`,
			background: reverse ? ink : paper,
			color: reverse ? paper : ink,
			fontFamily: 'Title',
			fontSize: Math.round(width * Math.min(fit(title), title.length > 40 ? 0.105 : 1)),
			lineHeight: 1.08,
			letterSpacing: '-0.02em',
			overflow: 'hidden'
		},
		clip(title, 70)
	);
	if (url) plain.props[DEGRADED] = '1';
	return plain;
}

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

/** Long titles step down in size instead of being cut. */
export const titleSize = (text: string, largest = 92) =>
	Math.round(largest * (text.length > 110 ? 0.52 : text.length > 70 ? 0.62 : text.length > 40 ? 0.76 : text.length > 22 ? 0.88 : 1));

export const heading = (text: string, size: number, style: Style = {}) =>
	box({ fontFamily: 'Title', fontSize: size, lineHeight: 1.04, letterSpacing: '-0.032em', textWrap: 'balance', ...style }, text);
export const passage = (text: string, size: number, style: Style = {}) =>
	box({ fontFamily: 'Text', fontSize: size, lineHeight: 1.4, letterSpacing: '-0.005em', color: C.muted, ...style }, text);

const EYE = ['m15 18-.722-3.25', 'M2 8a10.645 10.645 0 0 0 20 0', 'm20 15-1.726-2.05', 'm4 15 1.726-2.05', 'm9 18 .722-3.25'];

export const wordmark = (size = 32, color: string = C.ink) =>
	box(
		{ alignItems: 'center', gap: Math.round(size * 0.32), flexShrink: 0, color, fontFamily: 'Title', fontSize: size, letterSpacing: '-0.035em' },
		el(
			'svg',
			{ width: size, height: size, viewBox: '0 0 24 24', fill: 'none', stroke: color, 'stroke-width': 1.9, 'stroke-linecap': 'round', 'stroke-linejoin': 'round' },
			EYE.map((d) => el('path', { d }, []))
		),
		'Tractatus'
	);

/** Who, then what, then us: along the bottom of every card. */
export const signature = (face: Child, name: Child, note: Child, { ink, hint }: { ink: string; hint: string } = C) =>
	box(
		{ alignItems: 'center', justifyContent: 'space-between', width: '100%', fontFamily: 'Sans', fontSize: 25, color: hint },
		box({ alignItems: 'center', gap: 16 }, face, name ? box({ color: ink }, name) : null, note ? box({}, note) : null),
		wordmark(32, ink)
	);

/** A panel of art down the left and the words beside it. */
export const spread = (panel: Node, body: Child[], foot: Node) =>
	box(
		{ width: WIDTH, height: HEIGHT, background: C.bg, color: C.ink },
		panel,
		box({ flexDirection: 'column', justifyContent: 'space-between', flex: 1, height: HEIGHT, padding: '58px 60px 48px' }, box({ flexDirection: 'column', width: '100%' }, ...body), foot)
	);

/** Books held like a hand of cards. */
export async function hand(books: { url: string | null; title: string }[], height: number, width: number): Promise<Node> {
	const shown = books.slice(0, 4);
	const step = shown.length > 1 ? Math.min(height * 0.42, (width - (height * 2) / 3 - 90) / (shown.length - 1)) : 0;
	const span = step * (shown.length - 1) + (height * 2) / 3;
	return box(
		{ position: 'relative', width, height: HEIGHT, flexShrink: 0 },
		...(await Promise.all(
			shown.map((book, i) => {
				const lean = i - (shown.length - 1) / 2;
				return cover(book.url, book.title, height, {
					position: 'absolute',
					left: Math.round((width - span) / 2 + i * step),
					top: Math.round((HEIGHT - height) / 2 + lean * lean * 9),
					transform: `rotate(${lean * 5}deg)`
				});
			})
		))
	);
}

/** The inside of a board: a whole endpaper with a bookplate pasted on it. */
export const bookplate = (seed: string, title: string, line: string) =>
	box(
		{ position: 'relative', width: WIDTH, height: HEIGHT },
		sheet(seed, WIDTH, HEIGHT, { position: 'absolute', left: 0, top: 0 }),
		box(
			{ position: 'absolute', left: 200, top: 115, flexDirection: 'column', alignItems: 'center', justifyContent: 'space-between', width: 800, height: 400, padding: '52px 56px 44px', borderRadius: 28, background: C.bg, color: C.ink, boxShadow: '0 30px 70px rgba(0,0,0,0.4)' },
			box(
				{ flexDirection: 'column', alignItems: 'center', gap: 18, textAlign: 'center' },
				heading(title, titleSize(title, 88), { textAlign: 'center', justifyContent: 'center' }),
				passage(line, 31, { textAlign: 'center', justifyContent: 'center' })
			),
			wordmark(38)
		)
	);

export const colors = C;

export async function png(node: Node, versioned: boolean): Promise<Response> {
	const svg = await satori(node as unknown as Parameters<typeof satori>[0], { width: WIDTH, height: HEIGHT, fonts: await loadFonts() });
	const image = new Resvg(svg, { fitTo: { mode: 'width', value: WIDTH }, font: { loadSystemFonts: false } }).render().asPng();
	const complete = !JSON.stringify(node).includes(DEGRADED);
	return new Response(new Uint8Array(image), {
		headers: {
			'content-type': 'image/png',
			// Pages link to `?v=<revision>`, so a versioned address never changes meaning.
			'cache-control': !complete
				? 'public, max-age=60, s-maxage=300'
				: versioned
				? 'public, max-age=86400, s-maxage=2592000'
				: 'public, max-age=3600, s-maxage=86400, stale-while-revalidate=604800'
		}
	});
}

export async function found<T>(read: Promise<T>): Promise<NonNullable<T>> {
	const value = await read.catch((e: unknown) => {
		if (e instanceof ApiError) error(503, 'Try again shortly.');
		throw e;
	});
	if (value === null || value === undefined) error(404, 'Nothing here.');
	return value;
}
