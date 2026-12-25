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
import { grain, IRIS, LASHES, LID, light, matrix, SHUT, STROKE, UNDER } from '../brand.ts';

const OUT = new URL('../../.github/readme/', import.meta.url);
const FONTS = new URL('../../src/lib/server/fonts/', import.meta.url);
const [WIDTH, HEIGHT] = [1280, 560];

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

const MOMENTS = [0, 13, 26, 39];
const EACH = 9;

function banner(paper: boolean): string {
	const ink = paper ? '#1d1a17' : '#fff';
	const page = paper ? '#fbfaf7' : '#000';
	const field = matrix('tractatus', { ratio: WIDTH / HEIGHT, across: 20 });
	const lively = field.cells.bright;
	const total = MOMENTS.length * EACH;
	const name = letters(title, 'Tractatus', 74, 440, 196, -0.04);
	const line = letters(sans, 'Publish essays. Keep a diary of the books you read.', 82, 506, 29, -0.012);
	const place = 'translate(866 52) scale(13.6)';
	return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${WIDTH} ${HEIGHT}" width="${WIDTH}" height="${HEIGHT}" role="img" aria-label="Tractatus. Publish essays. Keep a diary of the books you read.">
<style>
.room{animation:dawn 2.6s .9s cubic-bezier(.2,.7,.2,1) backwards;transform-origin:50% 0}
.moment+.moment{opacity:0;animation:pass ${total}s calc(var(--n)*${EACH}s) linear infinite}
.cell{animation:glint 7s calc(var(--n)*-.83s) ease-in-out infinite;opacity:.12}
.lid{animation:open .95s .7s cubic-bezier(.3,1.25,.5,1) backwards,blink 8.5s 6s linear infinite}
.under{animation-name:open,rest}
.lash{transform-origin:12px 2.6px;opacity:0;animation:lash .3s .7s ease-in backwards,lashes 8.5s 6s linear infinite}
.pupil{transform-origin:12px 13px;animation:wake .6s .95s cubic-bezier(.3,1.4,.5,1) backwards,shut 8.5s 6s linear infinite}
.iris{animation:look 17s 4s cubic-bezier(.6,0,.3,1) infinite}
.name path{animation:rise .9s calc(1.15s + var(--n)*.055s) cubic-bezier(.2,.7,.2,1) backwards}
.line{animation:rise 1s 1.9s cubic-bezier(.2,.7,.2,1) backwards}
@keyframes dawn{from{opacity:0;transform:scaleY(.25)}}
@keyframes pass{0%{opacity:0}${100 / MOMENTS.length}%,${200 / MOMENTS.length}%{opacity:1}${300 / MOMENTS.length}%,to{opacity:0}}
@keyframes glint{0%,to{opacity:.04}50%{opacity:.2}}
@keyframes open{from{d:path('${SHUT}')}}
@keyframes blink{0%{d:path('${LID}')}1.3%,1.9%{d:path('${SHUT}')}3.8%,to{d:path('${LID}')}}
@keyframes rest{0%{d:path('${UNDER}')}1.3%,1.9%{d:path('${SHUT}')}3.8%,to{d:path('${UNDER}')}}
@keyframes wake{from{opacity:0;transform:scale(.4)}}
@keyframes shut{0%{opacity:1;transform:none}.6%,2.8%{opacity:0;transform:scale(.4)}3.8%,to{opacity:1;transform:none}}
@keyframes lash{from{opacity:1}to{opacity:0;transform:scale(.84)}}
@keyframes lashes{0%,.9%{opacity:0;transform:scale(.84)}1.4%,1.9%{opacity:1;transform:none}2.5%,to{opacity:0;transform:scale(.84)}}
@keyframes look{0%,30%{transform:none}33%,48%{transform:translate(-2.4px,.5px)}51%,to{transform:none}}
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
${field.draw('cells')}
${lively.map(([x, y], n) => `<rect class="cell" style="--n:${(n * 5) % 17}" x="${x.toFixed(2)}" y="${y.toFixed(2)}" width="${field.side.toFixed(2)}" height="${field.side.toFixed(2)}" rx="${(field.side * 0.32).toFixed(2)}" fill="#fff"/>`).join('')}
</g>
<path fill="url(#grain)" opacity="${paper ? 0.2 : 0.3}" style="mix-blend-mode:overlay" d="M0 0H${WIDTH}V${HEIGHT}H0z"/>
<g transform="${place}" fill="none" stroke="${ink}" stroke-width="${STROKE * 0.62}" stroke-linecap="round" stroke-linejoin="round">
<path class="lid under" d="${UNDER}"/>
<g class="pupil"><circle class="iris" cx="12" cy="12" r="${IRIS}"/></g>
<path class="lash" d="${LASHES.join('')}"/>
<path class="lid" d="${LID}"/>
</g>
<g class="name" fill="${ink}">${name.map((d, n) => `<path style="--n:${n}" d="${d}"/>`).join('')}</g>
<path class="line" fill="${ink}" fill-opacity="${paper ? 0.68 : 0.74}" d="${line.join('')}"/>
</g>
</svg>
`;
}

mkdirSync(OUT, { recursive: true });
for (const paper of [false, true]) writeFileSync(new URL(`banner-${paper ? 'light' : 'dark'}.svg`, OUT), banner(paper));
