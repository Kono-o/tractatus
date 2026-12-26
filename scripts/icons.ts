/**
 * Draws every icon of the app from the eye in src/lib/eye.ts, a small one in the middle of a colour:
 * the light the app stands in, a marbled sheet, or stamped cloth. Which there are is in src/lib/icons.ts.
 *
 *   node scripts/icons.ts        # writes static/, android/app/src/main/res/ and the launcher's entries in the manifest
 */
import { mkdirSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { Resvg } from '@resvg/resvg-js';
import jpeg from 'jpeg-js';
import { ICONS, type IconId } from '../src/lib/icons.ts';
import type { Mood } from '../src/lib/light.ts';
import { LASHES, IRIS, LID, MOODS, SHUT, STROKE, UNDER, address, eye, grain, light, sheetOf } from './brand.ts';

const root = new URL('../', import.meta.url);
const [res, manifest] = ['android/app/src/main/res/', 'android/app/src/main/AndroidManifest.xml'];

/*
 * An icon is drawn on a square of 100. Android cuts its own shape out of a larger one and moves what is
 * in it about, so every ground goes on for SPARE beyond each edge.
 */
const SPARE = 25;
/** How wide the eye is, of those 100. In a browser's tab the whole icon is sixteen dots across, so there it is a little more. */
const [EYE, TAB_EYE] = [28, 40];

const [WHITE, INK, GILT, SILVER, MADDER] = ['#fff', '#1d1a17', '#e9c98c', '#d5deea', '#7d2a1e'];
interface Look {
	open?: boolean;
	ink: string;
	/** What it lies on, all the way out. */
	ground: string;
}

const flat = (colour: string) => `<path fill="${colour}" d="M-${SPARE} -${SPARE}h150v150h-150z"/>`;
const spread = (href: string) => `<image href="${href}" x="-${SPARE}" y="-${SPARE}" width="150" height="150" preserveAspectRatio="none"/>`;
const grained = (opacity: number) =>
	`<pattern id="grain" width="25" height="25" patternUnits="userSpaceOnUse"><image href="${grain}" width="25" height="25"/></pattern><path fill="url(#grain)" opacity="${opacity}" style="mix-blend-mode:overlay" d="M-${SPARE} -${SPARE}h150v150h-150z"/>`;

const fall = (paper: boolean, mood?: Mood) => spread(light(paper, 13, { w: 240, h: 240, centre: 0.6, spread: 1.25, reach: paper ? 0.7 : 0.62, mood, spare: SPARE / 100 }));
const night = (mood?: Mood): Look => ({ ink: WHITE, ground: `${flat('#000')}${fall(false, mood)}${grained(0.24)}` });
const day = (mood?: Mood): Look => ({ open: true, ink: INK, ground: `${flat('#fbfaf7')}${fall(true, mood)}${grained(0.14)}` });

/** A sheet as in src/lib/marble.ts: its shade, its field, its light, a second colour and a warm one. The seeds are ones with a dark fold behind the eye. */
const marbled = (seed: string, mood: Mood): Look => {
	const { data, width, height } = sheetOf(seed, 480, 480, { mood, dense: 4.4 });
	return { ink: WHITE, ground: spread(address(data, width, height, 95)) };
};

/** The weave of a binding, and what is stamped on it around the eye. */
const bound = (cloth: string, ink: string, stamp: string, shade = '#000'): Look => ({
	ink,
	ground: `${flat(cloth)}
<pattern id="weave" width="1.6" height="1.6" patternUnits="userSpaceOnUse"><path d="M0 .4h1.6" stroke="#fff" stroke-opacity=".09" stroke-width=".5"/><path d="M.4 0v1.6" stroke="#000" stroke-opacity=".16" stroke-width=".5"/></pattern><path fill="url(#weave)" d="M-${SPARE} -${SPARE}h150v150h-150z"/>
<radialGradient id="lit" cx=".5" cy=".28" r=".75"><stop stop-color="#fff" stop-opacity=".2"/><stop offset=".5" stop-color="#fff" stop-opacity=".03"/><stop offset="1" stop-color="${shade}" stop-opacity=".34"/></radialGradient><path fill="url(#lit)" d="M-${SPARE} -${SPARE}h150v150h-150z"/>
<g fill="none" stroke="${ink}" stroke-linecap="round">${stamp}</g>`
});
const ring = (r: number, width: number, more = '') => `<circle cx="50" cy="50" r="${r}" stroke-width="${width}" ${more}/>`;
const around = (count: number, draw: (i: number) => string) => Array.from({ length: count }, (_, i) => `<g transform="rotate(${((360 / count) * i).toFixed(2)} 50 50)">${draw(i)}</g>`).join('');

const LOOKS: Record<IconId, () => Look> = {
	dark: () => night(),
	midnight: () => night(['#150f58', '#3f2fd0', '#8b5cf0', '#c58cf5', '#f0a8d8']),
	tide: () => night(['#04264f', '#0a5fc0', '#16a0c4', '#5fd6c0', '#c8f0b0']),
	moss: () => night(['#03301f', '#0b7a45', '#3fae52', '#a8cf4a', '#f0d860']),
	ember: () => night(['#4a0716', '#b0142c', '#ee4a24', '#f88a2c', '#ffc860']),
	light: () => day(),
	sand: () => day(MOODS.diary),
	lilac: () => day(['#4a2fc0', '#7a5cf0', '#b79af5', '#e0a6ea', '#f5a8c4']),
	paper: () => ({ open: true, ink: INK, ground: flat('#fbfaf7') }),
	ink: () => ({ ink: WHITE, ground: flat('#000') }),
	violet: () => marbled('kripke', ['#4f22c4', '#8b4df2', '#d9a8ff', '#ff8fc6', '#ff9b52']),
	cobalt: () => marbled('zeno', ['#0532cf', '#0a63ff', '#6fbcff', '#b9a0ff', '#ffb06e']),
	jade: () => marbled('foot', ['#00484a', '#008a5e', '#4fd69a', '#a8e07a', '#ffd070']),
	peony: () => marbled('stirner', ['#a3146a', '#ee3f7c', '#ff9dba', '#d3a0ff', '#ffb765']),
	coral: () => marbled('russell', ['#9a2fd6', '#f2602a', '#ffa36b', '#f58ad8', '#ffd08a']),
	amber: () => marbled('hobbes', ['#c22a10', '#f56a10', '#ffa94d', '#ff7f7f', '#ffd98a']),
	oxblood: () => bound('#7a1420', GILT, `${ring(31, 0.9)}${ring(28.6, 0.4)}${around(24, () => '<path d="M50 23.6v-2.2" stroke-width=".7"/>')}`),
	bottle: () => bound('#0f4a30', GILT, around(32, (i) => `<path d="M50 ${i % 2 ? 26 : 28}V${i % 2 ? 20.5 : 16}" stroke-width=".9"/>`)),
	prussian: () => bound('#123a66', SILVER, `${ring(26, 0.8)}${around(8, () => '<path d="M50 15.2l1 2.6 2.6 1-2.6 1-1 2.6-1-2.6-2.6-1 2.6-1z" stroke="none" fill="#d5deea"/>')}`),
	vellum: () => ({ ...bound('#f3e8d0', MADDER, `${[0, 45].map((turn) => `<path d="M29 29h42v42h-42z" stroke-width=".8" stroke-linejoin="round" transform="rotate(${turn} 50 50)"/>`).join('')}${ring(33.4, 0.4)}`, '#b06a1c'), open: true })
};

/** The eye in the middle of the square, so wide. Shut, its own middle is a little low. */
const mark = ({ open = false, ink }: Look, size: number) => `<g stroke="${ink}" transform="translate(50 50) scale(${(size / 21.7).toFixed(4)}) translate(-12 ${open ? -12 : -12.7})">${eye(open)}</g>`;
const svg = (body: string, corner = 0) =>
	`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100">${corner ? `<clipPath id="c"><rect width="100" height="100" rx="${corner}"/></clipPath><g clip-path="url(#c)">${body}</g>` : body}</svg>`;
const whole = (body: string) => `<svg xmlns="http://www.w3.org/2000/svg" viewBox="-${SPARE} -${SPARE} 150 150">${body}</svg>`;
const icon = (look: Look, corner = 0, size = EYE) => svg(look.ground + mark(look, size), corner);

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

/** The eye as Android draws it, so wide on a square of `side`. */
function vector(look: Look, size: number, side: number): string {
	const scale = (size / 21.7).toFixed(4);
	const paths = look.open ? [LID + UNDER, `M${12 - IRIS} 12a${IRIS} ${IRIS} 0 1 0 ${IRIS * 2} 0a${IRIS} ${IRIS} 0 1 0 -${IRIS * 2} 0z`] : [SHUT, ...LASHES.map((lash) => lash.replace(/ (\S+ \S+)$/, 'L$1'))];
	return `<?xml version="1.0" encoding="utf-8"?>
<!-- Drawn by scripts/icons.ts. -->
<vector xmlns:android="http://schemas.android.com/apk/res/android" android:width="108dp" android:height="108dp" android:viewportWidth="${side}" android:viewportHeight="${side}">
    <group android:scaleX="${scale}" android:scaleY="${scale}" android:translateX="${(side / 2 - 12 * +scale).toFixed(3)}" android:translateY="${(side / 2 - (look.open ? 12 : 12.7) * +scale).toFixed(3)}">
${paths.map((d) => `        <path android:pathData="${d}" android:strokeColor="${look.ink}" android:strokeWidth="${STROKE}" android:strokeLineCap="round" android:strokeLineJoin="round"/>`).join('\n')}
    </group>
</vector>
`;
}

/* ── Android ────────────────────────────────────────────────────────────── */

for (const folder of readdirSync(new URL(res, root)).filter((name) => /^(mipmap|drawable)/.test(name)))
	for (const file of readdirSync(new URL(`${res}${folder}`, root))) if (file.startsWith('ic_launcher')) rmSync(new URL(`${res}${folder}/${file}`, root));

const looks = ICONS.map(({ id }) => ({ id, look: LOOKS[id]() }));
const eyes = new Map<string, string>();
for (const { id, look } of looks) {
	const drawn = vector(look, EYE, 150);
	if (!eyes.has(drawn)) {
		eyes.set(drawn, `ic_launcher_eye_${eyes.size + 1}`);
		write(`${res}drawable/${eyes.get(drawn)}.xml`, drawn);
	}
	write(`${res}drawable-nodpi/ic_launcher_${id}.jpg`, jpg(whole(look.ground), 432, 86));
	write(
		`${res}mipmap-anydpi-v26/ic_launcher_${id}.xml`,
		`<?xml version="1.0" encoding="utf-8"?>
<adaptive-icon xmlns:android="http://schemas.android.com/apk/res/android">
    <background android:drawable="@drawable/ic_launcher_${id}"/>
    <foreground android:drawable="@drawable/${eyes.get(drawn)}"/>
    <monochrome android:drawable="@drawable/${eyes.get(drawn)}"/>
</adaptive-icon>
`
	);
	// Android 7 takes it as it is. Few have that, so it is not worth a megabyte of sharper ones.
	write(`${res}mipmap-xhdpi/ic_launcher_${id}.png`, png(icon(look, 22), 96));
	// And for the page on which one is chosen.
	write(`static/icons/${id}.jpg`, jpg(icon(look), 168));
}
/** On the phone's own screen while the app starts. The page begins with the same, as large: see Boot.svelte. */
write(`${res}drawable/splash_eye.xml`, vector({ ink: WHITE, ground: '' }, 43, 100));

/** The first two entries are written out by hand, since phones know them by their old names. */
const entries = ICONS.slice().filter(({ id }) => id !== 'dark' && id !== 'light').map(
	({ id }) => `        <activity-alias
            android:name=".Icon${id[0].toUpperCase()}${id.slice(1)}"
            android:enabled="false"
            android:exported="true"
            android:icon="@mipmap/ic_launcher_${id}"
            android:label="@string/app_name"
            android:targetActivity=".EntryActivity">

            <intent-filter>
                <action android:name="android.intent.action.MAIN" />
                <category android:name="android.intent.category.LAUNCHER" />
            </intent-filter>

        </activity-alias>
`
);
const [from, to] = ['        <!-- From here on by scripts/icons.ts. -->\n', '        <!-- To here. -->\n'];
const before = readFileSync(new URL(manifest, root), 'utf8');
if (!before.includes(from) || !before.includes(to)) throw new Error('The manifest has no place for the other icons.');
write(manifest, before.slice(0, before.indexOf(from) + from.length) + '\n' + entries.join('\n') + '\n' + before.slice(before.indexOf(to)));

/* ── The website ────────────────────────────────────────────────────────── */

const [dusk, dawn] = [LOOKS.dark(), LOOKS.light()];
/** The same in a browser's tab, where the grain would only be dirt, and so small an eye needs a thicker line to be seen. */
const tab = (look: Look, paper: boolean) => svg(`${flat(paper ? '#fbfaf7' : '#000')}<image href="${light(paper, 13, { w: 48, h: 48, centre: 0.6, spread: 1.25, reach: paper ? 0.7 : 0.62 })}" width="100" height="100" preserveAspectRatio="none"/>${mark(look, TAB_EYE).replace(`stroke-width="${STROKE}"`, 'stroke-width="2.5"')}`, 22);
write('static/tab-dark.svg', tab(dusk, false) + '\n');
write('static/tab-light.svg', tab(dawn, true) + '\n');
write('static/favicon.ico', ico(tab(dusk, false), [16, 32, 48]));
write('static/icon-192.png', png(icon(dusk, 22), 192));
write('static/icon-512.png', png(icon(dusk, 22), 512));
write('static/icon-maskable-512.png', png(icon(dusk, 0, 25), 512));
write('static/apple-touch-icon.png', png(icon(dusk), 180));
