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
/** `hex` is the plain one. */
export const COLOURS = [
	{ id: 'night', name: 'Black', hex: '#000000' },
	{ id: 'day', name: 'Paper', hex: '#fbfaf7' },
	{ id: 'violet', name: 'Violet', hex: '#5a32cf' },
	{ id: 'blue', name: 'Blue', hex: '#0f4fd0' },
	{ id: 'teal', name: 'Teal', hex: '#0a6f80' },
	{ id: 'green', name: 'Green', hex: '#0b6a47' },
	{ id: 'amber', name: 'Amber', hex: '#c9620c' },
	{ id: 'red', name: 'Red', hex: '#a81228' },
	{ id: 'pink', name: 'Pink', hex: '#c92f6e' },
	{ id: 'grey', name: 'Slate', hex: '#4b5162' },
	{ id: 'brown', name: 'Brown', hex: '#5a3420' },
	{ id: 'gold', name: 'Gold', hex: '#b98a2c' }
] as const;
type Hue = (typeof COLOURS)[number]['id'];
const FIRST: Hue[] = ['night', 'day', 'violet', 'blue', 'green', 'amber', 'red', 'pink'];
/** What there is of each. Real materials come in the colours they have, some by names of their own. */
export const STYLES = [
	{ id: 'glow', name: 'Glow', of: { night: '', day: '', violet: '', blue: '', teal: '', green: '', amber: '', red: '', pink: '' } },
	{ id: 'plain', name: 'Plain', of: { night: '', day: '', violet: '', blue: '', green: '', amber: '', red: '', pink: '' } },
	{ id: 'marble', name: 'Marble', of: { night: '', day: '', violet: '', blue: '', teal: '', green: '', amber: '', red: '', pink: '' } },
	{ id: 'cloth', name: 'Cloth', of: { night: '', day: '', violet: '', blue: '', green: '', amber: '', red: '', pink: '' } },
	{ id: 'satin', name: 'Satin', of: { violet: '', blue: '' } },
	{ id: 'leather', name: 'Leather', of: { night: '', brown: 'Saddle', red: 'Oxblood', green: 'Racing green' } },
	{ id: 'metal', name: 'Metal', of: { grey: 'Steel', gold: 'Brass', amber: 'Copper', violet: 'Titanium' } },
	{ id: 'wood', name: 'Wood', of: { amber: 'Oak', brown: 'Walnut', night: 'Ebony' } },
	{ id: 'paper', name: 'Crumpled', of: { day: 'Cotton', brown: 'Kraft', blue: '' } },
	{ id: 'sky', name: 'Night sky', of: { violet: 'Nebula', blue: 'Deep blue' } }
] as const satisfies { id: string; name: string; of: Partial<Record<Hue, string>> }[];
/** The colours one of them comes in, by the names they have there. */
export const coloursOf = (style: Look['style']): { id: Hue; name: string; hex: string }[] => {
	const { of } = STYLES.find(({ id }) => id === style)! as { of: Partial<Record<Hue, string>> };
	return COLOURS.filter(({ id }) => id in of).map((colour) => ({ ...colour, name: of[colour.id] || colour.name }));
};
export const ORNAMENTS = [
	{ id: 'none', name: 'None' },
	{ id: 'ring', name: 'Ring' },
	{ id: 'rays', name: 'Rays' },
	{ id: 'stars', name: 'Stars' },
	{ id: 'frame', name: 'Frame' }
] as const;

type Id<T extends readonly { id: string }[]> = T[number]['id'];
export type Ink = Id<typeof INKS>;
/** What the eye lies on: a material in a colour, or on a holiday that holiday's own light. */
export type Ground = `${Id<typeof STYLES>}_${Hue}` | `fete_${string}`;
export interface Look {
	/** Device-local custom artwork. The ordinary fields remain a packaged launcher fallback. */
	foreground?: string;
	background?: string;
	picture?: string;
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
/** The two that suit what came later than the first four materials in their first colours. More would be more icons than Android takes. */
const SUITS: Partial<Record<`${Look['style']}_${Hue}`, readonly Ink[]>> = {
	metal_gold: ['black', 'white'],
	metal_amber: ['black', 'white'],
	wood_amber: ['black', 'white'],
	paper_brown: ['black', 'white'],
	paper_day: ['black', 'gold']
};
const firstOf = ({ style, colour }: Pick<Look, 'style' | 'colour'>) => FIRST.includes(colour) && ['glow', 'plain', 'marble', 'cloth'].includes(style);
/** Whether an eye of that colour can be seen on it. Glow is black behind the eye, whatever its colour. */
function shows(ink: Ink, { style, colour }: Pick<Look, 'style' | 'colour'>): boolean {
	if (!firstOf({ style, colour })) return (SUITS[`${style}_${colour}`] ?? ['white', 'gold']).includes(ink);
	if (pale(colour)) return ink !== 'white';
	const [warm, lit] = [['amber', 'red', 'pink'].includes(colour), style !== 'glow'];
	if (ink === 'black') return lit && colour !== 'night' && (style === 'marble' || colour === 'amber' || colour === 'pink');
	if (ink === 'rose') return !(lit && warm);
	return !(ink === 'gold' && lit && colour === 'amber');
}
export const inksOn = (look: Pick<Look, 'style' | 'colour'>) => INKS.filter(({ id }) => shows(id, look));
/** The nearest there is: in a colour that material has, with an eye that can be seen on it. */
export function seen(look: Look): Look {
	const colours = coloursOf(look.style);
	const colour = colours.some(({ id }) => id === look.colour) ? look.colour : colours[0].id;
	const there = { ...look, colour };
	return shows(look.ink, there) ? there : { ...there, ink: shows('white', there) ? 'white' : 'black' };
}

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
const on = (month: number, day: number, days: number): Days => () => [month, day, days];
/**
 * When the icon is dressed for something, and in what. Where two meet, the first has it. Those that go by
 * the moon are in tables: the day itself, how many days before it to begin, and how many it lasts.
 */
export const EVENTS = [
	{ id: 'newyear', name: 'New Year', days: on(12, 31, 3) },
	{ id: 'reyes', name: 'Three Kings', days: on(1, 5, 2) },
	{ id: 'christmas', name: 'Christmas', days: on(12, 18, 9) },
	{ id: 'diwali', name: 'Diwali', days: moving({ 2027: [10, 29], 2028: [10, 17], 2029: [11, 5], 2030: [10, 26], 2031: [11, 14], 2032: [11, 2] }, 1, 3) },
	{ id: 'gurpurab', name: 'Gurpurab', days: moving({ 2027: [11, 14], 2028: [11, 2], 2029: [11, 21], 2030: [11, 10], 2031: [11, 28], 2032: [11, 17] }, 0, 1) },
	{ id: 'dussehra', name: 'Durga Puja and Dussehra', days: moving({ 2027: [10, 9], 2028: [9, 27], 2029: [10, 16], 2030: [10, 6], 2031: [10, 25], 2032: [10, 14] }, 3, 4) },
	{ id: 'thanksgiving', name: 'Thanksgiving', days: ((year) => [11, 22 + ((11 - new Date(year, 10, 1).getDay()) % 7), 2]) as Days },
	{ id: 'halloween', name: 'Halloween', days: on(10, 25, 7) },
	{ id: 'republic', name: 'Republic Day', days: on(1, 26, 1) },
	{ id: 'lunar', name: 'Lunar New Year', days: moving({ 2027: [2, 6], 2028: [1, 26], 2029: [2, 13], 2030: [2, 3], 2031: [1, 23], 2032: [2, 11], 2033: [1, 31] }, 1, 2) },
	{ id: 'valentine', name: 'Valentine’s Day', days: on(2, 13, 2) },
	{ id: 'shivaratri', name: 'Maha Shivaratri', days: moving({ 2027: [3, 6], 2028: [2, 23], 2029: [2, 11], 2030: [3, 2], 2031: [2, 20], 2032: [3, 10] }, 0, 1) },
	{ id: 'women', name: 'Women’s Day', days: on(3, 8, 1) },
	{ id: 'holi', name: 'Holi', days: moving({ 2027: [3, 22], 2028: [3, 11], 2029: [3, 1], 2030: [3, 20], 2031: [3, 9], 2032: [3, 27] }, 1, 2) },
	{ id: 'eid', name: 'Eid', days: moving({ 2027: [3, 9], 2028: [2, 26], 2029: [2, 14], 2030: [2, 4], 2031: [1, 24], 2032: [1, 14], 2033: [1, 2] }, 0, 3) },
	{ id: 'sankranti', name: 'Sankranti and Pongal', days: on(1, 13, 3) },
	{ id: 'carnival', name: 'Carnival', days: ((year) => [easter(year)[0], easter(year)[1] - 50, 4]) as Days },
	{ id: 'patrick', name: 'St Patrick’s Day', days: on(3, 17, 1) },
	{ id: 'fallas', name: 'Las Fallas', days: on(3, 16, 4) },
	{ id: 'nowruz', name: 'Nowruz', days: on(3, 20, 2) },
	{ id: 'baisakhi', name: 'Baisakhi', days: on(4, 13, 2) },
	{ id: 'earth', name: 'Earth Day', days: on(4, 22, 1) },
	{ id: 'easter', name: 'Easter', days: ((year) => [easter(year)[0], easter(year)[1] - 2, 4]) as Days },
	{ id: 'books', name: 'Sant Jordi and World Book Day', days: on(4, 23, 1) },
	{ id: 'sanjuan', name: 'Noche de San Juan', days: on(6, 23, 2) },
	{ id: 'midsummer', name: 'Midsummer', days: on(6, 20, 5) },
	{ id: 'pride', name: 'Pride', days: on(6, 27, 3) },
	{ id: 'sanfermin', name: 'San Fermín', days: on(7, 6, 4) },
	{ id: 'independence', name: 'Independence Day', days: on(8, 15, 1) },
	{ id: 'rakhi', name: 'Raksha Bandhan', days: moving({ 2027: [8, 17], 2028: [8, 5], 2029: [8, 23], 2030: [8, 13], 2031: [8, 2], 2032: [8, 20] }, 0, 1) },
	{ id: 'janmashtami', name: 'Janmashtami', days: moving({ 2027: [8, 25], 2028: [8, 13], 2029: [9, 1], 2030: [8, 21], 2031: [8, 10], 2032: [8, 28] }, 0, 1) },
	{ id: 'ganesh', name: 'Ganesh Chaturthi', days: moving({ 2027: [9, 4], 2028: [8, 23], 2029: [9, 11], 2030: [9, 1], 2031: [9, 20], 2032: [9, 8] }, 0, 3) },
	{ id: 'onam', name: 'Onam', days: moving({ 2027: [9, 12], 2028: [9, 1], 2029: [8, 22], 2030: [9, 9], 2031: [8, 30], 2032: [8, 20] }, 1, 3) },
	// The last Wednesday of August, and the day before.
	{ id: 'tomatina', name: 'La Tomatina', days: ((year) => [8, 30 - ((new Date(year, 7, 31).getDay() + 4) % 7), 2]) as Days },
	{ id: 'autumn', name: 'Mid-Autumn', days: moving({ 2027: [9, 15], 2028: [10, 3], 2029: [9, 22], 2030: [9, 12], 2031: [10, 1], 2032: [9, 19] }, 1, 2) },
	{ id: 'dead', name: 'Day of the Dead', days: on(11, 1, 2) },
	{ id: 'hanukkah', name: 'Hanukkah', days: moving({ 2027: [12, 24], 2028: [12, 12], 2029: [12, 1], 2030: [12, 20], 2031: [12, 9], 2032: [11, 27] }, 0, 9) }
] as const satisfies { id: string; name: string; days: Days }[];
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

/** What is on, or else what comes next, and when that begins. */
export function nextOn(now = new Date()): { name: string; at: Date; on: boolean } {
	for (let day = 0; ; day++) {
		const at = new Date(now.getFullYear(), now.getMonth(), now.getDate() + day);
		const id = eventOn(at);
		if (id) return { name: EVENTS.find((one) => one.id === id)!.name, at, on: !day };
	}
}

/* ── Names ──────────────────────────────────────────────────────────────── */

/** By day a holiday is on paper like everything else, and by night in a light of its own. */
export const groundOf = ({ style, colour }: Look, event: EventId | null = null): Ground => (!event ? `${style}_${colour}` : pale(colour) ? 'glow_day' : `fete_${event}`);
export function inkOf(ink: Ink, colour: Look['colour']): string {
	const found = INKS.find(({ id }) => id === ink)!;
	return pale(colour) && 'deep' in found ? found.deep : found.hex;
}

/** The eye and what is around it. On such a day the ornament gives way, and the eye is black or white. */
const markOf = ({ open, ink, colour, ornament }: Look, event: EventId | null) => `${open ? 'open' : 'shut'}_${event ? (pale(colour) ? 'black' : 'white') : pale(colour) && ink !== 'black' ? `deep${ink}` : ink}_${event ?? ornament}`;
/** By this name Android knows an icon: the end of an entry in its launcher. */
export const iconId = (look: Look, event: EventId | null = null): string => `${markOf(look, event)}_${groundOf(look, event)}`;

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
	const both = [false, true];
	for (const { id: style } of STYLES)
		for (const { id: colour } of coloursOf(style)) {
			const marks = both.flatMap((open) => inksOn({ style, colour }).flatMap(({ id: ink }) => ORNAMENTS.map(({ id: ornament }) => markOf({ open, ink, style, colour, ornament }, null))));
			if (style === 'glow' && pale(colour)) for (const { id } of EVENTS) marks.push(...both.map((open) => markOf({ ...DAWN, open }, id)));
			const key = marks.join();
			if (!groups.has(key)) groups.set(key, { grounds: [], marks });
			groups.get(key)!.grounds.push(`${style}_${colour}`);
		}
	return [...groups.values(), ...EVENTS.map(({ id }) => ({ grounds: [`fete_${id}` as Ground], marks: both.map((open) => markOf({ ...DUSK, open }, id)) }))];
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
	const { open, ink, style, colour, ornament, foreground, background, picture } = kept as Look;
	const custom: Partial<Look> = {};
	if (typeof foreground === 'string' && /^#[0-9a-f]{6}$/i.test(foreground)) custom.foreground = foreground;
	if (typeof background === 'string' && /^#[0-9a-f]{6}$/i.test(background)) custom.background = background;
	if (typeof picture === 'string' && picture.length < 300000 && /^data:image\/jpeg;base64,[a-z0-9+/]+=*$/i.test(picture)) custom.picture = picture;
	return has(INKS, ink) && has(STYLES, style) && has(COLOURS, colour) && has(ORNAMENTS, ornament) ? seen({ open: open === true, ink, style, colour, ornament, ...custom }) : null;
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
	const ground = { style: one(STYLES).id, colour: 'night' as Hue };
	ground.colour = one(coloursOf(ground.style)).id;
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
/** Where the eye of src/lib/eye.ts, on its square of 24, goes on this one. */
export const eyeAt = (size = EYE) => ({ scale: size / 21.7, x: 50 - (12 * size) / 21.7, y: 50 - (12 * size) / 21.7 });
export const eyePaths = (open: boolean): string[] => (open ? [LID + UNDER, dot(12, 12, IRIS)] : [SHUT, ...LASHES.map((lash) => lash.replace(/ (\S+ \S+)$/, 'L$1'))]);

const at = (n: number) => +n.toFixed(2);
const dot = (x: number, y: number, r: number) => `M${at(x - r)} ${at(y)}a${r} ${r} 0 1 0 ${at(r * 2)} 0a${r} ${r} 0 1 0 ${at(-r * 2)} 0z`;
const around = <T,>(count: number, draw: (turn: number, i: number) => T): T[] => Array.from({ length: count }, (_, i) => draw((i / count) * 2 * Math.PI, i));
/** So far from the middle, in that direction. Straight up is 0. */
const out = (turn: number, r: number) => `${at(50 + r * Math.sin(turn))} ${at(50 - r * Math.cos(turn))}`;
const ray = (turn: number, from: number, to: number) => `M${out(turn, from)}L${out(turn, to)}`;
const star = (x: number, y: number, r: number) => `M${at(x)} ${at(y - r)}l${at(r * 0.28)} ${at(r * 0.72)} ${at(r * 0.72)} ${at(r * 0.28)} ${at(-r * 0.72)} ${at(r * 0.28)} ${at(-r * 0.28)} ${at(r * 0.72)} ${at(-r * 0.28)} ${at(-r * 0.72)} ${at(-r * 0.72)} ${at(-r * 0.28)} ${at(r * 0.72)} ${at(-r * 0.28)}z`;
const heart = (x: number, y: number, r: number) => `M${at(x)} ${at(y + r * 0.9)}c${at(-r * 1.5)} ${at(-r)} ${at(-r * 1.1)} ${at(-r * 2)} ${at(-r * 0.5)} ${at(-r * 1.9)}c${at(r * 0.3)} 0 ${at(r * 0.45)} ${at(r * 0.25)} ${at(r * 0.5)} ${at(r * 0.45)}c${at(r * 0.05)} ${at(-r * 0.2)} ${at(r * 0.2)} ${at(-r * 0.45)} ${at(r * 0.5)} ${at(-r * 0.45)}c${at(r * 0.6)} ${at(-r * 0.1)} ${at(r)} ${at(r * 0.9)} ${at(-r * 0.5)} ${at(r * 1.9)}z`;
/** A heart by its point, the way it leans from there. */
const leaf = (x: number, y: number, r: number, turn: number) => {
	const p = (dx: number, dy: number) => `${at(x + r * (dx * Math.cos(turn) - dy * Math.sin(turn)))} ${at(y + r * (dx * Math.sin(turn) + dy * Math.cos(turn)))}`;
	return `M${p(0, 0)}C${p(-1.5, -1)} ${p(-1.1, -2)} ${p(-0.5, -1.9)}C${p(-0.2, -1.9)} ${p(-0.05, -1.65)} ${p(0, -1.45)}C${p(0.05, -1.65)} ${p(0.2, -1.9)} ${p(0.5, -1.9)}C${p(1.1, -2)} ${p(1.5, -1)} ${p(0, 0)}z`;
};
/** So many round petals about a middle. */
const petals = (x: number, y: number, r: number, count: number, size: number) => around(count, (turn) => dot(at(x + r * Math.sin(turn)), at(y - r * Math.cos(turn)), size)).join('');
const oval = (x: number, y: number, rx: number, ry: number) => `M${at(x - rx)} ${at(y)}a${rx} ${ry} 0 1 0 ${at(rx * 2)} 0a${rx} ${ry} 0 1 0 ${at(-rx * 2)} 0z`;
/** Pointed at both ends, from there on in that direction. */
const blade = (x: number, y: number, long: number, wide: number, turn: number) => {
	const p = (side: number, along: number) => `${at(x + along * Math.sin(turn) + side * Math.cos(turn))} ${at(y - along * Math.cos(turn) + side * Math.sin(turn))}`;
	return `M${p(0, 0)}C${p(-wide, long * 0.3)} ${p(-wide, long * 0.65)} ${p(0, long)}C${p(wide, long * 0.65)} ${p(wide, long * 0.3)} ${p(0, 0)}z`;
};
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
	holi: () => ({
		// Handfuls of coloured powder, and what flew off them.
		under: [[27, 30, 7.5, '#ff3d8b', 0.3], [71, 27, 6.6, '#ffc21a', 1.1], [76, 66, 7.4, '#2fa8ff', 2], [50, 76, 6, '#2fcf74', 2.7], [23, 66, 6.6, '#a35bff', 3.6]].flatMap(([x, y, r, fill, turn]) => [
			{ d: dot(+x, +y, at(+r * 0.78)) + petals(+x, +y, +r * 0.72, 7, at(+r * 0.36)), fill: fill as string },
			{ d: around(9, (a, i) => dot(at(+x + +r * (1.35 + (i % 3) * 0.24) * Math.sin(a + +turn)), at(+y - +r * (1.35 + (i % 3) * 0.24) * Math.cos(a + +turn)), [0.9, 0.5, 0.7][i % 3])).join(''), fill: fill as string }
		])
	}),
	patrick: (bright) => ({
		under: [
			{ d: 'M50 73.4C50.4 77 52 80 55 82', line: bright ? '#3fd07c' : '#15864a', width: 1.9 },
			{ d: [0, 2.094, -2.094].map((turn) => leaf(50, 73, 6.6, turn)).join(''), fill: bright ? '#3fd07c' : '#15864a' },
			{ d: leaf(27.5, 37, 2.6, -0.5) + leaf(27.5, 37, 2.6, 1.6) + leaf(27.5, 37, 2.6, 3.7) + leaf(72.5, 35, 3, 0.4) + leaf(72.5, 35, 3, 2.5) + leaf(72.5, 35, 3, 4.6), fill: bright ? '#8ff0b4' : '#4fb87c' }
		]
	}),
	nowruz: (bright) => ({
		// Sprouts in a dish, tied with a ribbon.
		under: [
			{ d: Array.from({ length: 13 }, (_, i) => { const x = i - 6; return `M${at(50 + x * 1.7)} 74Q${at(50 + x * 1.9)} ${at(68 - (i % 2))} ${at(50 + x * 2.35)} ${at(63.6 + Math.abs(x) * 0.5 - (i % 2) * 1.6)}`; }).join(''), line: bright ? '#5fdc7a' : '#2f9d4c', width: 1.5 },
			{ d: 'M37 74h26c-1 6.4 -5.4 9 -13 9s-12 -2.6 -13 -9z', fill: bright ? '#f6f1e6' : '#c9d6ea' },
			{ d: 'M37.4 77.2C44 79.4 56 79.4 62.6 77.2', line: '#ef3f52', width: 1.7 },
			{ d: star(50, 27, 4) + star(33, 33, 2.4) + star(67, 33, 2.4), fill: bright ? GOLD : '#d99a1c' }
		]
	}),
	books: (bright) => ({
		under: [
			{ d: 'M50 69C44 63.6 36 63.4 28.6 65.6V80C36 77.8 44 78 50 82.6C56 78 64 77.8 71.4 80V65.6C64 63.4 56 63.6 50 69z', fill: bright ? '#fffdf6' : '#2a62d8' },
			{ d: 'M50 69.4V82M33 69.6C37.4 68.7 41.6 69 45.4 70.8M33 73.6C37.4 72.7 41.6 73 45.4 74.8M67 69.6C62.6 68.7 58.4 69 54.6 70.8M67 73.6C62.6 72.7 58.4 73 54.6 74.8', line: bright ? '#7fa2ee' : '#dfe8ff', width: 0.9 },
			{ d: 'M50 25V38', line: '#2f9d4c', width: 1.3 },
			{ d: blade(50, 36, 7, 1.7, 1), fill: '#2f9d4c' },
			{ d: petals(50, 22.6, 2.9, 5, 2.7), fill: '#e5262f' },
			{ d: petals(50, 22.6, 1.3, 3, 1.4), fill: '#9c0f2a' },
			{ d: star(35, 31, 2.6) + star(65, 31, 2.6) + star(26, 41, 1.8) + star(74, 41, 1.8), fill: bright ? GOLD : '#d99a1c' }
		]
	}),
	midsummer: (bright) => ({
		// A wreath of flowers.
		under: [
			{ d: dot(50, 50, 30.5), line: bright ? '#58b868' : '#3d9450', width: 1.5 },
			{ d: around(24, (turn) => { const [x, y] = out(turn + 0.13, 30.5).split(' ').map(Number); return leaf(x, y, 1.5, turn + (Math.round(turn * 4) % 2 ? 0.7 : 2.5)); }).join(''), fill: bright ? '#58b868' : '#3d9450' },
			...[['#ffffff', '#ffc832', 0], ['#ff86b4', '#ffe08a', 1], ['#7fb6ff', '#fff3c4', 2]].flatMap(([petal, heart, n]) => {
				const places = around(3, (turn) => out(turn + (+n * 2 * Math.PI) / 9, 30.5).split(' ').map(Number));
				return [
					{ d: places.map(([x, y]) => petals(x, y, 2.7, 6, 1.75)).join(''), fill: !bright && petal === '#ffffff' ? '#a9c4f2' : (petal as string) },
					{ d: places.map(([x, y]) => dot(x, y, 1.7)).join(''), fill: heart as string }
				];
			})
		]
	}),
	autumn: (bright) => ({
		under: [
			{ d: dot(50, 48, 25), fill: '#ffe39a' },
			{ d: dot(41, 34, 3.2) + dot(61, 60, 4) + dot(63.6, 35.6, 1.9) + dot(37, 61, 1.8), fill: '#f6cf74' },
			{ d: 'M20 69h17c0 -5 7.4 -6.6 9.6 -2c3 -2.6 7.4 -0.8 7.4 2.4h12M50 76h20c0 -4 5.6 -5 7.6 -1.6M25 76h13', line: bright ? '#ffffff' : '#a9bbe4', width: 2.2 }
		]
	}),
	dead: () => ({
		// Marigolds, each in three rows.
		under: [[28, 32, 7.4], [72, 32, 7.4], [50, 24.5, 5.4], [30, 68, 6.4], [70, 68, 6.4], [50, 75, 7.8]].flatMap(([x, y, r], i) => [
			{ d: petals(x, y, r * 0.74, 10, at(r * 0.27)) + dot(x, y, at(r * 0.76)), fill: i % 2 ? '#ff9a1f' : '#ff7a1a' },
			{ d: petals(x, y, r * 0.44, 8, at(r * 0.21)) + dot(x, y, at(r * 0.44)), fill: i % 2 ? '#ffb93c' : '#ffa02c' },
			{ d: petals(x, y, r * 0.17, 5, at(r * 0.15)), fill: '#ffdb7a' }
		])
	}),
	hanukkah: (bright) => {
		const line = bright ? '#f3cf7a' : '#c08a1e';
		return {
			under: [
				{ d: [1, 2, 3, 4].map((d) => `M${50 - 5 * d} 69a${5 * d} ${at(2.7 * d)} 0 0 0 ${10 * d} 0`).join('') + 'M50 66V84M43 84.4h14', line, width: 1.5 },
				{ d: [-4, -3, -2, -1, 1, 2, 3, 4].map((d) => `M${50 + 5 * d} 68v-3.4`).join('') + 'M50 65.6v-2.4', line: bright ? '#ffffff' : '#2f66d0', width: 1.7 },
				{ d: [-4, -3, -2, -1, 0, 1, 2, 3, 4].map((d) => { const y = d ? 62.4 : 61; return `M${50 + 5 * d} ${at(y - 3)}c1.7 1.9 1.4 3.7 0 3.8c-1.4 -0.1 -1.7 -1.9 0 -3.8z`; }).join(''), fill: bright ? '#ffc648' : FLAME },
				{ d: [`M50 ${at(28 - 7)}L${at(50 + 6.1)} ${at(28 + 3.5)}H${at(50 - 6.1)}z`, `M50 ${at(28 + 7)}L${at(50 + 6.1)} ${at(28 - 3.5)}H${at(50 - 6.1)}z`].join(''), line: bright ? '#8fc0ff' : '#2f66d0', width: 1.4 }
			]
		};
	},
	sankranti: (bright) => ({
		// Milk boiling over in a new pot, between two canes.
		under: [
			{ d: 'M22.4 80L27.6 34M77.6 80L72.4 34', line: bright ? '#b9dc5a' : '#6fa52c', width: 2.8 },
			{ d: [44, 54, 64, 74].map((y) => { const x = 22.4 + ((80 - y) / 46) * 5.2; return `M${at(x - 1.6)} ${y}h3.2M${at(100 - x - 1.6)} ${y}h3.2`; }).join(''), line: bright ? '#5d7f1e' : '#3f6a14', width: 0.9 },
			{ d: [-1.1, -0.35, 0.5, 1.2].map((turn) => blade(27.6, 35, 14, 1.8, turn) + blade(72.4, 35, 14, 1.8, -turn)).join(''), fill: bright ? '#5fc265' : '#2f8f43' },
			{ d: 'M42 70.6c-7.4 4 -5.6 13.6 8 13.6s15.4 -9.6 8 -13.6z', fill: CLAY },
			{ d: 'M39.6 77.4q2.6 2.4 5.2 0t5.2 0t5.2 0t5.2 0', line: '#ffdf9a', width: 1 },
			{ d: dot(43.4, 69.4, 2.6) + dot(47.6, 67.6, 3.2) + dot(52.6, 67.4, 3.3) + dot(56.8, 69.4, 2.5), fill: bright ? '#fffaf0' : '#f4d48c' }
		]
	}),
	republic: (bright) => ({
		// The wheel of the flag, between its other two colours.
		under: [
			{ d: `M${out(-1.2, 33)}A33 33 0 0 1 ${out(1.2, 33)}`, line: '#ff9326', width: 3.4 },
			{ d: `M${out(1.94, 33)}A33 33 0 0 1 ${out(-1.94, 33)}`, line: bright ? '#2fb457' : '#178a3c', width: 3.4 },
			{ d: dot(50, 50, 27.4), line: bright ? '#ffffff' : '#1c3fa8', width: 1.3 },
			{ d: around(24, (turn) => ray(turn, 20.6, 27)).join(''), line: bright ? '#ffffff' : '#1c3fa8', width: 0.8 },
			{ d: around(24, (turn) => dot(...(out(turn + Math.PI / 24, 26).split(' ').map(Number) as [number, number]), 0.6)).join(''), fill: bright ? '#ffffff' : '#1c3fa8' }
		]
	}),
	shivaratri: (bright) => ({
		under: [
			{ d: 'M50 36.4V17M41 19.4C40.4 27.2 43.4 30 50 30S59.6 27.2 59 19.4M46.4 34h7.2', line: bright ? '#f3cf7a' : '#b9811c', width: 1.9 },
			{ d: blade(50, 19.4, 8.4, 2.6, 0) + blade(41.1, 21, 6.6, 2, -0.12) + blade(58.9, 21, 6.6, 2, 0.12), fill: bright ? '#f3cf7a' : '#b9811c' },
			{ d: 'M36.8 67.4A13.6 13.6 0 0 0 63.2 67.4A15.4 15.4 0 0 1 36.8 67.4z', fill: bright ? '#ffffff' : '#5c74c8' },
			{ d: star(26, 35, 2.8) + star(74, 35, 2.8) + star(22, 60, 2) + star(78, 60, 2) + star(33, 24, 1.8) + star(67, 24, 1.8), fill: bright ? '#dfe8ff' : '#8397da' }
		]
	}),
	baisakhi: (bright) => {
		const ear = [0.2, 0.42, 0.64, 0.86, 1.08, 1.3, 1.52].map((n) => 3.14 - n - 0.25);
		const half = (side: number) => ear.map((turn) => { const [x, y] = out(side * turn, 29.6).split(' ').map(Number); return blade(x, y, 7.4, 2.5, side * (turn - 1.05)) + blade(x, y, 7.4, 2.5, side * (turn - 2.05)); }).join('');
		return {
			// Two ears of wheat, with the sun over them.
			under: [
				{ d: `M${out(3.3, 30)}A29.6 29.6 0 0 1 ${out(-1.3, 29.6)}M${out(-3.3, 30)}A29.6 29.6 0 0 0 ${out(1.3, 29.6)}`, line: bright ? '#c98a24' : '#a86c12', width: 1.2 },
				{ d: half(1) + half(-1), fill: bright ? '#ffcf5a' : '#dc9a1e' },
				{ d: dot(50, 26, 5), fill: bright ? '#ffe08a' : FLAME },
				{ d: around(12, (turn, i) => `M${at(50 + 7 * Math.sin(turn))} ${at(26 - 7 * Math.cos(turn))}L${at(50 + (i % 2 ? 9 : 10.4) * Math.sin(turn))} ${at(26 - (i % 2 ? 9 : 10.4) * Math.cos(turn))}`).join(''), line: bright ? '#ffe08a' : FLAME, width: 1.2 }
			]
		};
	},
	independence: (bright) => ({
		// Kites in the three colours of the flag.
		under: [[27, 28, 1.1, 0.3], [73, 30, 0.9, -0.35], [54, 73, 0.95, -0.15]].flatMap(([x, y, s, turn]) => {
			const p = (dx: number, dy: number) => `${at(x + s * (dx * Math.cos(turn) - dy * Math.sin(turn)))} ${at(y + s * (dx * Math.sin(turn) + dy * Math.cos(turn)))}`;
			return [
				{ d: `M${p(0, 10)}C${p(4, 12.4)} ${p(-4, 14.6)} ${p(1, 18)}`, line: bright ? '#ffffff' : '#8a9cc8', width: 0.8 },
				{ d: `M${p(0, -10)}L${p(5.6, -3)}L${p(-5.6, -3)}z`, fill: '#ff9326' },
				{ d: `M${p(-5.6, -3)}L${p(5.6, -3)}L${p(8, 0)}L${p(5.6, 3)}L${p(-5.6, 3)}L${p(-8, 0)}z`, fill: bright ? '#ffffff' : '#dce5fa' },
				{ d: `M${p(0, 10)}L${p(5.6, 3)}L${p(-5.6, 3)}z`, fill: bright ? '#25a84e' : '#178a3c' },
				{ d: dot(x, y, at(1.9 * s)), line: '#1c3fa8', width: 0.8 }
			];
		})
	}),
	rakhi: (bright) => ({
		under: [
			{ d: 'M-5 61.4C18 68 34 73 50 73S82 68 105 61.4', line: '#e5262f', width: 2.2 },
			{ d: 'M-5 61.4C18 68 34 73 50 73S82 68 105 61.4', line: '#ffd35e', width: 0.8 },
			{ d: dot(33, 70.6, 2.3) + dot(67, 70.6, 2.3) + dot(26.6, 69, 1.6) + dot(73.4, 69, 1.6), fill: bright ? '#ffe9b0' : '#d99a1c' },
			{ d: petals(50, 73, 8, 12, 2.6), fill: '#ff3f7a' },
			{ d: dot(50, 73, 7.6) + petals(50, 73, 6.6, 12, 1.5), fill: '#ffc53d' },
			{ d: dot(50, 73, 4.9), fill: '#c01838' },
			{ d: petals(50, 73, 2.9, 6, 1) + dot(50, 73, 1.5), fill: '#fff3d6' },
			{ d: star(50, 27, 4) + star(33, 33, 2.4) + star(67, 33, 2.4), fill: bright ? GOLD : '#d99a1c' }
		]
	}),
	janmashtami: (bright) => ({
		// The feather of a peacock over a flute.
		under: [
			{ d: around(15, (_, i) => blade(50, 37.4, 25 - Math.abs(i - 7) * 1.5, 1.7, (i - 7) * 0.115)).join(''), fill: bright ? '#2fc98a' : '#149a68' },
			{ d: oval(50, 23.4, 6.2, 7.4), fill: '#f3c14b' },
			{ d: oval(50, 24.4, 4.6, 5.6), fill: '#19a7d8' },
			{ d: oval(50, 25.6, 2.8, 3.5), fill: '#1b2a86' },
			{ d: 'M24 77.4L76 69.4', line: bright ? '#f0b04a' : '#b9741c', width: 4.6 },
			{ d: [36, 43, 50, 57, 64].map((x) => dot(x, at(77.4 - ((x - 24) / 52) * 8), 0.95)).join(''), fill: '#4a2508' },
			{ d: 'M29.6 73.8L30.7 79.3M70.4 67.5L71.5 73', line: '#e5262f', width: 1.5 }
		]
	}),
	ganesh: (bright) => ({
		// Sweet dumplings, and the red flowers that go with them.
		under: [
			...[[50, 72, 1.15], [33, 73.4, 0.85], [67, 73.4, 0.85]].flatMap(([x, y, s]) => {
				const p = (dx: number, dy: number) => `${at(x + dx * s)} ${at(y + dy * s)}`;
				return [
					{ d: `M${p(0, -9)}C${p(1.4, -4.6)} ${p(8.4, -2.4)} ${p(8.4, 4)}C${p(8.4, 8.6)} ${p(4.6, 9.4)} ${p(0, 9.4)}C${p(-4.6, 9.4)} ${p(-8.4, 8.6)} ${p(-8.4, 4)}C${p(-8.4, -2.4)} ${p(-1.4, -4.6)} ${p(0, -9)}z`, fill: bright ? '#fff1d2' : '#f2c878' },
					{ d: `M${p(0, -6)}V${at(y + 7 * s)}M${p(-0.8, -4.6)}C${p(-4.6, -1)} ${p(-5, 3)} ${p(-4.2, 7)}M${p(0.8, -4.6)}C${p(4.6, -1)} ${p(5, 3)} ${p(4.2, 7)}`, line: bright ? '#dfab5e' : '#b67a26', width: 0.9 }
				];
			}),
			...[[50, 26, 1.1], [27, 36, 0.8], [73, 36, 0.8]].flatMap(([x, y, s]) => [
				{ d: petals(x, y, 4.6 * s, 5, at(3.9 * s)), fill: '#f0283c' },
				{ d: dot(x, y, at(2.3 * s)), fill: '#9c0f2a' },
				{ d: `M${x} ${y}L${at(x + 4.6 * s)} ${at(y - 6 * s)}`, line: '#ffd35e', width: at(1.5 * s) }
			])
		]
	}),
	onam: (bright) => ({
		// The carpet of flowers before the door.
		under: [
			{ d: around(28, (turn) => { const [x, y] = out(turn, 31).split(' ').map(Number); return blade(x, y, 6, 2.6, turn); }).join(''), fill: bright ? '#3fbf62' : '#2b9a4b' },
			{ d: petals(50, 50, 30.6, 28, 2.9), fill: '#ff7a1a' },
			{ d: petals(50, 50, 26, 24, 2.7), fill: '#ffd02e' },
			{ d: petals(50, 50, 21.8, 24, 2.3), fill: '#ee2f6c' }
		]
	}),
	dussehra: (bright) => ({
		under: [
			// Marigolds on a string, and a lotus.
			...[0, 1].map((odd) => ({
				d: Array.from({ length: 17 }, (_, i) => i).filter((i) => i % 2 === odd).map((i) => { const x = (i - 8) / 8; return petals(at(50 + x * 40), at(33 - x * x * 17), 1.9, 7, 1.4) + dot(at(50 + x * 40), at(33 - x * x * 17), 1.9); }).join(''),
				fill: odd ? '#ffc22e' : '#ff7a1a'
			})),
			{ d: [-1.35, 1.35, -0.95, 0.95].map((turn) => blade(50, 82, 17, 5, turn)).join(''), fill: '#d92f7c' },
			{ d: [-0.55, 0.55].map((turn) => blade(50, 82.6, 18, 5.6, turn)).join(''), fill: '#f7599b' },
			{ d: blade(50, 83, 18.6, 6.4, 0), fill: '#ff9dc4' }
		]
	}),
	gurpurab: (bright) => ({
		// A golden dome, and candles beside it.
		under: [
			{ d: 'M40.6 79.6C36.4 73 43.4 70.2 47 67.6C48.8 66.2 49.7 64.8 50 62.4C50.3 64.8 51.2 66.2 53 67.6C56.6 70.2 63.6 73 59.4 79.6z', fill: bright ? '#ffc93f' : '#e0a01e' },
			{ d: 'M39 81.6h22M41 84.8h18', line: bright ? '#ffe39a' : '#b97f14', width: 1.7 },
			{ d: 'M46 78.6C44 74.6 46.6 71.6 50 68.4C53.4 71.6 56 74.6 54 78.6', line: bright ? '#c98410' : '#fff0c0', width: 0.8 },
			...[[31, 72], [24, 66], [69, 72], [76, 66]].flatMap(([x, y]) => [
				{ d: `M${x} ${y}v9`, line: bright ? '#fff6e2' : '#5f7ed8', width: 3 },
				{ d: `M${x} ${y - 9}c2.4 2.7 2 5.6 0 5.8c-2 -0.2 -2.4 -3.1 0 -5.8z`, fill: bright ? '#ffc648' : FLAME }
			]),
			{ d: star(50, 26, 4.4) + star(35, 30, 2.6) + star(65, 30, 2.6) + star(24, 41, 1.8) + star(76, 41, 1.8), fill: bright ? GOLD : '#d99a1c' }
		]
	}),
	reyes: (bright) => ({
		// Three crowns, and what they went after.
		under: [
			{ d: 'M57 24.6C66 24 74 21.4 81 16.6', line: bright ? '#ffe9b0' : '#eec568', width: 1.6 },
			{ d: star(50, 26, 7) + star(50, 26, 4), fill: bright ? GOLD : '#d99a1c' },
			...[[29, 70, 0.85, '#e5262f'], [50, 74, 1.05, '#2f7bff'], [71, 70, 0.85, '#22b36a']].flatMap(([x, y, s, gem]) => {
				const p = (dx: number, dy: number) => `${at(+x + dx * +s)} ${at(+y + dy * +s)}`;
				return [
					{ d: `M${p(-8, 6)}L${p(-9.4, -5)}L${p(-4.4, 0)}L${p(0, -8)}L${p(4.4, 0)}L${p(9.4, -5)}L${p(8, 6)}z`, fill: bright ? GOLD : '#e0a01e' },
					{ d: dot(+x, +y + 2 * +s, at(1.7 * +s)) + dot(+x - 9.4 * +s, +y - 6 * +s, at(1.3 * +s)) + dot(+x, +y - 9.2 * +s, at(1.5 * +s)) + dot(+x + 9.4 * +s, +y - 6 * +s, at(1.3 * +s)), fill: gem as string }
				];
			})
		]
	}),
	carnival: (bright) => ({
		under: [
			...['#ffc21a', '#22c1a4', '#ff4f8b', '#5aa2ff'].map((fill, n) => ({ d: [0, 1, 2, 3].map((i) => { const [x, y] = [[24, 34], [38, 23], [55, 26], [70, 21], [78, 38], [30, 47], [46, 17], [63, 34], [20, 58], [82, 54], [36, 35], [66, 14], [27, 22], [74, 30], [50, 33], [80, 24]][n + i * 4]; return i % 2 ? dot(x, y, 1.4) : blade(x, y, 4.6, 1.3, n + i); }).join(''), fill })),
			{ d: [-0.62, -0.31, 0, 0.31, 0.62].map((turn, i) => blade(50, 74, i % 2 ? 12.4 : 14, 2.6, turn)).join(''), fill: '#22c1a4' },
			{ d: 'M50 70.4C44 65.6 35 65 28.6 67.6C29.6 77 36 83 42.4 82.4C46.4 82 48.4 79.4 50 77.4C51.6 79.4 53.6 82 57.6 82.4C64 83 70.4 77 71.4 67.6C65 65 56 65.6 50 70.4z', fill: '#a03bf0' },
			{ d: 'M34.4 72.6C37.6 70 43 71 45 74.6C41.4 77.6 36.6 77 34.4 72.6zM65.6 72.6C62.4 70 57 71 55 74.6C58.6 77.6 63.4 77 65.6 72.6z', fill: bright ? '#160526' : '#fbfaf7', line: GOLD, width: 1 }
		]
	}),
	fallas: (bright) => ({
		// All of it goes up in flames, under fireworks.
		under: [
			{ d: [11, 16, 12, 20, 15, 21, 13, 17, 10].map((long, i) => blade(26 + i * 6, 85 - Math.abs(i - 4) * 0.9, long, 5.4, (i - 4) * -0.05 + (i % 2 ? 0.12 : -0.1))).join(''), fill: '#ff5a1f' },
			{ d: [9, 7, 12, 8, 13, 8, 10, 6].map((long, i) => blade(29 + i * 6, 84.6 - Math.abs(i - 3.5) * 0.9, long, 3.6, i % 2 ? -0.1 : 0.1)).join(''), fill: bright ? '#ffc83d' : '#ffb21f' },
			...[[32, 26, 6.4, '#ff6f91'], [52, 20, 7.6, GOLD], [70, 28, 6, bright ? '#6fd3ff' : '#2a9fd6']].map(([x, y, r, line]) => ({ d: around(10, (turn) => `M${at(+x + +r * 0.4 * Math.sin(turn))} ${at(+y - +r * 0.4 * Math.cos(turn))}L${at(+x + +r * Math.sin(turn))} ${at(+y - +r * Math.cos(turn))}`).join(''), line: line as string, width: 1.2 }))
		]
	}),
	sanjuan: (bright) => ({
		// A fire on the beach, by the water, under the moon.
		under: [
			{ d: dot(69, 27, 6.4), fill: bright ? '#fff3c9' : '#f2c14a' },
			{ d: star(33, 26, 3) + star(48, 20, 2) + star(24, 40, 2) + star(80, 43, 2), fill: bright ? '#dfe8ff' : '#8397da' },
			{ d: 'M50 59.4C52 65 60.4 68.4 58.6 76C57.4 80.6 54 82 50 82S42.6 80.6 41.4 76C40.4 71.4 44 70.4 44.6 66C47 67.6 47.6 69 47.8 70.6C49.6 67.4 50.4 63.4 50 59.4z', fill: '#ff6a1f' },
			{ d: 'M50.6 69.4C51.4 72.6 55 74 54.4 78C54 80.6 52 81.6 50 81.6S46 80.6 45.6 78C45.4 75.4 47.6 75 48 73.4C49 74 49.4 74.6 49.4 75.2C50.4 73.4 50.8 71.4 50.6 69.4z', fill: '#ffd24a' },
			{ d: 'M41 84.6L59 80.6M41 80.6L59 84.6', line: '#8a4a22', width: 2.4 },
			{ d: 'M17 74q3.4 -3 6.8 0t6.8 0M69.4 74q3.4 -3 6.8 0t6.8 0M21 79.6q3 -2.6 6 0t6 0M67 79.6q3 -2.6 6 0t6 0', line: bright ? '#5ac8ff' : '#2a8fd6', width: 1.6 }
		]
	}),
	sanfermin: (bright) => ({
		// The horns of a bull, and the red scarf.
		under: [
			{ d: 'M38.6 38.6C28 37 21.6 29 24.4 17.6C26.4 25.6 33 29.4 42.4 30.4zM61.4 38.6C72 37 78.4 29 75.6 17.6C73.6 25.6 67 29.4 57.6 30.4z', fill: bright ? '#fff4dc' : '#cbb083' },
			{ d: 'M24.4 17.6C25 22 27.4 25 30.4 27L26 29.6C23.8 26 23.2 22 24.4 17.6zM75.6 17.6C75 22 72.6 25 69.6 27L74 29.6C76.2 26 76.8 22 75.6 17.6z', fill: bright ? '#8a6a4a' : '#5a4028' },
			{ d: 'M24 62.6C40 69.6 60 69.6 76 62.6L79 66.4C70 71 64 76 50 88C36 76 30 71 21 66.4z', fill: '#e5202c' },
			{ d: 'M27.4 67.6C40 73.4 60 73.4 72.6 67.6', line: '#ff8a8f', width: 1 },
			{ d: star(50, 78, 3.4), fill: '#ffffff' }
		]
	}),
	tomatina: (bright) => ({
		under: [
			{ d: [[27, 32, 7.2], [70, 27, 6.2], [74, 68, 7.4], [48, 76, 6], [25, 65, 5.4]].map(([x, y, r], n) => dot(x, y, r) + around(7, (turn, i) => dot(at(x + r * (1.2 + (i % 3) * 0.24) * Math.sin(turn + n)), at(y - r * (1.2 + (i % 3) * 0.24) * Math.cos(turn + n)), [1.7, 1, 1.3][i % 3])).join('')).join(''), fill: '#ee2d24' },
			{ d: [[27, 32, 7.2], [70, 27, 6.2], [74, 68, 7.4], [48, 76, 6], [25, 65, 5.4]].map(([x, y, r]) => dot(at(x + r * 0.4), at(y + r * 0.3), at(r * 0.26))).join(''), fill: '#ff8a78' },
			{ d: [[27, 32, 7.2], [70, 27, 6.2], [74, 68, 7.4], [48, 76, 6], [25, 65, 5.4]].map(([x, y, r], n) => around(5, (turn) => blade(x, at(y - r * 0.4), at(r * 0.72), at(r * 0.2), turn + n * 0.5)).join('')).join(''), fill: bright ? '#4fd06a' : '#1f8a3c' }
		]
	}),
	women: (bright) => ({
		// Mimosa, on both sides.
		under: [
			{ d: 'M44 82C30 76 21 62 23 36M56 82C70 76 79 62 77 36', line: bright ? '#5fbf6c' : '#2f8a44', width: 1.6 },
			{ d: [[30, 71, -2], [24.6, 60, -1.7], [22.4, 48, -1.4], [31, 72, 0.4], [25, 58, 0.7]].map(([x, y, turn]) => blade(x, y, 8, 1.4, turn) + blade(100 - x, y, 8, 1.4, -turn)).join(''), fill: bright ? '#5fbf6c' : '#2f8a44' },
			{ d: [[23, 33, 3.4], [28, 38, 2.6], [18.6, 39, 2.6], [27, 28, 2.4], [18, 46, 2.6], [27.4, 47, 2.6], [19, 56, 2.8], [28.6, 55, 2.3], [22.4, 67, 2.8], [31.4, 64.6, 2.5], [30, 77, 2.6], [38, 74, 2.6]].map(([x, y, r]) => petals(x, y, r * 0.6, 7, at(r * 0.5)) + petals(100 - x, y, r * 0.6, 7, at(r * 0.5))).join(''), fill: bright ? '#ffd83a' : '#f2b90c' },
			{ d: heart(50, 26, 4), fill: '#a14bff' }
		]
	}),
	earth: (bright) => ({
		under: [
			{ d: dot(50, 51, 24), fill: '#1f7fe8' },
			{ d: 'M34 33.2C38 29.4 45 27 51 27C53 30 50 32 47.4 33C46.4 36 42 36.4 40.4 39C37.4 40 36.6 43.4 33 43.4C30.4 42.4 31 37 34 33.2zM62 31C68 34 72.6 40.4 73.6 47C71 49.4 68 46 66.4 43C62 42.4 60 39.4 61.6 36.4C60.4 34 60.4 32 62 31zM30 60.4C35 59.4 40.4 62 41.4 66C40.6 69.4 38 70.6 37.6 71.4C33.4 68.6 31 64.6 30 60.4zM58 64.4C62 62 67 62.6 70 64.6C67.4 69 63.4 72 59.6 73.4C56.6 71 55.6 67 58 64.4z', fill: '#34c46a' },
			{ d: 'M50 27V20', line: bright ? '#7be08a' : '#2f9d4c', width: 1.6 },
			{ d: blade(50, 21.6, 11, 3.4, 0.95) + blade(50, 21.6, 11, 3.4, -0.95), fill: bright ? '#7be08a' : '#2f9d4c' }
		]
	}),
	pride: (bright) => ({
		under: [
			...['#ff3b4a', '#ff9326', '#ffd93a', '#2fc46a', '#3a86ff', '#a14bff'].map((line, i) => ({ d: `M${at(50 - 33 + i * 2.5)} 53A${at(33 - i * 2.5)} ${at(33 - i * 2.5)} 0 0 1 ${at(50 + 33 - i * 2.5)} 53`, line, width: 2.7 })),
			{ d: [23.4, 76.6].map((x) => dot(x - 5, 55, 4) + dot(x, 52.6, 5) + dot(x + 5, 55, 4) + dot(x, 56.4, 4)).join(''), fill: bright ? '#ffffff' : '#c4d0ee' },
			{ d: heart(50, 72, 3.6), fill: '#ff5a7d' }
		]
	}),
	thanksgiving: (bright) => ({
		// A turkey, of which the eye is the face.
		under: [
			...['#c8371f', '#ff8a1f', '#ffc23a'].map((fill, n) => ({ d: Array.from({ length: 11 }, (_, i) => i).filter((i) => i % 3 === n).map((i) => { const turn = -1.75 + (i / 10) * 3.5; const [x, y] = out(turn, 18).split(' ').map(Number); return blade(x, y, 17, 5.2, turn); }).join(''), fill })),
			{ d: dot(50, 52, 20), fill: '#7a3f1e' },
			{ d: 'M46.4 62H53.6L50 68.4z', fill: '#ffb52e' },
			{ d: 'M53 65.6C56.4 66.6 56.4 72.6 54 73.6C51.8 73 52 68.6 53 65.6z', fill: '#e5262f' },
			{ d: 'M44 71.6V80M40.6 82L44 79L47.4 82M56 71.6V80M52.6 82L56 79L59.4 82', line: bright ? '#ffb52e' : '#d98a14', width: 1.6 }
		]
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
	const ink = !event && look.foreground ? look.foreground : event === 'halloween' ? '#2a1238' : event === 'autumn' ? '#3a2408' : event === 'earth' || event === 'thanksgiving' ? '#ffffff' : inkOf(event ? (bright ? 'white' : 'black') : look.ink, look.colour);
	if (event) return { ink, under: [], over: [], ...DRESS[event](bright, look.open) };
	return { ink, under: ORNAMENT[look.ornament](ink), over: [] };
}

export const customIcon = (look: Look) => !!(look.picture || look.foreground || look.background);
export const sameIcon = (a: Look, b: Look) => iconId(a) === iconId(b) && a.foreground === b.foreground && a.background === b.background && a.picture === b.picture;
