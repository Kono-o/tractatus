/** Link preview cards, 1200×630, in the site's own type and colours. */
import { error } from '@sveltejs/kit';
import { read } from '$app/server';
import { Resvg } from '@resvg/resvg-js';
import satori, { type Font } from 'satori';
import dm from '@fontsource/dm-serif-display/files/dm-serif-display-latin-400-normal.woff?url';
import dmExt from '@fontsource/dm-serif-display/files/dm-serif-display-latin-ext-400-normal.woff?url';
import serif from '@fontsource/source-serif-4/files/source-serif-4-latin-400-normal.woff?url';
import serifExt from '@fontsource/source-serif-4/files/source-serif-4-latin-ext-400-normal.woff?url';
import inter from '@fontsource/inter/files/inter-latin-500-normal.woff?url';
import type { AuthorRef } from '$lib/api/schema';
import { ApiError } from '$lib/api/errors';
import { identicon } from '$lib/identicon';
import { publicBase } from './r2';

const C = { bg: '#000000', ink: '#ffffff', muted: '#bfbfbf', hint: '#9b9b9b', rule: '#333333', star: '#ffffff', surf: '#171717' };

type Style = Record<string, string | number>;
export type Node = { type: string; props: Record<string, unknown> };
type Child = Node | string | null | false;

function el(type: string, props: Record<string, unknown>, children: Child[]): Node {
	const kept = children.filter((c): c is Node | string => Boolean(c));
	return { type, props: { ...props, children: kept.length === 1 ? kept[0] : kept } };
}
/** satori requires every element with several children to be flex, so they all are. */
export const box = (style: Style, ...children: Child[]) => el('div', { style: { display: 'flex', ...style } }, children);

let fonts: Promise<Font[]> | undefined;
const loadFonts = () =>
	(fonts ??= Promise.all(
		[
			{ name: 'DM', url: dm },
			{ name: 'DM', url: dmExt },
			{ name: 'Serif', url: serif },
			{ name: 'Serif', url: serifExt },
			{ name: 'Inter', url: inter }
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

export async function avatar(of: AuthorRef, size: number): Promise<Node> {
	const src = await picture(of.avatarUrl);
	const frame = { width: size, height: size, borderRadius: Math.round(size * 0.18) };
	if (src) return el('img', { src, width: size, height: size, style: { ...frame, objectFit: 'cover' } }, []);
	const icon = identicon(of.avatarSeed || of.userId);
	const svg =
		`<svg xmlns="http://www.w3.org/2000/svg" viewBox="-50 -50 100 100"><circle r="50" fill="${icon.inverse ? C.ink : C.surf}"/>` +
		`<g fill="${icon.inverse ? C.bg : C.ink}"><circle r="${icon.center}"/>` +
		icon.angles.map((angle) =>
			`<path d="${icon.path}" transform="rotate(${angle})"/>` +
			(icon.accent ? `<path d="${icon.accent}" transform="rotate(${angle + icon.halfStep})"/>` : '')
		).join('') + '</g></svg>';
	return el('img', { src: `data:image/svg+xml;base64,${Buffer.from(svg).toString('base64')}`, width: size, height: size, style: frame, ...(of.avatarUrl ? { [DEGRADED]: '1' } : {}) }, []);
}

export async function cover(url: string | null, title: string, height: number): Promise<Node> {
	const width = Math.round((height * 2) / 3);
	const src = await picture(url);
	if (src) return el('img', { src, width, height, style: { width, height, borderRadius: 8, objectFit: 'cover', flexShrink: 0 } }, []);
	const plain = box(
		{ width, height, flexShrink: 0, padding: 24, borderRadius: 8, borderLeft: `12px solid ${C.rule}`, background: C.surf, fontFamily: 'DM', fontSize: 32, lineHeight: 1.15, overflow: 'hidden' },
		clip(title, 70)
	);
	if (url) plain.props[DEGRADED] = '1';
	return plain;
}

export function stars(value: number, size: number): Node {
	const d = 'M12 2l3.1 6.3 6.9 1-5 4.9 1.2 6.8L12 17.8 5.8 21 7 14.2l-5-4.9 6.9-1z';
	const svg = [1, 2, 3, 4, 5]
		.map((n) => {
			const at = `translate(${(n - 1) * 26} 0)`;
			const part = Math.max(0, Math.min(1, value - n + 1)) * 24;
			return `<g transform="${at}"><path d="${d}" fill="${C.rule}"/><clipPath id="c${n}"><rect width="${part}" height="24"/></clipPath><path d="${d}" fill="${C.star}" clip-path="url(#c${n})"/></g>`;
		})
		.join('');
	const uri = `data:image/svg+xml;base64,${Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 128 24">${svg}</svg>`).toString('base64')}`;
	const width = Math.round((size * 128) / 24);
	return el('img', { src: uri, width, height: size, style: { width, height: size } }, []);
}

export function clip(text: string, max: number): string {
	const flat = text.replace(/\s+/g, ' ').trim();
	if (flat.length <= max) return flat;
	return `${flat.slice(0, max).replace(/\s+\S*$/, '').replace(/[\s.,;:!?–-]+$/, '')}…`;
}

/** Long titles step down in size instead of being cut. */
export const titleSize = (text: string, largest = 76) =>
	Math.round(largest * (text.length > 110 ? 0.58 : text.length > 70 ? 0.7 : text.length > 40 ? 0.84 : 1));

const EYE = ['m15 18-.722-3.25', 'M2 8a10.645 10.645 0 0 0 20 0', 'm20 15-1.726-2.05', 'm4 15 1.726-2.05', 'm9 18 .722-3.25'];

/** The shared frame: wordmark above, the subject, then who and what along the bottom. */
export function card(content: Node, left: Child, right: Child): Node {
	return box(
		{ width: '100%', height: '100%', flexDirection: 'column', padding: '56px 72px 52px', background: C.bg, color: C.ink, fontFamily: 'Inter' },
		box(
			{ alignItems: 'center', gap: 14, fontFamily: 'DM', fontSize: 38, letterSpacing: '-0.02em' },
			el(
				'svg',
				{ width: 38, height: 38, viewBox: '0 0 24 24', fill: 'none', stroke: C.ink, 'stroke-width': 2, 'stroke-linecap': 'round', 'stroke-linejoin': 'round' },
				EYE.map((d) => el('path', { d }, []))
			),
			'Tractatus'
		),
		box({ flex: 1, alignItems: 'center', width: '100%' }, content),
		box(
			{ alignItems: 'center', justifyContent: 'space-between', paddingTop: 28, borderTop: `1px solid ${C.rule}`, fontSize: 24, color: C.hint },
			box({ alignItems: 'center', gap: 16, color: C.ink }, left),
			box({}, right)
		)
	);
}

export const colors = C;

export async function png(node: Node, versioned: boolean): Promise<Response> {
	const svg = await satori(node as unknown as Parameters<typeof satori>[0], { width: 1200, height: 630, fonts: await loadFonts() });
	const image = new Resvg(svg, { fitTo: { mode: 'width', value: 1200 }, font: { loadSystemFonts: false } }).render().asPng();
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
