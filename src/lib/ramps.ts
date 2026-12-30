import { onTheWay } from './dye';
import { MOODS, hsl, type Mood } from './light';

/** A colour and its place in the light, from 0 where that dies away into the page to 1 where it is hottest. */
export interface Stop {
	at: number;
	hex: string;
}
/** In the order of their places. */
export type Ramp = readonly Stop[];

/** The light is made of five colours, so more points than that would be lost in it. */
export const [FEWEST, MOST] = [2, 5];

/** Two points closer than this could not be told apart, or got hold of. */
export const GAP = 0.06;

export const evenly = (mood: readonly string[]): Ramp => mood.map((hex, i) => ({ at: i / (mood.length - 1), hex }));

/** What to choose from, some of them by the names of the app's icons in the same colours. */
export const RAMPS = [
	{ id: 'dusk', name: 'Dusk', ramp: evenly(MOODS.dusk) },
	// What Dusk was at first.
	{ id: 'sunset', name: 'Sunset', ramp: evenly(['#101a9c', '#2450e0', '#9a5fd0', '#ee6f6a', '#f08a3c']) },
	{ id: 'midnight', name: 'Midnight', ramp: evenly(['#150f58', '#3f2fd0', '#8b5cf0', '#c58cf5', '#f0a8d8']) },
	{ id: 'lilac', name: 'Lilac', ramp: evenly(['#4a2fc0', '#7a5cf0', '#b79af5', '#e0a6ea', '#f5a8c4']) },
	{ id: 'nebula', name: 'Nebula', ramp: evenly(['#062c50', '#1a62b0', '#9a3ccc', '#ff5a9a', '#ffb47a']) },
	{ id: 'peony', name: 'Peony', ramp: evenly(['#5c0f5e', '#c01f74', '#f4588c', '#ff9aa8', '#ffc49a']) },
	{ id: 'ember', name: 'Ember', ramp: evenly(['#4a0716', '#b0142c', '#ee4a24', '#f88a2c', '#ffc860']) },
	{ id: 'sand', name: 'Sand', ramp: evenly(['#3a1c5e', '#8a4a9a', '#e08a90', '#f7bd78', '#eea03a']) },
	{ id: 'prism', name: 'Prism', ramp: evenly(['#3a1cb0', '#1286e8', '#22c890', '#f4c83c', '#ff5f58']) },
	{ id: 'moss', name: 'Moss', ramp: evenly(['#03301f', '#0b7a45', '#3fae52', '#a8cf4a', '#f0d860']) },
	{ id: 'lagoon', name: 'Lagoon', ramp: evenly(['#2c1070', '#1558c4', '#10b4b4', '#7ce69c', '#f0f08a']) },
	{ id: 'aurora', name: 'Aurora', ramp: evenly(['#101c66', '#0d7f96', '#22c98c', '#8f8cf4', '#ea6fc4']) },
	{ id: 'tide', name: 'Tide', ramp: evenly(['#04264f', '#0a5fc0', '#16a0c4', '#5fd6c0', '#c8f0b0']) },
	{ id: 'cobalt', name: 'Cobalt', ramp: evenly(['#04184f', '#0a3fd0', '#1f7cff', '#5fb0ff', '#a8dcff']) },
	{ id: 'frost', name: 'Frost', ramp: evenly(['#1c2f5c', '#4a70b8', '#86aee8', '#b8d4f8', '#e4f0ff']) },
	{ id: 'graphite', name: 'Graphite', ramp: evenly(['#1d1d1f', '#454548', '#88888b', '#bebec0', '#dcdcdd']) }
] as const satisfies { id: string; name: string; ramp: Ramp }[];

/** One that a reader made. */
export interface Theme {
	/** Begins with MINE, so that it is never taken for one of RAMPS. */
	id: string;
	name: string;
	ramp: Ramp;
}
const MINE = 'mine';
export const [MOST_THEMES, LONGEST_NAME] = [24, 24];
/** `own`, one of RAMPS or one of theirs. */
export type LightId = string;
export const isMine = (id: unknown): id is string => typeof id === 'string' && id.startsWith(MINE);
export const isLight = (id: unknown, themes: readonly Theme[] = []): id is LightId => id === 'own' || [...RAMPS, ...themes].some((one) => one.id === id);

/** One more of theirs. Null when they have as many as there can be. */
export function newTheme(themes: readonly Theme[], ramp: Ramp, name = ''): Theme | null {
	if (themes.length >= MOST_THEMES) return null;
	const free = (taken: (n: number) => boolean) => {
		let n = 1;
		while (taken(n)) n++;
		return n;
	};
	const id = `${MINE}-${free((n) => themes.some((one) => one.id === `${MINE}-${n}`))}`;
	const names = new Set(themes.map((one) => one.name));
	const base = name.trim() || 'My theme';
	const n = free((n) => names.has(n === 1 ? base : `${base} ${n}`));
	return { id, name: (n === 1 ? base : `${base.slice(0, LONGEST_NAME - 3)} ${n}`).slice(0, LONGEST_NAME), ramp };
}
/** Out of what was kept. Until 2.8 there was one, without a name. */
export function themesFrom(kept: unknown, only?: unknown): Theme[] {
	const all = Array.isArray(kept) ? kept : [{ id: MINE, name: 'My theme', ramp: only }];
	const seen = new Set<string>();
	return all.flatMap((one) => {
		const ramp = rampFrom(one?.ramp);
		if (!ramp || !isMine(one.id) || seen.has(one.id)) return [];
		seen.add(one.id);
		return [{ id: one.id, name: (typeof one.name === 'string' && one.name.trim().slice(0, LONGEST_NAME)) || 'My theme', ramp }];
	}).slice(0, MOST_THEMES);
}

/** The colour at a place. Before the first point and after the last it stays as it is there. */
export function colourAt(ramp: Ramp, at: number): string {
	const next = ramp.findIndex((stop) => stop.at >= at);
	if (next === 0) return ramp[0].hex;
	if (next < 0) return ramp[ramp.length - 1].hex;
	const [a, b] = [ramp[next - 1], ramp[next]];
	return b.at === at ? b.hex : onTheWay(a.hex, b.hex, (at - a.at) / (b.at - a.at));
}
export const moodOf = (ramp: Ramp): Mood => [0, 0.25, 0.5, 0.75, 1].map((at) => colourAt(ramp, at)) as unknown as Mood;

/** The ramp as a background. Told in steps, since not every phone knows how to blend like this by itself. */
export const strip = (ramp: Ramp, towards = 'to right'): string => `linear-gradient(${towards}, ${Array.from({ length: 13 }, (_, i) => `${colourAt(ramp, i / 12)} ${((i / 12) * 100).toFixed(1)}%`).join(', ')})`;

/** The light as it falls on a page, for a small picture of one: hottest at the top, and gone before the middle. */
export const glow = (ramp: Ramp): string => `radial-gradient(130% 92% at 68% -8%, ${[1, 0.82, 0.62, 0.4, 0.18].map((at, i) => `${colourAt(ramp, at)} ${i * 19}%`).join(', ')}, transparent 100%)`;

/** Out of what was kept. Null when that is not one. */
export function rampFrom(kept: unknown): Ramp | null {
	if (!Array.isArray(kept) || kept.length < FEWEST || kept.length > MOST) return null;
	const stops = kept.map((stop) => ({ at: Number(stop?.at), hex: String(stop?.hex).toLowerCase() }));
	if (stops.some(({ at, hex }, i) => !(at >= (stops[i - 1]?.at ?? 0) && at <= 1) || !/^#[0-9a-f]{6}$/.test(hex))) return null;
	return stops;
}

/** Places a point as near to where it is wanted as its neighbours allow. */
export function move(ramp: Ramp, i: number, to: number): Ramp {
	const [low, high] = [i ? ramp[i - 1].at + GAP : 0, i < ramp.length - 1 ? ramp[i + 1].at - GAP : 1];
	return ramp.map((stop, n) => (n === i ? { ...stop, at: Math.round(Math.min(high, Math.max(low, to)) * 1000) / 1000 } : stop));
}
/** One more, in the colour the light already has there. Null when there is no room. */
export function add(ramp: Ramp, at: number): { ramp: Ramp; i: number } | null {
	if (ramp.length >= MOST || ramp.some((stop) => Math.abs(stop.at - at) < GAP)) return null;
	const place = Math.round(at * 1000) / 1000;
	const next = [...ramp, { at: place, hex: colourAt(ramp, place) }].sort((a, b) => a.at - b.at);
	return { ramp: next, i: next.findIndex((stop) => stop.at === place) };
}
export const remove = (ramp: Ramp, i: number): Ramp => (ramp.length > FEWEST ? ramp.filter((_, n) => n !== i) : ramp);

/** Something nobody thought of: from a dark colour round part of the wheel, one way or the other, to a bright one. */
export function chance(luck: () => number = Math.random): Ramp {
	const [from, turn] = [luck() * 360, (70 + luck() * 130) * (luck() < 0.5 ? -1 : 1)];
	return evenly([0.2, 0.42, 0.6, 0.7, 0.72].map((l, i) => hsl(from + (turn * i) / 4, 0.72 + luck() * 0.24, l)));
}
