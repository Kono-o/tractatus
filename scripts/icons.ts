/**
 * Paints what the app's icons are put together from: the grounds they lie on, and for Android every eye
 * with what is around it. What there is to choose from, and its shapes, are in src/lib/icons.ts.
 * android/app/icons.gradle makes an icon of every pair when the app is built.
 *
 *   node scripts/icons.ts        # writes static/, android/app/src/main/res/ and android/app/icons.json
 */
import { existsSync, mkdirSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { Resvg } from '@resvg/resvg-js';
import jpeg from 'jpeg-js';
import type { Ground, Look, Shape } from '../src/lib/icons.ts';
import type { Mood } from '../src/lib/light.ts';
import { MOODS, STROKE, address, grain, icons, light, sheetOf } from './brand.ts';

const { COLOURS, DAWN, DUSK, STYLES, artOf, everyIcon, eyeAt, eyePaths, formerly, iconId } = icons;
const root = new URL('../', import.meta.url);
const res = 'android/app/src/main/res/';

/*
 * An icon is drawn on a square of 100. Android cuts its own shape out of a larger one and moves what is
 * in it about, so every ground goes on for SPARE beyond each edge.
 */
const SPARE = 25;
/** In a browser's tab the whole icon is sixteen dots across, so there the eye is a little larger. */
const TAB_EYE = 40;

const flat = (colour: string) => `<path fill="${colour}" d="M-${SPARE} -${SPARE}h150v150h-150z"/>`;
const spread = (href: string) => `<image href="${href}" x="-${SPARE}" y="-${SPARE}" width="150" height="150" preserveAspectRatio="none"/>`;
const grained = (opacity: number) =>
	`<pattern id="grain" width="25" height="25" patternUnits="userSpaceOnUse"><image href="${grain}" width="25" height="25"/></pattern><path fill="url(#grain)" opacity="${opacity}" style="mix-blend-mode:overlay" d="M-${SPARE} -${SPARE}h150v150h-150z"/>`;

type Colour = Look['colour'];
const each = <T>(of: Record<Colour, T>) => of;
const fall = (paper: boolean, mood?: Mood) => spread(light(paper, 13, { w: 240, h: 240, centre: 0.6, spread: 1.25, reach: paper ? 0.7 : 0.62, mood, spare: SPARE / 100 }));

/** The light the app stands in. */
const GLOWS = each<Mood | undefined>({
	night: undefined,
	day: undefined,
	violet: ['#150f58', '#3f2fd0', '#6f5cf5', '#9a8cff', '#bcb4ff'],
	blue: ['#04184f', '#0a3fd0', '#1f7cff', '#5fb0ff', '#a8dcff'],
	green: ['#03301f', '#0b7a45', '#2fae6a', '#6fd8a0', '#b8f4d0'],
	amber: ['#4a2004', '#b0560a', '#ee8a1c', '#f8b43c', '#ffe08c'],
	red: ['#4a0716', '#b0142c', '#ee4a24', '#f88a2c', '#ffc860'],
	pink: ['#4a0a3a', '#b01c78', '#f04a8c', '#ff8fa0', '#ffc8a0']
});
/** Sheets as in src/lib/marble.ts: its shade, its field, its light, a second colour and a warm one. The seeds are ones with a quiet fold behind the eye. */
const SHEETS = each<[string, Mood]>({
	night: ['kant', ['#08080c', '#1b1b24', '#4a4a5c', '#8a86a0', '#b4b8cc']],
	day: ['frege', ['#cfd4ee', '#eceef8', '#fdfdff', '#d6dcff', '#e4ecff']],
	violet: ['kripke', ['#2f22c4', '#6a4df2', '#b0a8ff', '#8fb4ff', '#c4c8ff']],
	blue: ['zeno', ['#0532cf', '#0a63ff', '#6fbcff', '#a0a8ff', '#9fe0ff']],
	green: ['foot', ['#00484a', '#008a5e', '#4fd69a', '#8fe0f0', '#c9f5d8']],
	amber: ['hobbes', ['#c22a10', '#f56a10', '#ffa94d', '#ff7f7f', '#ffd98a']],
	red: ['russell', ['#5a0614', '#b01022', '#ee3a2a', '#f8643c', '#ffb070']],
	pink: ['stirner', ['#a3146a', '#ee3f7c', '#ff9dba', '#d3a0ff', '#ffb765']]
});
const CLOTHS = each<string>({ night: '#17161a', day: '#f3e8d0', violet: '#43307c', blue: '#123a66', green: '#0f4a30', amber: '#a8641a', red: '#7a1420', pink: '#a83a62' });

/** Out of which the ground is made, all the way to the edge. */
const GROUNDS: Record<Look['style'], (colour: Colour) => string> = {
	plain: (colour) => flat(COLOURS.find(({ id }) => id === colour)!.hex),
	glow: (colour) => (colour === 'day' ? `${flat('#fbfaf7')}${fall(true)}${grained(0.14)}` : `${flat('#000')}${fall(false, GLOWS[colour])}${grained(0.24)}`),
	marble: (colour) => {
		const [seed, mood] = SHEETS[colour];
		const { data, width, height } = sheetOf(seed, 480, 480, { mood, dense: 4.4 });
		return spread(address(data, width, height, 95));
	},
	/** The weave of a binding, with light on it from above. */
	cloth: (colour) => `${flat(CLOTHS[colour])}
<pattern id="weave" width="1.6" height="1.6" patternUnits="userSpaceOnUse"><path d="M0 .4h1.6" stroke="#fff" stroke-opacity=".09" stroke-width=".5"/><path d="M.4 0v1.6" stroke="#000" stroke-opacity=".16" stroke-width=".5"/></pattern><path fill="url(#weave)" d="M-${SPARE} -${SPARE}h150v150h-150z"/>
<radialGradient id="lit" cx=".5" cy=".28" r=".75"><stop stop-color="#fff" stop-opacity=".2"/><stop offset=".5" stop-color="#fff" stop-opacity=".03"/><stop offset="1" stop-color="${colour === 'day' ? '#b06a1c' : '#000'}" stop-opacity=".34"/></radialGradient><path fill="url(#lit)" d="M-${SPARE} -${SPARE}h150v150h-150z"/>`
};

const drawn = ({ d, line, width, fill }: Shape) => `<path d="${d}" fill="${fill ?? 'none'}"${line ? ` stroke="${line}" stroke-width="${width}" stroke-linecap="round" stroke-linejoin="round"` : ''}/>`;
function mark(look: Look, size?: number, stroke = STROKE): string {
	const [art, { scale, x, y }] = [artOf(look), eyeAt(look.open, size)];
	const eye = eyePaths(look.open).map((d) => drawn({ d, line: art.ink, width: stroke })).join('');
	return `${art.under.map(drawn).join('')}<g transform="translate(${x} ${y}) scale(${scale})">${eye}</g>${art.over.map(drawn).join('')}`;
}
const svg = (body: string, corner = 0) =>
	`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100">${corner ? `<clipPath id="c"><rect width="100" height="100" rx="${corner}"/></clipPath><g clip-path="url(#c)">${body}</g>` : body}</svg>`;
const whole = (body: string) => `<svg xmlns="http://www.w3.org/2000/svg" viewBox="-${SPARE} -${SPARE} 150 150">${body}</svg>`;
const icon = (look: Look, corner = 0, size?: number) => svg(GROUNDS[look.style](look.colour) + mark(look, size), corner);

const render = (source: string, width: number) => new Resvg(source, { fitTo: { mode: 'width', value: width } }).render();
const png = (source: string, width: number) => render(source, width).asPng();
/** For what has no holes in it, a tenth of the size. */
function jpg(source: string, width: number, quality = 90): Buffer {
	const { pixels, height } = render(source, width);
	return jpeg.encode({ data: pixels, width, height }, quality).data;
}
function write(path: string, data: string | Uint8Array) {
	const file = new URL(path, root);
	mkdirSync(new URL('./', file), { recursive: true });
	writeFileSync(file, data);
}
/** Several sizes in one file, for whoever asks for /favicon.ico without reading the page. */
function ico(source: string, widths: number[]): Buffer {
	const pictures = widths.map((width) => png(source, width));
	const head = Buffer.alloc(6 + 16 * widths.length);
	head.writeUInt16LE(1, 2);
	head.writeUInt16LE(widths.length, 4);
	let at = head.length;
	widths.forEach((width, i) => {
		const entry = 6 + 16 * i;
		head.set([width, width, 0, 0, 1, 0, 32, 0], entry);
		head.writeUInt32LE(pictures[i].length, entry + 8);
		head.writeUInt32LE(at, entry + 12);
		at += pictures[i].length;
	});
	return Buffer.concat([head, ...pictures]);
}

/** The same as Android draws it, on a square of `side`, with the eye so wide on it. */
function vector({ ink, under = [], over = [] }: { ink: string; under?: Shape[]; over?: Shape[] }, open: boolean, side: number, size?: number): string {
	const { scale, x, y } = eyeAt(open, size);
	const path = ({ d, line, width, fill }: Shape) =>
		`<path android:pathData="${d}"${fill ? ` android:fillColor="${fill}"` : ''}${line ? ` android:strokeColor="${line}" android:strokeWidth="${width}" android:strokeLineCap="round" android:strokeLineJoin="round"` : ''}/>`;
	const group = (x: number, y: number, scale: number, shapes: Shape[]) =>
		shapes.length ? `    <group android:scaleX="${scale.toFixed(4)}" android:scaleY="${scale.toFixed(4)}" android:translateX="${x.toFixed(3)}" android:translateY="${y.toFixed(3)}">\n${shapes.map((shape) => `        ${path(shape)}\n`).join('')}    </group>\n` : '';
	const off = (side - 100) / 2;
	return `<?xml version="1.0" encoding="utf-8"?>
<!-- Drawn by scripts/icons.ts. -->
<vector xmlns:android="http://schemas.android.com/apk/res/android" android:width="108dp" android:height="108dp" android:viewportWidth="${side}" android:viewportHeight="${side}">
${group(off, off, 1, under)}${group(off + x, off + y, scale, eyePaths(open).map((d) => ({ d, line: ink, width: STROKE })))}${group(off, off, 1, over)}</vector>
`;
}

/* ── Android ────────────────────────────────────────────────────────────── */

for (const folder of readdirSync(new URL(res, root)).filter((name) => /^(mipmap|drawable)/.test(name)))
	for (const file of readdirSync(new URL(`${res}${folder}`, root))) if (/^ic_(launcher|ground|mark|plain)/.test(file)) rmSync(new URL(`${res}${folder}/${file}`, root));
for (const file of existsSync(new URL('static/icons', root)) ? readdirSync(new URL('static/icons', root)) : []) rmSync(new URL(`static/icons/${file}`, root));

for (const { id: style } of STYLES)
	for (const { id: colour } of COLOURS) {
		const [ground, name]: [string, Ground] = [GROUNDS[style](colour), `${style}_${colour}`];
		if (style === 'plain') {
			write(`${res}drawable/ic_ground_${name}.xml`, `<?xml version="1.0" encoding="utf-8"?>\n<!-- Drawn by scripts/icons.ts. -->\n<shape xmlns:android="http://schemas.android.com/apk/res/android"><solid android:color="${COLOURS.find(({ id }) => id === colour)!.hex}"/></shape>\n`);
			continue;
		}
		write(`${res}drawable-nodpi/ic_ground_${name}.jpg`, jpg(whole(ground), 432, 86));
		// And for the page, where the eye is laid over it.
		write(`static/icons/${name}.jpg`, jpg(svg(ground), 216, 86));
	}

const every = everyIcon();
for (const mark of new Set(every.flatMap(({ marks }) => marks))) {
	const [shape, ink, what] = mark.split('_');
	const day = icons.EVENTS.find(({ id }) => id === what)?.id;
	const look = { ...DUSK, open: shape === 'open', ink: ink.replace('deep', ''), colour: ink.startsWith('deep') || (ink === 'black' && day) ? 'day' : 'night', ornament: day ? 'none' : what } as Look;
	write(`${res}drawable/ic_mark_${mark}.xml`, vector(artOf(look, day), look.open, 150));
}
// Android 7 takes no icon in two layers. Few have that, so there they only are what they are on, black or paper.
for (const [name, look] of [['night', DUSK], ['day', DAWN]] as const) write(`${res}mipmap-xhdpi/ic_plain_${name}.png`, png(icon(look, 22), 96));
/** On the phone's own screen while the app starts. The page begins with the same, as large: see Boot.svelte. */
write(`${res}drawable/splash_eye.xml`, vector({ ink: '#ffffff' }, false, 100, 43));

/** Beside the clock, and in a corner of every notification. There only its shape is used. */
write(`${res}drawable/ic_push.xml`, vector({ ink: '#ffffff' }, true, 100, 96).replaceAll('108dp', '24dp'));

/** Dusk and Dawn go by names of their own in the launcher, and so do the twenty there were before. */
const upper = (id: string) => id[0].toUpperCase() + id.slice(1);
write(
	'android/app/icons.json',
	JSON.stringify({ own: [iconId(DUSK), iconId(DAWN)], former: Object.fromEntries(formerly().filter(({ id }) => id !== 'dark' && id !== 'light').map(({ id, look }) => [`Icon${upper(id)}`, iconId(look)])), every }, null, '\t') + '\n'
);

/* ── The website ────────────────────────────────────────────────────────── */

/** In a browser's tab the grain would only be dirt, and so small an eye needs a thicker line to be seen. */
const tab = (look: Look, paper: boolean) => svg(`${flat(paper ? '#fbfaf7' : '#000')}<image href="${light(paper, 13, { w: 48, h: 48, centre: 0.6, spread: 1.25, reach: paper ? 0.7 : 0.62 })}" width="100" height="100" preserveAspectRatio="none"/>${mark(look, TAB_EYE, 2.5)}`, 22);
write('static/tab-dark.svg', tab(DUSK, false) + '\n');
write('static/tab-light.svg', tab(DAWN, true) + '\n');
write('static/favicon.ico', ico(tab(DUSK, false), [16, 32, 48]));
write('static/badge.png', png(svg(mark({ ...DUSK, open: true, ornament: 'none' }, 96, 2.1)), 96));
write('static/icon-192.png', png(icon(DUSK, 22), 192));
write('static/icon-512.png', png(icon(DUSK, 22), 512));
write('static/icon-maskable-512.png', png(icon(DUSK, 0, 25), 512));
write('static/apple-touch-icon.png', png(icon(DUSK), 180));
