/**
 * The moving banner at the top of the README, in black and in paper: the eye from the logo opens and
 * lets the light in.
 *
 *   node scripts/readme/banner.ts        # writes .github/readme/banner-{dark,light}.svg
 *
 * It is one SVG with nothing outside it, since GitHub shows it as a picture: the letters are outlines,
 * and the light is the app's own, drawn small at a few moments that fade into one another.
 */
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import opentype from '@shuding/opentype.js';
import { Resvg } from '@resvg/resvg-js';
import jpeg from 'jpeg-js';
import { createServer } from 'vite';

const OUT = new URL('../../.github/readme/', import.meta.url);
const FONTS = new URL('../../src/lib/server/fonts/', import.meta.url);
const [WIDTH, HEIGHT] = [1280, 560];

const vite = await createServer({ server: { middlewareMode: true, hmr: false, ws: false }, appType: 'custom', logLevel: 'error' });
const { MOODS, channels } = (await vite.ssrLoadModule('/src/lib/light.ts')) as typeof import('../../src/lib/light');
const { matrix } = (await vite.ssrLoadModule('/src/lib/matrix.ts')) as typeof import('../../src/lib/matrix');
await vite.close();

const font = (name: string) => {
	const file = readFileSync(new URL(name, FONTS));
	return opentype.parse(file.buffer.slice(file.byteOffset, file.byteOffset + file.byteLength));
};
const [title, sans] = [font('title-latin.woff'), font('sans-latin.woff')];

/** One outline for each letter, so that they can arrive one after another. */
function letters(face: any, text: string, x: number, y: number, size: number, tracking: number): string[] {
	const glyphs = face.stringToGlyphs(text);
	return glyphs.flatMap((glyph: any, i: number) => {
		const d = glyph.getPath(x, y, size).toPathData(1);
		const kern = glyphs[i + 1] ? face.getKerningValue(glyph, glyphs[i + 1]) : 0;
		x += ((glyph.advanceWidth + kern) / face.unitsPerEm + tracking) * size;
		return d ? [d] : [];
	});
}

const smooth = (a: number, b: number, v: number) => {
	const t = Math.min(1, Math.max(0, (v - a) / (b - a)));
	return t * t * (3 - 2 * t);
};
const drift = (x: number, t: number) => Math.sin(x * 2.1 + t * 0.23) * 0.5 + Math.sin(x * 3.7 - t * 0.17 + 1.3) * 0.3 + Math.sin(x * 6.1 + t * 0.11 + 4) * 0.13;
const [linear, gamma] = [(v: number) => v ** 2.2, (v: number) => v ** (1 / 2.2)];

/** The shader in Light.svelte, at one moment. */
function light(paper: boolean, time: number): string {
	const [w, h] = [320, 140];
	const flat = channels(paper ? MOODS.dawn : MOODS.dusk, paper, [0.022, 0.085, 0.19, 0.31, 0.4], [0.5, 0.72]).map(linear);
	const colors = [0, 1, 2, 3, 4].map((i) => flat.slice(i * 3, i * 3 + 3));
	const page = (paper ? [251, 250, 247] : [0, 0, 0]).map((v) => linear(v / 255));
	// The app keeps its paper pale because words lie on it. Here there is room for more.
	const depth = paper ? 1.9 : 1;
	const steps = [[0.12, 0.4], [0.34, 0.6], [0.56, 0.8], [0.76, 1]];
	const data = Buffer.alloc(w * h * 4, 255);
	for (let j = 0; j < h; j++)
		for (let i = 0; i < w; i++) {
			const [u, y] = [(i + 0.5) / w, (j + 0.5) / h];
			const x = (u - 0.76 - 0.06 * Math.sin(time * 0.09)) * 1.7;
			const reach = 0.2 + 0.86 * Math.exp(-x * x * 1.6) + 0.13 * drift(u * 1.6 + y * 0.7, time);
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
	return `data:image/jpeg;base64,${jpeg.encode({ data, width: w, height: h }, 92).data.toString('base64')}`;
}

/** A tile of grain. */
const grain = `data:image/png;base64,${new Resvg('<svg xmlns="http://www.w3.org/2000/svg" width="128" height="128"><filter id="g" x="0" y="0" width="1" height="1"><feTurbulence type="fractalNoise" baseFrequency=".9" numOctaves="2" stitchTiles="stitch"/><feColorMatrix values="0 0 0 0 .5 0 0 0 0 .5 0 0 0 0 .5 0 0 0 0 1"/></filter><filter id="n" x="0" y="0" width="1" height="1"><feTurbulence type="fractalNoise" baseFrequency=".9" numOctaves="2" stitchTiles="stitch"/><feColorMatrix type="saturate" values="0"/><feComponentTransfer><feFuncR type="linear" slope="2.2" intercept="-.6"/><feFuncG type="linear" slope="2.2" intercept="-.6"/><feFuncB type="linear" slope="2.2" intercept="-.6"/><feFuncA type="linear" slope="0" intercept="1"/></feComponentTransfer></filter><rect width="128" height="128" filter="url(#n)"/></svg>').render().asPng().toString('base64')}`;

const MOMENTS = [0, 13, 26, 39];
const EACH = 9;

function banner(paper: boolean): string {
	const ink = paper ? '#1d1a17' : '#fff';
	const page = paper ? '#fbfaf7' : '#000';
	const field = matrix('tractatus', { ratio: WIDTH / HEIGHT, across: 12 });
	const cells = (d: string) => d.split('z').filter(Boolean).map((cell) => `${cell}z`);
	const still = field.light + field.dark;
	const lively = cells(field.bright);
	const total = MOMENTS.length * EACH;
	const name = letters(title, 'Tractatus', 74, 440, 196, -0.04);
	const line = letters(sans, 'Publish essays. Keep a diary of the books you read.', 82, 506, 29, -0.012);
	const eye = 'translate(868 66) scale(13.4)';
	return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${WIDTH} ${HEIGHT}" width="${WIDTH}" height="${HEIGHT}" role="img" aria-label="Tractatus. Publish essays. Keep a diary of the books you read.">
<style>
.room{animation:dawn 2.6s .9s cubic-bezier(.2,.7,.2,1) backwards;transform-origin:50% 0}
.moment+.moment{opacity:0;animation:pass ${total}s calc(var(--n)*${EACH}s) linear infinite}
.cell{animation:glint 7s calc(var(--n)*-.83s) ease-in-out infinite;opacity:.12}
.lid{transform-origin:12px 12px;animation:open .95s .7s cubic-bezier(.3,1.25,.5,1) backwards,blink 8.5s 6s linear infinite}
.lash{stroke-dasharray:4;stroke-dashoffset:4;animation:lash .4s .7s ease-in backwards,lashes 8.5s 6s linear infinite}
.pupil{transform-origin:12px 12px;animation:wake .6s .95s cubic-bezier(.3,1.4,.5,1) backwards,shut 8.5s 6s linear infinite}
.iris{animation:look 17s 4s cubic-bezier(.6,0,.3,1) infinite}
.name path{animation:rise .9s calc(1.15s + var(--n)*.055s) cubic-bezier(.2,.7,.2,1) backwards}
.line{animation:rise 1s 1.9s cubic-bezier(.2,.7,.2,1) backwards}
@keyframes dawn{from{opacity:0;transform:scaleY(.25)}}
@keyframes pass{0%{opacity:0}${100 / MOMENTS.length}%,${200 / MOMENTS.length}%{opacity:1}${300 / MOMENTS.length}%,to{opacity:0}}
@keyframes glint{0%,to{opacity:.04}50%{opacity:.34}}
@keyframes open{from{transform:scaleY(-1)}}
@keyframes blink{0%{transform:none}1.3%,1.9%{transform:scaleY(-1)}3.8%,to{transform:none}}
@keyframes wake{from{opacity:0;transform:scale(.4)}}
@keyframes shut{0%{opacity:1;transform:none}.6%,2.8%{opacity:0;transform:scaleY(.3)}3.8%,to{opacity:1;transform:none}}
@keyframes lash{from{stroke-dashoffset:0}}
@keyframes lashes{0%,.6%{stroke-dashoffset:4}1.3%,1.9%{stroke-dashoffset:0}3%,to{stroke-dashoffset:4}}
@keyframes look{0%,30%{transform:none}33%,48%{transform:translate(-2.6px,1px)}51%,to{transform:none}}
@keyframes rise{from{opacity:0;transform:translateY(14px)}}
@media (prefers-reduced-motion:reduce){*{animation:none!important}}
</style>
<defs>
<pattern id="grain" width="128" height="128" patternUnits="userSpaceOnUse"><image href="${grain}" width="128" height="128"/></pattern>
<clipPath id="frame"><rect width="${WIDTH}" height="${HEIGHT}" rx="30"/></clipPath>
</defs>
<g class="all" clip-path="url(#frame)">
<path fill="${page}" d="M0 0H${WIDTH}V${HEIGHT}H0z"/>
<g class="room">${MOMENTS.map((time, n) => `<image class="moment" style="--n:${n - 1}" href="${light(paper, time)}" width="${WIDTH}" height="${HEIGHT}" preserveAspectRatio="none"/>`).join('\n')}</g>
<g transform="scale(${HEIGHT / 100})" style="mix-blend-mode:overlay">
<path fill="${paper ? '#000' : '#fff'}" opacity="${paper ? 0.05 : 0.12}" d="${still}"/>
<path fill="none" stroke="#000" stroke-width="${field.gap}" opacity="${paper ? 0.13 : 0.24}" d="${field.gaps}"/>
${lively.map((d, n) => `<path class="cell" style="--n:${(n * 5) % 17}" fill="#fff" d="${d}"/>`).join('')}
</g>
<path fill="url(#grain)" opacity="${paper ? 0.2 : 0.3}" style="mix-blend-mode:overlay" d="M0 0H${WIDTH}V${HEIGHT}H0z"/>
<g transform="${eye}" fill="none" stroke="${ink}" stroke-width=".84" stroke-linecap="round" stroke-linejoin="round">
<g class="pupil"><circle class="iris" cx="12" cy="12" r="3.1"/></g>
<path d="M2 12A10.75 10.75 0 0 0 22 12"/>
<path class="lid" d="M2 12A10.75 10.75 0 0 1 22 12"/>
<path class="lash" d="M9.72 18.5 9 21.75M14.28 18.5 15 21.75M5.73 16.4 4 18.5M18.27 16.4 20 18.5"/>
</g>
<g class="name" fill="${ink}">${name.map((d, n) => `<path style="--n:${n}" d="${d}"/>`).join('')}</g>
<path class="line" fill="${ink}" fill-opacity="${paper ? 0.68 : 0.74}" d="${line.join('')}"/>
</g>
</svg>
`;
}

mkdirSync(OUT, { recursive: true });
for (const paper of [false, true]) writeFileSync(new URL(`banner-${paper ? 'light' : 'dark'}.svg`, OUT), banner(paper));
