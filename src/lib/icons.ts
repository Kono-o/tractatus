/**
 * What the app looks like on a home screen, which everyone puts together themselves: an eye, its colour,
 * what it lies on and what is around it. The same shapes are drawn here on the page and, by
 * scripts/icons.ts, for Android, which has an entry in its launcher for every icon there can be.
 */
import { IRIS, LASHES, LID, SHUT, UNDER } from './eye';

/** `deep` is what it is on paper, where it would be too pale. */
export const INKS = [
	{ id: 'white', name: 'White', hex: '#ffffff' },
	{ id: 'black', name: 'Black', hex: '#1d1a17' },
	{ id: 'gold', name: 'Gold', hex: '#e9c98c', deep: '#a8731a' },
	{ id: 'rose', name: 'Rose', hex: '#ff8fb0', deep: '#d8326b' }
] as const;
export const STYLES = [
	{ id: 'glow', name: 'Glow' },
	{ id: 'plain', name: 'Plain' },
	{ id: 'marble', name: 'Marble' },
	{ id: 'cloth', name: 'Cloth' }
] as const;
/** `hex` is the plain one, and what stands for the colour where it is chosen. */
export const COLOURS = [
	{ id: 'night', name: 'Black', hex: '#000000' },
	{ id: 'day', name: 'Paper', hex: '#fbfaf7' },
	{ id: 'violet', name: 'Violet', hex: '#5a32cf' },
	{ id: 'blue', name: 'Blue', hex: '#0f4fd0' },
	{ id: 'green', name: 'Green', hex: '#0b6a47' },
	{ id: 'amber', name: 'Amber', hex: '#c9620c' },
	{ id: 'red', name: 'Red', hex: '#a81228' },
	{ id: 'pink', name: 'Pink', hex: '#c92f6e' }
] as const;
export const ORNAMENTS = [
	{ id: 'none', name: 'None' },
	{ id: 'ring', name: 'Ring' },
	{ id: 'rays', name: 'Rays' },
	{ id: 'stars', name: 'Stars' },
	{ id: 'frame', name: 'Frame' }
] as const;

type Id<T extends readonly { id: string }[]> = T[number]['id'];
export type Ink = Id<typeof INKS>;
export type Ground = `${Id<typeof STYLES>}_${Id<typeof COLOURS>}`;
export interface Look {
	open: boolean;
	ink: Ink;
	style: Id<typeof STYLES>;
	colour: Id<typeof COLOURS>;
	ornament: Id<typeof ORNAMENTS>;
}
/** One for each theme. */
export type Icons = Record<'dark' | 'light', Look>;

export const DUSK: Look = { open: false, ink: 'white', style: 'glow', colour: 'night', ornament: 'none' };
export const DAWN: Look = { open: true, ink: 'black', style: 'glow', colour: 'day', ornament: 'none' };

const pale = (colour: Look['colour']) => colour === 'day';
/** Whether an eye of that colour can be seen on it. Glow is black behind the eye, whatever its colour. */
function shows(ink: Ink, { style, colour }: Pick<Look, 'style' | 'colour'>): boolean {
	if (pale(colour)) return ink !== 'white';
	const [warm, lit] = [['amber', 'red', 'pink'].includes(colour), style !== 'glow'];
	if (ink === 'black') return lit && colour !== 'night' && (style === 'marble' || colour === 'amber' || colour === 'pink');
	if (ink === 'rose') return !(lit && warm);
	return !(ink === 'gold' && lit && colour === 'amber');
}
export const inksOn = (look: Pick<Look, 'style' | 'colour'>) => INKS.filter(({ id }) => shows(id, look));
/** The same with an eye that can be seen. */
export const seen = (look: Look): Look => (shows(look.ink, look) ? look : { ...look, ink: pale(look.colour) ? 'black' : 'white' });

/* ── The days that are kept ─────────────────────────────────────────────── */

type Days = (year: number) => [month: number, day: number, days: number] | undefined;
const moving = (table: Record<number, [number, number]>, before: number, days: number): Days => (year) => table[year] && [table[year][0], table[year][1] - before, days];
/** Western Easter, by Butcher's rule. */
function easter(year: number): [number, number] {
	const [a, b, c] = [year % 19, Math.floor(year / 100), year % 100];
	const h = (19 * a + b - Math.floor(b / 4) - Math.floor((b - Math.floor((b + 8) / 25) + 1) / 3) + 15) % 30;
	const l = (32 + 2 * (b % 4) + 2 * Math.floor(c / 4) - h - (c % 4)) % 7;
	const m = Math.floor((a + 11 * h + 22 * l) / 451);
	const n = h + l - 7 * m + 114;
	return [Math.floor(n / 31), (n % 31) + 1];
}
/** When the icon is dressed for something, and in what. Where two meet, the first has it. */
export const EVENTS = [
	{ id: 'newyear', name: 'New Year', days: (() => [12, 31, 3]) as Days },
	{ id: 'christmas', name: 'Christmas', days: (() => [12, 18, 9]) as Days },
	{ id: 'diwali', name: 'Diwali', days: moving({ 2027: [10, 29], 2028: [10, 17], 2029: [11, 5], 2030: [10, 26], 2031: [11, 14], 2032: [11, 2] }, 1, 3) },
	{ id: 'halloween', name: 'Halloween', days: (() => [10, 25, 7]) as Days },
	{ id: 'lunar', name: 'Lunar New Year', days: moving({ 2027: [2, 6], 2028: [1, 26], 2029: [2, 13], 2030: [2, 3], 2031: [1, 23], 2032: [2, 11], 2033: [1, 31] }, 1, 2) },
	{ id: 'valentine', name: 'Valentine’s Day', days: (() => [2, 13, 2]) as Days },
	{ id: 'eid', name: 'Eid', days: moving({ 2027: [3, 9], 2028: [2, 26], 2029: [2, 14], 2030: [2, 4], 2031: [1, 24], 2032: [1, 14], 2033: [1, 2] }, 0, 3) },
	{ id: 'easter', name: 'Easter', days: ((year) => [easter(year)[0], easter(year)[1] - 2, 4]) as Days }
] as const;
export type EventId = Id<typeof EVENTS>;

/** What is kept on that day, as the reader's own clock has it. */
export function eventOn(at: Date): EventId | null {
	for (const { id, days } of EVENTS)
		for (const year of [at.getFullYear() - 1, at.getFullYear()]) {
			const found = days(year);
			if (found && at >= new Date(year, found[0] - 1, found[1]) && at < new Date(year, found[0] - 1, found[1] + found[2])) return id;
		}
	return null;
}

/* ── Names ──────────────────────────────────────────────────────────────── */

const groundOf = ({ style, colour }: Look): Ground => `${style}_${colour}`;
export function inkOf(ink: Ink, colour: Look['colour']): string {
	const found = INKS.find(({ id }) => id === ink)!;
	return pale(colour) && 'deep' in found ? found.deep : found.hex;
}

/** The eye and what is around it. On such a day the ornament gives way, and the eye is black or white. */
const markOf = ({ open, ink, colour, ornament }: Look, event: EventId | null) => `${open ? 'open' : 'shut'}_${event ? (pale(colour) ? 'black' : 'white') : pale(colour) && ink !== 'black' ? `deep${ink}` : ink}_${event ?? ornament}`;
/** By this name Android knows an icon: the end of an entry in its launcher. */
export const iconId = (look: Look, event: EventId | null = null): string => `${markOf(look, event)}_${groundOf(look)}`;

/** Which icon is worn from when on, for a year: Android changes it by itself, also while the app is shut. */
export function planOf(look: Look, holidays: boolean, now = new Date()): { at: number; icon: string }[] {
	const plan: { at: number; icon: string }[] = [];
	for (let day = 0; day <= (holidays ? 366 : 0); day++) {
		const at = new Date(now.getFullYear(), now.getMonth(), now.getDate() + day);
		const icon = iconId(look, holidays ? eventOn(at) : null);
		if (icon !== plan.at(-1)?.icon) plan.push({ at: at.getTime(), icon });
	}
	return plan;
}

/** Every icon there can be: on each of these grounds, each of these marks. */
export function everyIcon(): { grounds: Ground[]; marks: string[] }[] {
	const groups = new Map<string, { grounds: Ground[]; marks: string[] }>();
	for (const { id: style } of STYLES)
		for (const { id: colour } of COLOURS) {
			const marks: string[] = [];
			for (const open of [false, true]) {
				for (const { id: ink } of inksOn({ style, colour })) for (const { id: ornament } of ORNAMENTS) marks.push(markOf({ open, ink, style, colour, ornament }, null));
				for (const { id } of EVENTS) marks.push(markOf({ ...DUSK, open, colour }, id));
			}
			const key = marks.join();
			if (!groups.has(key)) groups.set(key, { grounds: [], marks });
			groups.get(key)!.grounds.push(`${style}_${colour}`);
		}
	return [...groups.values()];
}

/* ── What was kept before ───────────────────────────────────────────────── */

/** Until 2.5 there were twenty to choose from. The closest there is now, for each. */
const FORMER: Record<string, Partial<Look>> = {
	dark: {},
	midnight: { colour: 'violet' },
	tide: { colour: 'blue' },
	moss: { colour: 'green' },
	ember: { colour: 'red' },
	light: DAWN,
	sand: DAWN,
	lilac: DAWN,
	paper: { ...DAWN, style: 'plain' },
	ink: { style: 'plain' },
	violet: { style: 'marble', colour: 'violet' },
	cobalt: { style: 'marble', colour: 'blue' },
	jade: { style: 'marble', colour: 'green' },
	peony: { style: 'marble', colour: 'pink' },
	coral: { style: 'marble', colour: 'red' },
	amber: { style: 'marble', colour: 'amber' },
	oxblood: { style: 'cloth', colour: 'red', ink: 'gold', ornament: 'ring' },
	bottle: { style: 'cloth', colour: 'green', ink: 'gold', ornament: 'rays' },
	prussian: { style: 'cloth', colour: 'blue', ornament: 'stars' },
	vellum: { ...DAWN, style: 'cloth', ornament: 'frame' }
};
/** The entries in the launcher they had, which stay: whoever has one on would find it gone otherwise. */
export const formerly = (): { id: string; look: Look }[] => Object.entries(FORMER).map(([id, look]) => ({ id, look: { ...DUSK, ...look } }));

const has = (list: readonly { id: string }[], id: unknown) => list.some((one) => one.id === id);
function lookFrom(kept: unknown): Look | null {
	if (typeof kept === 'string') return Object.hasOwn(FORMER, kept) ? { ...DUSK, ...FORMER[kept] } : null;
	if (typeof kept !== 'object' || !kept) return null;
	const { open, ink, style, colour, ornament } = kept as Look;
	return has(INKS, ink) && has(STYLES, style) && has(COLOURS, colour) && has(ORNAMENTS, ornament) ? seen({ open: open === true, ink, style, colour, ornament }) : null;
}
/** What each theme has until its reader puts together something else. */
export const OWN: Icons = { dark: DUSK, light: DAWN };
/**
 * Out of what was kept. Until 2.2 that was one for both, or `match` for Dusk by night and Dawn by day.
 * Until 2.8 Dusk was what the light theme had too, and was written down with every other setting: it
 * only counts as a choice when it was `picked`.
 */
export function iconsFrom({ icon, icons, picked }: { icon?: unknown; icons?: Partial<Record<keyof Icons, unknown>> | null; picked?: unknown }): Icons {
	const both = lookFrom(icon);
	const light = lookFrom(icons?.light) ?? both ?? DAWN;
	return { dark: lookFrom(icons?.dark) ?? both ?? DUSK, light: picked !== true && iconId(light) === iconId(DUSK) ? DAWN : light };
}

/** Any of them, for whoever leaves it to chance. */
export function anyLook(): Look {
	const one = <T,>(list: readonly T[]) => list[Math.floor(Math.random() * list.length)];
	const ground = { style: one(STYLES).id, colour: one(COLOURS).id };
	return { ...ground, open: Math.random() < 0.5, ink: one(inksOn(ground)).id, ornament: one(ORNAMENTS).id };
}

/* ── How it is drawn ────────────────────────────────────────────────────── */

/** On a square of 100, as both SVG and Android can draw it: a path with a line, or filled. */
export interface Shape {
	d: string;
	line?: string;
	width?: number;
	fill?: string;
}
/** How wide the eye is, of those 100. */
export const EYE = 28;
/** Where the eye of src/lib/eye.ts, on its square of 24, goes on this one. Shut, its own middle is a little low. */
export const eyeAt = (open: boolean, size = EYE) => ({ scale: size / 21.7, x: 50 - (12 * size) / 21.7, y: 50 - ((open ? 12 : 12.7) * size) / 21.7 });
export const eyePaths = (open: boolean): string[] => (open ? [LID + UNDER, dot(12, 12, IRIS)] : [SHUT, ...LASHES.map((lash) => lash.replace(/ (\S+ \S+)$/, 'L$1'))]);

const at = (n: number) => +n.toFixed(2);
const dot = (x: number, y: number, r: number) => `M${at(x - r)} ${at(y)}a${r} ${r} 0 1 0 ${at(r * 2)} 0a${r} ${r} 0 1 0 ${at(-r * 2)} 0z`;
const around = <T,>(count: number, draw: (turn: number, i: number) => T): T[] => Array.from({ length: count }, (_, i) => draw((i / count) * 2 * Math.PI, i));
/** So far from the middle, in that direction. Straight up is 0. */
const out = (turn: number, r: number) => `${at(50 + r * Math.sin(turn))} ${at(50 - r * Math.cos(turn))}`;
const ray = (turn: number, from: number, to: number) => `M${out(turn, from)}L${out(turn, to)}`;
const star = (x: number, y: number, r: number) => `M${at(x)} ${at(y - r)}l${at(r * 0.28)} ${at(r * 0.72)} ${at(r * 0.72)} ${at(r * 0.28)} ${at(-r * 0.72)} ${at(r * 0.28)} ${at(-r * 0.28)} ${at(r * 0.72)} ${at(-r * 0.28)} ${at(-r * 0.72)} ${at(-r * 0.72)} ${at(-r * 0.28)} ${at(r * 0.72)} ${at(-r * 0.28)}z`;
const heart = (x: number, y: number, r: number) => `M${at(x)} ${at(y + r * 0.9)}c${at(-r * 1.5)} ${at(-r)} ${at(-r * 1.1)} ${at(-r * 2)} ${at(-r * 0.5)} ${at(-r * 1.9)}c${at(r * 0.3)} 0 ${at(r * 0.45)} ${at(r * 0.25)} ${at(r * 0.5)} ${at(r * 0.45)}c${at(r * 0.05)} ${at(-r * 0.2)} ${at(r * 0.2)} ${at(-r * 0.45)} ${at(r * 0.5)} ${at(-r * 0.45)}c${at(r * 0.6)} ${at(-r * 0.1)} ${at(r)} ${at(r * 0.9)} ${at(-r * 0.5)} ${at(r * 1.9)}z`;
const square = (turn: number, r: number) => `M${out(turn, r)}L${out(turn + Math.PI / 2, r)}L${out(turn + Math.PI, r)}L${out(turn - Math.PI / 2, r)}z`;

const ORNAMENT: Record<Look['ornament'], (ink: string) => Shape[]> = {
	none: () => [],
	ring: (line) => [{ d: dot(50, 50, 31), line, width: 1 }, { d: dot(50, 50, 28.4), line, width: 0.45 }],
	rays: (line) => [{ d: around(32, (turn, i) => ray(turn, i % 2 ? 24 : 22.5, i % 2 ? 29.5 : 34)).join(''), line, width: 0.95 }],
	stars: (ink) => [{ d: around(8, (turn) => star(50 + 31 * Math.sin(turn), 50 - 31 * Math.cos(turn), 3.7)).join(''), fill: ink }, { d: dot(50, 50, 24.6), line: ink, width: 0.7 }],
	frame: (line) => [{ d: square(Math.PI / 4, 30) + square(0, 30), line, width: 0.85 }, { d: dot(50, 50, 33.6), line, width: 0.45 }]
};

const [RED, SNOW, FROST, GOLD, FLAME, CLAY] = ['#e5262f', '#ffffff', '#a9bccf', '#f3c14b', '#ff9a2e', '#c4552d'];
/** What each day puts on it: under the eye and over it. `bright` is for a dark ground. */
const DRESS: Record<EventId, (bright: boolean, open: boolean) => { under?: Shape[]; over?: Shape[] }> = {
	christmas: (bright, open) => {
		const [snow, up] = [bright ? SNOW : FROST, open ? 0 : -4.6];
		const p = (x: number, y: number) => `${x} ${at(y + up)}`;
		return {
			under: [{ d: [[24, 34, 1.5], [33, 22, 1.1], [77, 47, 1.4], [81, 63, 1], [70, 74, 1.5], [54, 80, 1.1], [35, 73, 1.4], [20, 55, 1.1], [24, 68, 0.9], [44, 67, 0.8]].map(([x, y, r]) => dot(x, y, r)).join(''), fill: snow }],
			over: [
				{ d: `M${p(37.6, 38)}C${p(39.4, 27.4)} ${p(46.4, 20)} ${p(55, 20.4)}C${p(62.4, 20.8)} ${p(67.6, 25.2)} ${p(69.6, 32.4)}C${p(66, 29.6)} ${p(62.6, 29.6)} ${p(60.4, 31.4)}C${p(61.6, 33.4)} ${p(62.2, 35.6)} ${p(62.4, 38)}z`, fill: RED },
				{ d: `M${p(37.2, 39.2)}C${p(45, 34.8)} ${p(55, 34.8)} ${p(62.8, 39.2)}`, line: bright ? SNOW : '#c3d0de', width: 5.4 },
				{ d: dot(70, 34.4 + up, 3.7), fill: bright ? SNOW : '#c3d0de' }
			]
		};
	},
	newyear: (bright) => ({
		under: [
			[29, 28, 10.5, GOLD, 12],
			[70, 25, 8.5, '#ff6f91', 10],
			[73, 71, 9, bright ? '#6fd3ff' : '#2a9fd6', 10],
			[29, 73, 7.5, '#a98bff', 10]
		].map(([x, y, r, line, count]) => ({ d: around(count as number, (turn, i) => `M${at(+x + +r * 0.36 * Math.sin(turn))} ${at(+y - +r * 0.36 * Math.cos(turn))}L${at(+x + +r * (i % 2 ? 0.78 : 1) * Math.sin(turn))} ${at(+y - +r * (i % 2 ? 0.78 : 1) * Math.cos(turn))}`).join(''), line: line as string, width: 1.5 }))
	}),
	halloween: () => ({
		under: [
			{ d: dot(50, 50, 24), fill: '#ff9333' },
			...[[33, 33, 1], [69, 38, 0.85], [60, 67, 0.75]].map(([x, y, s]) => {
				const p = (dx: number, dy: number) => `${at(x + dx * s)} ${at(y + dy * s)}`;
				return { d: `M${p(0, 3.4)}C${p(-1.4, 1)} ${p(-3.4, 0.8)} ${p(-4.6, 2.6)}C${p(-5.4, 0.6)} ${p(-7.6, 0.6)} ${p(-9.4, 1.8)}C${p(-8.6, -1.8)} ${p(-5.6, -3.6)} ${p(-2, -2.6)}L${p(-1.7, -4)}L${p(-0.6, -3)}L${p(0.6, -3)}L${p(1.7, -4)}L${p(2, -2.6)}C${p(5.6, -3.6)} ${p(8.6, -1.8)} ${p(9.4, 1.8)}C${p(7.6, 0.6)} ${p(5.4, 0.6)} ${p(4.6, 2.6)}C${p(3.4, 0.8)} ${p(1.4, 1)} ${p(0, 3.4)}z`, fill: '#2a1238' };
			})
		]
	}),
	valentine: () => ({ under: [{ d: [[50, 28.5, 6.4], [31, 34, 3.8], [69, 34, 3.8], [22.5, 47, 2.4], [77.5, 47, 2.4]].map(([x, y, r]) => heart(x, y, r)).join(''), fill: '#ff5a7d' }] }),
	lunar: () => ({
		under: [[20.5, 38], [79.5, 38]].flatMap(([x, y]) => [
			{ d: `M${x} -25V${y - 7}M${x} ${y + 7}V${y + 16}`, line: GOLD, width: 0.9 },
			{ d: `M${x} ${y - 6.4}c5 0 8 2.8 8 6.4s-3 6.4 -8 6.4s-8 -2.8 -8 -6.4s3 -6.4 8 -6.4z`, fill: RED },
			{ d: `M${x} ${y - 6}c-4.4 3 -4.4 9 0 12M${x} ${y - 6}c4.4 3 4.4 9 0 12M${x - 3.4} ${y - 7}h6.8M${x - 3.4} ${y + 7}h6.8`, line: GOLD, width: 1 }
		])
	}),
	eid: (bright) => ({
		under: [
			{ d: 'M57.8 33.6A11.6 11.6 0 1 1 53.6 13.4A9.4 9.4 0 1 0 57.8 33.6z', fill: bright ? GOLD : '#d99a1c' },
			{ d: star(59.4, 21.8, 4.6) + star(30, 33, 2.2) + star(73, 34, 2.6), fill: bright ? GOLD : '#d99a1c' }
		]
	}),
	diwali: (bright) => ({
		under: [[50, 70, 1.15], [29.5, 63.5, 0.8], [70.5, 63.5, 0.8]].flatMap(([x, y, s]) => [
			{ d: `M${at(x)} ${at(y - 9 * s)}c${at(3.6 * s)} ${at(4 * s)} ${at(3.4 * s)} ${at(8 * s)} 0 ${at(8.6 * s)}c${at(-3.4 * s)} ${at(-0.6 * s)} ${at(-3.6 * s)} ${at(-4.6 * s)} 0 ${at(-8.6 * s)}z`, fill: bright ? '#ffc648' : FLAME },
			{ d: `M${at(x - 9 * s)} ${at(y)}h${at(18 * s)}c${at(-1.6 * s)} ${at(5 * s)} ${at(-4.8 * s)} ${at(7.4 * s)} ${at(-9 * s)} ${at(7.4 * s)}s${at(-7.4 * s)} ${at(-2.4 * s)} ${at(-9 * s)} ${at(-7.4 * s)}z`, fill: CLAY }
		]).concat([{ d: star(50, 27, 4) + star(33, 33, 2.4) + star(67, 33, 2.4), fill: bright ? GOLD : '#d99a1c' }])
	}),
	easter: (bright) => {
		const fur = bright ? '#ffffff' : '#d8c6b4';
		return {
			under: [
				{ d: 'M43.4 40C36 33.6 33.6 21 37.4 16.6C42 14.4 48 26 48.2 38.6zM56.6 40C64 33.6 66.4 21 62.6 16.6C58 14.4 52 26 51.8 38.6z', fill: fur },
				{ d: 'M43.8 35.4C39.8 30.6 38 23.6 39 20.6C41.6 21.8 44.8 29 45.4 35.2zM56.2 35.4C60.2 30.6 62 23.6 61 20.6C58.4 21.8 55.2 29 54.6 35.2z', fill: '#ff9dba' },
				...[[29, 68, '#a98bff'], [43, 74, '#ffc648'], [57, 74, '#57c98a'], [71, 68, '#5cb8ff']].map(([x, y, fill]) => ({ d: `M${x} ${+y - 6}c3 0 4.8 3.8 4.8 6.6s-2 4.8 -4.8 4.8s-4.8 -2 -4.8 -4.8s1.8 -6.6 4.8 -6.6z`, fill: fill as string }))
			]
		};
	}
};

/** All of it but the ground: what is under the eye, the eye's colour, and what is over it. */
export function artOf(look: Look, event: EventId | null = null): { ink: string; under: Shape[]; over: Shape[] } {
	const bright = !pale(look.colour);
	const ink = event === 'halloween' ? '#2a1238' : inkOf(event ? (bright ? 'white' : 'black') : look.ink, look.colour);
	if (event) return { ink, under: [], over: [], ...DRESS[event](bright, look.open) };
	return { ink, under: ORNAMENT[look.ornament](ink), over: [] };
}
