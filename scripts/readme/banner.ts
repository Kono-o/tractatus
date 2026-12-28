/**
 * The banner, as a drawing that moves. A video of a dark gradient comes out in blocks and bands however
 * it is packed. Here the letters and the eye are lines, and the light is a row of small smooth pictures
 * that melt into each other under a grain, so it is sharp at any size.
 */
import { execFileSync } from 'node:child_process';
import { readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import type { Browser } from '@playwright/test';
import satori from 'satori';
import { IRIS, LASHES, LID, MOODS, SHUT, STROKE, UNDER, channels, grain } from '../brand.ts';

const [W, H] = [1280, 560];
/** Seconds until it begins again, and how many pictures of the light there are in them. */
const [LOOP, FRAMES] = [24, 84];
/** The light, small. Nothing in it is finer than this. */
const [LW, LH] = [128, 56];

/** One after another, each from the moment the eye has shut on the one before. */
const LIGHTS = [MOODS.dusk, MOODS.shelf, MOODS.essays].map((mood) => channels(mood, false, [0.016, 0.048, 0.075, 0.1, 0.13], [0.76, 1]));
/** Seconds at which it begins to shut, for as long as `NAP`. */
const SHUTS = [6.4, 14.4, 22.4];
const [FALL, NAP, RISE] = [0.42, 1.05, 0.5];

const mix = (a: number, b: number, t: number) => a + (b - a) * t;
const smooth = (a: number, b: number, v: number) => {
	const t = Math.min(1, Math.max(0, (v - a) / (b - a)));
	return t * t * (3 - 2 * t);
};
const TURN = Math.PI * 2;

/** The shader called `light` in src/lib/paint.ts at one moment, with every wave made to fit the loop. */
function sky(second: number): Buffer {
	const t = (second / LOOP) * TURN;
	const drift = (x: number, speed: [number, number, number]) => Math.sin(x * 2.1 + t * speed[0]) * 0.5 + Math.sin(x * 3.7 - t * speed[1] + 1.3) * 0.32 + Math.sin(x * 6.1 + t * speed[2] + 4) * 0.14;
	// It sinks when the eye shuts, and comes back in other colours when it opens.
	let glow = 1;
	let c = LIGHTS[0];
	SHUTS.forEach((at, i) => {
		const past = (second - at + LOOP) % LOOP;
		if (past < LOOP / SHUTS.length) c = LIGHTS[(i + 1) % LIGHTS.length];
		const before = past - LOOP;
		if (before > -0.01 || past < FALL + 0.35) c = LIGHTS[i];
		glow *= 1 - 0.8 * smooth(0, FALL + 0.3, past) * (1 - smooth(FALL + NAP - 0.1, FALL + NAP + 1.3, past));
		glow *= 1 + 0.22 * smooth(FALL + NAP + 0.2, FALL + NAP + 1.4, past) * (1 - smooth(FALL + NAP + 1.4, FALL + NAP + 4, past));
	});
	const source = 0.62 + 0.2 * Math.sin(t * 3) + 0.07 * Math.sin(t * 7 + 1);
	const data = Buffer.alloc(LW * LH * 3);
	for (let j = 0; j < LH; j++)
		for (let i = 0; i < LW; i++) {
			const [u, y] = [(i + 0.5) / LW, (j + 0.5) / LH];
			const x = (u - source) * 1.75;
			const reach = (0.2 + (0.8 + 0.1 * Math.sin(t * 5)) * Math.exp(-x * x * 1.6) + 0.19 * drift(u * 1.6 + y * 0.7, [7, 5, 4])) * mix(0.55, 1, Math.min(1, glow));
			let heat = Math.min(1, Math.max(0, 1 - y / Math.max(reach, 0.08)));
			heat *= 0.6 + 0.4 * Math.exp(-x * x * 2.2) + 0.08 * drift(u * 1.3 - y + 9, [9, 7, 5]);
			const steps = [smooth(0.12, 0.4, heat), smooth(0.34, 0.6, heat), smooth(0.56, 0.8, heat), smooth(0.76, 1, heat)];
			const a = smooth(0, 0.5, heat) * glow;
			const angle = 0.1 * Math.sin(t * 4 + u * 1.9 - y * 1.4) + 0.03 * Math.sin(t * 2 + 2);
			const rgb = [0, 1, 2].map((k) => steps.reduce((v, step, n) => mix(v, c[(n + 1) * 3 + k], step), c[k]));
			// As `turn` there: round the wheel, and no brighter or darker.
			const [s, k] = [Math.sin(angle), Math.cos(angle)];
			const [r, g, b] = rgb;
			const turned = [
				(0.213 + k * 0.787 - s * 0.213) * r + (0.715 - k * 0.715 - s * 0.715) * g + (0.072 - k * 0.072 + s * 0.928) * b,
				(0.213 - k * 0.213 + s * 0.143) * r + (0.715 + k * 0.285 + s * 0.14) * g + (0.072 - k * 0.072 - s * 0.283) * b,
				(0.213 - k * 0.213 - s * 0.787) * r + (0.715 - k * 0.715 + s * 0.715) * g + (0.072 + k * 0.928 + s * 0.072) * b
			];
			turned.forEach((v, n) => (data[(j * LW + i) * 3 + n] = Math.round(255 * Math.min(1, Math.max(0, v * a)))));
		}
	return data;
}
const picture = (second: number) =>
	`data:image/webp;base64,${execFileSync('convert', ['-size', `${LW}x${LH}`, '-depth', '8', 'rgb:-', '-define', 'webp:lossless=true', '-define', 'webp:method=6', 'webp:-'], { input: sky(second) }).toString('base64')}`;

const n = (v: number) => +v.toFixed(4);
/** An attribute that goes through some values at some seconds of the loop. */
function through(name: string, at: [second: number, value: string | number][], { ease = '.4 0 .2 1', tag = 'animate', extra = '' } = {}): string {
	const keys = [...at];
	if (keys[0][0] > 0) keys.unshift([0, keys[0][1]]);
	if (keys.at(-1)![0] < LOOP) keys.push([LOOP, keys.at(-1)![1]]);
	const calm = ease === 'linear' ? 'calcMode="linear"' : `calcMode="spline" keySplines="${keys.slice(1).map(() => ease).join(';')}"`;
	return `<${tag} attributeName="${name}" ${extra} dur="${LOOP}s" repeatCount="indefinite" ${calm} keyTimes="${keys.map(([s]) => n(s / LOOP)).join(';')}" values="${keys.map(([, v]) => v).join(';')}"/>`;
}

function lights(): string {
	const slot = LOOP / FRAMES;
	const all = Array.from({ length: FRAMES }, (_, i) => picture(i * slot));
	const image = (href: string, inside = '', more = '') => `<image ${more} width="${W}" height="${H}" preserveAspectRatio="none" href="${href}"${inside ? `>${inside}</image>` : '/>'}`;
	// Each comes up over the one before, which goes once it cannot be seen. The first lies under all of them, and comes back over the last.
	const over = all.slice(1).map((href, i) => {
		const from = i * slot;
		return image(href, through('opacity', [[from, 0], [from + slot, 1], [from + 2 * slot - 0.001, 1], [Math.min(LOOP, from + 2 * slot), 0]], { ease: 'linear' }), 'opacity="0"');
	});
	const last = `<use href="#first" opacity="0">${through('opacity', [[LOOP - slot, 0], [LOOP, 1]], { ease: 'linear' })}</use>`;
	return image(all[0], '', 'id="first"') + over.join('') + last;
}

function eye(): string {
	const lids = LID + UNDER;
	const shut = SHUT + SHUT;
	// A blink as well, between one light and the next.
	const naps: [number, number][] = [...SHUTS.map((at): [number, number] => [at, NAP]), [2.9, 0.03], [10.6, 0.03], [10.95, 0.03], [18.7, 0.03]];
	/** `part` is when, on the way down, it changes. On the way up it does so in the same place. */
	const moves = (open: string | number, closed: string | number, [a, b] = [0, 1]) =>
		naps.sort((a, b) => a[0] - b[0]).flatMap(([at, stay]): [number, string | number][] => {
			const [fall, rise] = stay > 1 ? [FALL, RISE] : [0.11, 0.17];
			return [[at + a * fall, open], [at + b * fall, closed], [at + fall + stay + (1 - b) * rise, closed], [at + fall + stay + (1 - a) * rise, open]].map(([s, v]) => [Math.min(LOOP, s as number), v] as [number, string | number]);
		});
	// Where it looks: up at the light, along the name, at whoever is reading. In the middle again before it shuts.
	const looks: [number, string][] = [[0, '0 0'], [1, '0 0'], [1.35, '1.6 -.45'], [2.8, '1.6 -.45'], [3.2, '2.5 .15'], [4.7, '2.5 .15'], [5.2, '0 0'], [8.8, '0 0'], [9.15, '-2.4 -.15'], [10.6, '-2.4 -.15'], [11.1, '2.5 0'], [12.8, '2.5 0'], [13.3, '0 0'], [16.8, '0 0'], [17.15, '0 .75'], [18.6, '0 .75'], [19.1, '2 -.3'], [20.8, '2 -.3'], [21.3, '0 0']];
	return `<path d="${lids}">${through('d', moves(lids, shut))}</path>
<g>${through('transform', looks, { tag: 'animateTransform', extra: 'type="translate"', ease: '.3 0 .1 1' })}<circle cx="12" cy="12" r="${IRIS}">${through('r', moves(IRIS, 1.2))}${through('opacity', moves(1, 0, [0.1, 0.6]), { ease: 'linear' })}</circle></g>
<path d="${LASHES.join('')}" opacity="0">${through('opacity', moves(0, 1, [0.6, 1]), { ease: 'linear' })}</path>`;
}

/** The name as lines, so that it needs no font. */
async function lettering(size: number): Promise<{ path: string; width: number }> {
	const font = readFileSync(new URL('../../src/lib/server/fonts/title-latin.woff', import.meta.url));
	const drawn = await satori({ type: 'div', props: { style: { display: 'flex', fontFamily: 'Title', fontSize: size, letterSpacing: -0.035 * size, color: '#fff' }, children: 'Tractatus' } } as never, { width: 1280, height: size * 1.5, fonts: [{ name: 'Title', data: font, weight: 400, style: 'normal' }] });
	return { path: [...drawn.matchAll(/<path[^>]* d="([^"]+)"/g)].map(([, d]) => d).join(''), width: 0 };
}

export async function banner(browser: Browser, out: string): Promise<void> {
	const size = 184;
	const { path } = await lettering(size);
	const page = await browser.newPage({ viewport: { width: W, height: H }, deviceScaleFactor: 2 });
	await page.setContent(`<svg xmlns="http://www.w3.org/2000/svg"><path d="${path}"/></svg>`);
	const box = await page.evaluate(() => {
		const { x, y, width, height } = document.querySelector('path')!.getBBox();
		return { x, y, width, height };
	});
	// The eye is as far from the name as it is in the app, and level with the middle of the capital.
	const [mark, gap] = [size * 0.98, size * 0.13];
	const left = (W - (mark + gap + box.width)) / 2;
	const middle = H * 0.54;
	const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${W} ${H}" width="${W}" height="${H}" role="img" aria-label="Tractatus">
<defs><clipPath id="card"><rect width="${W}" height="${H}" rx="32"/></clipPath><pattern id="grain" width="80" height="80" patternUnits="userSpaceOnUse"><image width="80" height="80" href="${grain}"/></pattern></defs>
<g clip-path="url(#card)"><path d="M0 0h${W}v${H}H0z"/>
${lights()}
<path d="M0 0h${W}v${H}H0z" fill="url(#grain)" opacity=".2" style="mix-blend-mode:overlay"/>
<g transform="translate(${n(left)} ${n(middle - mark / 2)}) scale(${n(mark / 24)})" fill="none" stroke="#fff" stroke-width="${STROKE}" stroke-linecap="round" stroke-linejoin="round">${eye()}</g>
<path fill="#fff" transform="translate(${n(left + mark + gap - box.x)} ${n(middle - box.y - box.height / 2)})" d="${path}"/>
</g></svg>
`;
	writeFileSync(join(out, 'banner.svg'), svg);
	await page.setContent(`<style>body{margin:0;background:transparent}svg{display:block}</style>${svg}`);
	await page.evaluate(() => {
		const drawing = document.querySelector('svg')!;
		drawing.pauseAnimations();
		drawing.setCurrentTime(2);
	});
	const still = join(out, 'banner-still.webp');
	const shot = await page.screenshot({ omitBackground: true });
	execFileSync('convert', ['-', '-quality', '95', still], { input: shot });
	await page.close();
	console.log('banner', Math.round(svg.length / 1024), 'KB');
}

/** The picture GitHub shows with a link to the repository. It is set by hand, under Settings. */
export async function social(browser: Browser, out: string): Promise<void> {
	const [width, height, cell] = [1280, 640, 32];
	const { path } = await lettering(200);
	const sans = readFileSync(new URL('../../src/lib/server/fonts/sans-latin.woff', import.meta.url)).toString('base64');
	const page = await browser.newPage({ viewport: { width, height } });
	// A sheet of squares over the light, a few of them lit. The same ones every time.
	const squares = Array.from({ length: (width / cell) * (height / cell) }, (_, i) => {
		const chance = Math.abs(Math.sin(i * 127.1 + 311.7) * 43758.5453) % 1;
		const [x, y] = [(i % (width / cell)) * cell + 9, Math.floor(i / (width / cell)) * cell + 9];
		return `<rect x="${x}" y="${y}" width="14" height="14" rx="4" opacity="${chance > 0.965 ? 0.4 : n(0.03 + chance * 0.07)}"/>`;
	}).join('');
	await page.setContent(`<style>@font-face{font-family:Sans;src:url(data:font/woff;base64,${sans})}body{margin:0;background:#000}svg{display:block}</style>
<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${width} ${height}" width="${width}" height="${height}">
<defs><pattern id="grain" width="80" height="80" patternUnits="userSpaceOnUse"><image width="80" height="80" href="${grain}"/></pattern>
<linearGradient id="fade" x1="1" y1="0" x2=".35" y2="1"><stop stop-color="#fff"/><stop offset=".75" stop-color="#fff" stop-opacity="0"/></linearGradient><mask id="lit"><path d="M0 0h${width}v${height}H0z" fill="url(#fade)"/></mask></defs>
<image width="${width}" height="${height}" preserveAspectRatio="none" href="${picture(2)}"/>
<g fill="#fff" mask="url(#lit)">${squares}</g>
<path d="M0 0h${width}v${height}H0z" fill="url(#grain)" opacity=".2" style="mix-blend-mode:overlay"/>
<g transform="translate(860 84) scale(14)" fill="none" stroke="#fff" stroke-width="1.2" stroke-linecap="round" stroke-linejoin="round"><path d="${LID + UNDER}"/><circle cx="12" cy="12" r="${IRIS}"/></g>
<path id="name" fill="#fff" d="${path}"/>
<text x="82" y="586" fill="#fff" fill-opacity=".78" font-family="Sans" font-size="29">Publish essays. Keep a diary of the books you read.</text>
</svg>`);
	await page.evaluate(async () => {
		await document.fonts.load('29px Sans');
		const name = document.querySelector<SVGPathElement>('#name')!;
		const box = name.getBBox();
		name.setAttribute('transform', `translate(${78 - box.x} ${520 - box.y - box.height})`);
	});
	await page.screenshot({ path: join(out, '../social.png') });
	await page.close();
	console.log('social');
}
