/**
 * Draws every icon of the app from the eye in src/lib/eye.ts: open on paper by day, shut on black by
 * night, with the app's light coming in over it.
 *
 *   node scripts/icons.ts        # writes static/ and android/app/src/main/res/
 */
import { mkdirSync, writeFileSync } from 'node:fs';
import { Resvg } from '@resvg/resvg-js';
import { eye, grain, light } from './brand.ts';

const root = new URL('../', import.meta.url);
const res = 'android/app/src/main/res/';

/** Where the eye sits, `size` of a 100 wide square. Open and shut, its middle is a little low in its own square. */
const mark = (open: boolean, size: number) => {
	const scale = (size / 21.7).toFixed(3);
	return `<g stroke="${open ? '#1d1a17' : '#fff'}" transform="translate(50 50) scale(${scale}) translate(-12 ${open ? -12 : -12.7})">${eye(open)}</g>`;
};
const page = (open: boolean) => (open ? '#fbfaf7' : '#000');
const room = (open: boolean) => `<image href="${light(open, 13, { w: 160, h: 160, centre: 0.6, spread: 1.25, reach: open ? 0.7 : 0.62 })}" width="100" height="100" preserveAspectRatio="none"/>
<pattern id="grain" width="25" height="25" patternUnits="userSpaceOnUse"><image href="${grain}" width="25" height="25"/></pattern>
<path fill="url(#grain)" opacity="${open ? 0.14 : 0.24}" style="mix-blend-mode:overlay" d="M0 0h100v100H0z"/>`;

const svg = (body: string, corner = 0) =>
	`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100">${corner ? `<clipPath id="c"><rect width="100" height="100" rx="${corner}"/></clipPath><g clip-path="url(#c)">${body}</g>` : body}</svg>`;
const icon = (open: boolean, size: number, corner = 0) => svg(`<path fill="${page(open)}" d="M0 0h100v100H0z"/>${room(open)}${mark(open, size)}`, corner);

function png(path: string, source: string, width: number) {
	const file = new URL(path, root);
	mkdirSync(new URL('./', file), { recursive: true });
	writeFileSync(file, new Resvg(source, { fitTo: { mode: 'width', value: width } }).render().asPng());
}

for (const open of [true, false]) {
	const name = open ? 'light' : 'dark';
	// In a browser's tab there is no room for anything but the eye.
	writeFileSync(new URL(`static/icon-${name}.svg`, root), svg(`<rect width="100" height="100" rx="22" fill="${page(open)}"/>${mark(open, 86)}`) + '\n');

	for (const [density, scale] of Object.entries({ mdpi: 1, hdpi: 1.5, xhdpi: 2, xxhdpi: 3, xxxhdpi: 4 })) {
		png(`${res}mipmap-${density}/ic_launcher_${name}.png`, icon(open, 60, 22), 48 * scale);
		// Of these 108, a launcher cuts away up to a third.
		png(`${res}mipmap-${density}/ic_launcher_${name}_foreground.png`, svg(mark(open, 43)), 108 * scale);
		png(`${res}mipmap-${density}/ic_launcher_${name}_background.png`, svg(`<path fill="${page(open)}" d="M0 0h100v100H0z"/>${room(open)}`), 108 * scale);
	}
}

png('static/icon-192.png', icon(false, 60, 22), 192);
png('static/icon-512.png', icon(false, 60, 22), 512);
png('static/icon-maskable-512.png', icon(false, 52), 512);
png('static/apple-touch-icon.png', icon(false, 60), 180);
