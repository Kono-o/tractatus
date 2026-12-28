/** What the README's banner and the app's icons are both made of: the eye, the light, the grain and the grid. */
import { Resvg } from '@resvg/resvg-js';
import jpeg from 'jpeg-js';
import { createServer } from 'vite';
import type { Mood } from '../src/lib/light.ts';

const vite = await createServer({ server: { middlewareMode: true, hmr: false, ws: false }, appType: 'custom', logLevel: 'error' });
export const { MOODS, channels } = (await vite.ssrLoadModule('/src/lib/light.ts')) as typeof import('../src/lib/light');
export const { matrix } = (await vite.ssrLoadModule('/src/lib/matrix.ts')) as typeof import('../src/lib/matrix');
export const { eye, IRIS, LASHES, LID, SHUT, STROKE, UNDER } = (await vite.ssrLoadModule('/src/lib/eye.ts')) as typeof import('../src/lib/eye');
export const icons = (await vite.ssrLoadModule('/src/lib/icons.ts')) as typeof import('../src/lib/icons');
export const { sheetOf } = (await vite.ssrLoadModule('/src/lib/server/sheet.ts')) as typeof import('../src/lib/server/sheet');
await vite.close();

const smooth = (a: number, b: number, v: number) => {
	const t = Math.min(1, Math.max(0, (v - a) / (b - a)));
	return t * t * (3 - 2 * t);
};
const drift = (x: number, t: number) => Math.sin(x * 2.1 + t * 0.23) * 0.5 + Math.sin(x * 3.7 - t * 0.17 + 1.3) * 0.3 + Math.sin(x * 6.1 + t * 0.11 + 4) * 0.13;
const [linear, gamma] = [(v: number) => v ** 2.2, (v: number) => v ** (1 / 2.2)];

/** Dots as an address, to be put in a drawing. */
export const address = (data: Uint8Array, width: number, height: number, quality = 92): string => `data:image/jpeg;base64,${jpeg.encode({ data, width, height }, quality).data.toString('base64')}`;

/**
 * The shader in Light.svelte at one moment, as a JPEG address. `centre` is where it falls from, 0 to 1.
 * With `spare` it goes on for that share of its size beyond every edge.
 */
export function light(paper: boolean, time: number, { w = 320, h = 140, centre = 0.76, spread = 1.7, reach: far = 1, mood = paper ? MOODS.dawn : MOODS.dusk, spare = 0 }: { w?: number; h?: number; centre?: number; spread?: number; reach?: number; mood?: Mood; spare?: number } = {}): string {
	const flat = channels(mood, paper, [0.022, 0.085, 0.19, 0.31, 0.4], [0.5, 0.72]).map(linear);
	const colors = [0, 1, 2, 3, 4].map((i) => flat.slice(i * 3, i * 3 + 3));
	const page = (paper ? [251, 250, 247] : [0, 0, 0]).map((v) => linear(v / 255));
	// The app keeps its paper pale because words lie on it. Here there is room for more.
	const depth = paper ? 1.9 : 1;
	const steps = [[0.12, 0.4], [0.34, 0.6], [0.56, 0.8], [0.76, 1]];
	const data = Buffer.alloc(w * h * 4, 255);
	for (let j = 0; j < h; j++)
		for (let i = 0; i < w; i++) {
			const at = (n: number, of: number) => ((n + 0.5) / of) * (1 + 2 * spare) - spare;
			const [u, y] = [at(i, w), Math.max(0, at(j, h))];
			const x = (u - centre - 0.06 * Math.sin(time * 0.09)) * spread;
			const reach = far * (0.2 + 0.86 * Math.exp(-x * x * 1.6) + 0.13 * drift(u * 1.6 + y * 0.7, time));
			let heat = Math.min(1, Math.max(0, 1 - y / Math.max(reach, 0.08)));
			heat *= 0.6 + 0.4 * Math.exp(-x * x * 2.2) + 0.07 * drift(u * 1.3 - y + 9, time * 1.3);
			let color = colors[0];
			steps.forEach(([a, b], n) => {
				const t = smooth(a, b, heat);
				color = color.map((v, k) => v + (colors[n + 1][k] - v) * t);
			});
			const a = smooth(0, 0.5, heat);
			for (let k = 0; k < 3; k++) data[(j * w + i) * 4 + k] = Math.min(255, Math.round(255 * gamma(Math.max(page[k] + (color[k] - page[k]) * a * depth, 0))));
		}
	return address(data, w, h);
}

/** A tile of grain. */
export const grain = `data:image/png;base64,${new Resvg('<svg xmlns="http://www.w3.org/2000/svg" width="128" height="128"><filter id="g" x="0" y="0" width="1" height="1"><feTurbulence type="fractalNoise" baseFrequency=".9" numOctaves="2" stitchTiles="stitch"/><feColorMatrix values="0 0 0 0 .5 0 0 0 0 .5 0 0 0 0 .5 0 0 0 0 1"/></filter><filter id="n" x="0" y="0" width="1" height="1"><feTurbulence type="fractalNoise" baseFrequency=".9" numOctaves="2" stitchTiles="stitch"/><feColorMatrix type="saturate" values="0"/><feComponentTransfer><feFuncR type="linear" slope="2.2" intercept="-.6"/><feFuncG type="linear" slope="2.2" intercept="-.6"/><feFuncB type="linear" slope="2.2" intercept="-.6"/><feFuncA type="linear" slope="0" intercept="1"/></feComponentTransfer></filter><rect width="128" height="128" filter="url(#n)"/></svg>').render().asPng().toString('base64')}`;
