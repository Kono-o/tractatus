import type { Year } from '$lib/api/schema';
import { onTheWay, rich } from './dye';
import { shortDate } from './format';
import { ICONS, STAMP, duotone, legible, perforated, sealing, type IconId } from './poster';
import { lengthOf, under, within, type Drawn } from './spread';
import { spread } from './sum';
import { made } from './texture';
import { EMBLEMS, type Thinker } from './year';

/** What the other slides of a year are made of, in the manner of the last one: labels, seals, stamps, a card and a calendar. */

const at = (n: number) => +n.toFixed(1);
const paper = (ink: string) => onTheWay(ink, '#fffefb', 0.955);
const written = (ink: string) => onTheWay(ink, '#0b0818', 0.82);
export const cloth = (ink: string) => rich(ink, 0.5, true);
const sign = (id: IconId, x: number, y: number, size: number, ink: string, stroke = 2) =>
	`<g transform="translate(${at(x)} ${at(y)}) scale(${(size / 24).toFixed(3)})" fill="none" stroke="${ink}" stroke-width="${stroke}" stroke-linecap="round" stroke-linejoin="round">${ICONS[id]}</g>`;

/** A strip of cloth with a few words sewn on, cut out at its end. */
export function label(text: string, ink: string, icon?: IconId): Drawn {
	const [fill, h, size] = [cloth(ink), 44, 22];
	const on = legible(fill);
	const from = icon ? 47 : 17;
	const w = Math.ceil(from + lengthOf(text, size, 'ui') + 36);
	const id = `label-${text.replace(/\W+/g, '-')}`;
	const shape = `<path d="M3 0H${w}l-13 ${h / 2} 13 ${h / 2}H3a3 3 0 0 1-3-3V3a3 3 0 0 1 3-3z"`;
	return {
		id, w, h, plates: [],
		art: `<defs>${made(id, 'cloth')}</defs>${shape} fill="${fill}"/>${shape} fill="url(#${id})"/><path d="M5 5H${w - 14}M5 ${h - 5}H${w - 14}" stroke="${on}" stroke-opacity=".4" stroke-width="1.4" stroke-dasharray="5 4"/>${icon ? sign(icon, 14, 10, 24, on) : ''}`,
		words: [{ x: from, y: 30, size, text, ink: on, face: 'ui' }]
	};
}

/** The seal of the last slide, with a sign and a word or two on it. */
export function seal(text: string, ink: string, icon: IconId): Drawn {
	const fill = rich(ink, 0.47, true);
	const on = legible(fill);
	return {
		id: 'seal', w: 130, h: 130, tilt: 12, plates: [],
		art: `${under('seal', '<circle cx="65" cy="65" r="58"/>')}${sealing(fill)}<circle cx="65" cy="65" r="49" fill="none" stroke="${on}" stroke-opacity=".5" stroke-width="2" stroke-dasharray="4 4.55"/>${sign(icon, 48, 27, 34, on, 1.8)}`,
		words: [{ x: 65, y: 92, size: at(within(text, 31, 82)), text, ink: on, face: 'title', from: 'middle' }]
	};
}

/** Somebody on a stamp: a portrait that fills it, or with `round` a face on a field of colour. */
export function stamp(name: string, note: string, ink: string, round = false): Drawn {
	const { w, h } = STAMP;
	const [dark] = duotone(ink);
	const edge = perforated(w, h);
	return {
		id: 'stamp', w, h, tilt: -4,
		art: `<defs>${made('stamp-paper', 'paper', 40, 90)}</defs>${under('stamp', `<path d="${edge}"/>`)}<path d="${edge}" fill="#fbfaff"/><path d="${edge}" fill="url(#stamp-paper)"/><rect x="19" y="19" width="176" height="174" fill="${cloth(ink)}"/>`,
		plates: [round ? { x: 33, y: 32, w: 148, h: 148, round: 74 } : { x: 19, y: 19, w: 176, h: 174 }],
		words: [
			{ x: 19, y: 223, size: at(within(name, 27, 176)), text: name, ink: dark, face: 'title' },
			{ x: 19, y: 246, size: 18.5, text: note, ink: onTheWay(dark, '#ffffff', 0.24), face: 'ui' }
		]
	};
}

/** Whom they read like: a portrait in a frame, the name under it, and pressed into the paper what they are known by. */
export function likeness({ id, name, kind }: Thinker, inks: readonly string[]): Drawn {
	const [w, h] = [500, 700];
	const [ink, fill] = [written(inks[0]), rich(inks[1], 0.47, true)];
	const line = cloth(inks[0]);
	const arch = (out: number) => `M${84 - out} ${464 + out}V${226}A${166 + out} ${166 + out} 0 0 1 ${416 + out} 226V${464 + out}Z`;
	const corner = (x: number, y: number, turn: number) => `<path transform="translate(${x} ${y}) rotate(${turn})" d="M0 34V10Q10 10 10 0H34M0 20Q20 20 20 0" fill="none" stroke="${line}" stroke-width="2"/>`;
	return {
		id: 'likeness', w, h,
		art: `<defs>${made('likeness-paper', 'paper', 30, 60, 2)}</defs><rect width="${w}" height="${h}" rx="26" fill="${paper(inks[0])}"/><rect width="${w}" height="${h}" rx="26" fill="url(#likeness-paper)"/>` +
			`<rect x="22" y="22" width="${w - 44}" height="${h - 44}" rx="8" fill="none" stroke="${line}" stroke-width="2.4"/>${corner(32, 32, 0)}${corner(w - 32, 32, 90)}${corner(w - 32, h - 32, 180)}${corner(32, h - 32, 270)}` +
			`<path d="${arch(12)}" fill="${line}"/><path d="${arch(7)}" fill="none" stroke="${legible(line)}" stroke-opacity=".6" stroke-width="1.6"/>`,
		plates: [{ x: 84, y: 60, w: 332, h: 404, round: 166, arch: true }],
		over: `${under('likeness', '<circle cx="404" cy="452" r="56"/>')}<g transform="translate(339 387)">${sealing(fill)}<circle cx="65" cy="65" r="50" fill="none" stroke="${legible(fill)}" stroke-opacity=".5" stroke-width="2" stroke-dasharray="4 4.55"/><path transform="translate(33 32) scale(1.34)" d="${EMBLEMS[id]}" fill="none" stroke="${legible(fill)}" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"/></g>`,
		words: [
			{ x: w / 2, y: 574, size: at(within(name, 66, w - 110)), text: name, ink, face: 'title', from: 'middle' },
			{ x: w / 2, y: 618, size: at(within(kind, 27, w - 120, 'ui')), text: kind, ink: onTheWay(ink, '#ffffff', 0.26), face: 'ui', from: 'middle' }
		]
	};
}

/** The year on the wall, with every day that something was done on inked in, larger the more it was. So many months stand side by side. */
export function calendar(y: Year, inks: readonly string[], across: number): Drawn {
	const year = y.year!;
	const days = y.days.calendar ?? {};
	const most = Math.max(1, ...Object.values(days));
	const [cell, gap, side, top] = [35, 40, 44, 128];
	const [wide, high] = [cell * 7, 44 + cell * 6];
	const down = 12 / across;
	const w = side * 2 + wide * across + gap * (across - 1);
	const h = top + high * down + 22 * (down - 1) + 26;
	const ink = written(inks[0]);
	const head = rich(inks[0], 0.47, true);
	const tints = spread(inks, 12).map((one) => rich(one, 0.6, true));
	const { busiest, streak } = y.days;
	const words: Drawn['words'] = [{ x: side, y: 78, size: 62, text: String(year), ink: legible(head), face: 'title' }];
	const said = streak && streak.days > 2 ? `${streak.days} days in a row` : busiest ? `Busiest on ${shortDate(busiest.day)}` : '';
	if (said) words.push({ x: w - side, y: 70, size: 29, text: said, ink: legible(head), face: 'ui', from: 'end' });
	let art = '';
	for (let m = 0; m < 12; m++) {
		const [x, z] = [side + (m % across) * (wide + gap), top + Math.floor(m / across) * (high + 22)];
		words.push({ x, y: z + 30, size: 31, text: ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'][m], ink, face: 'title' });
		const first = (new Date(Date.UTC(year, m, 1)).getUTCDay() + 6) % 7;
		let rest = '';
		for (let d = 0; d < new Date(Date.UTC(year, m + 1, 0)).getUTCDate(); d++) {
			const day = `${year}-${String(m + 1).padStart(2, '0')}-${String(d + 1).padStart(2, '0')}`;
			const [cx, cy] = [x + ((first + d) % 7) * cell + cell / 2 - 5, z + 44 + Math.floor((first + d) / 7) * cell + cell / 2];
			const things = days[day];
			if (!things) {
				rest += `M${cx} ${cy}h0`;
				continue;
			}
			// Nobody inks in the same dot twice.
			const r = 10.5 + 5 * Math.sqrt(things / most);
			const [a, b] = [((d * 7 + m * 3) % 5) / 5 - 0.4, ((d * 3 + m * 5) % 7) / 7 - 0.4];
			art += `<ellipse class="day" style="--w:${m * 3 + Math.floor(d / 7)}" cx="${at(cx + a)}" cy="${at(cy + b)}" rx="${at(r + b)}" ry="${at(r + a)}" fill="${tints[m]}"/>`;
			if (busiest?.day === day) art += `<path d="M${cx - 15} ${cy - 13}C${cx + 2} ${cy - 27} ${cx + 27} ${cy - 15} ${cx + 22} ${cy + 6}S${cx - 14} ${cy + 27} ${cx - 21} ${cy + 7}S${cx - 6} ${cy - 24} ${cx + 13} ${cy - 20}" fill="none" stroke="${ink}" stroke-width="3" stroke-linecap="round"/>`;
		}
		art += `<path d="${rest}" stroke="${ink}" stroke-width="9" stroke-linecap="round" opacity=".15"/>`;
	}
	const sheet = `<rect width="${w}" height="${h}" rx="16"`;
	return {
		id: 'calendar', w, h, plates: [], words,
		art: `<defs>${made('calendar-paper', 'paper', 0, 0, 2.4)}</defs>${under('calendar', `${sheet}/>`)}<g transform="translate(0 9)">${sheet} fill="${onTheWay(paper(inks[0]), ink, 0.24)}"/></g><g transform="translate(0 4.5)">${sheet} fill="${onTheWay(paper(inks[0]), ink, 0.12)}"/></g>${sheet} fill="${paper(inks[0])}"/>` +
			`<path d="M0 100V16A16 16 0 0 1 16 0H${w - 16}a16 16 0 0 1 16 16v84z" fill="${head}"/>${sheet} fill="url(#calendar-paper)"/><path d="M0 100h${w}v8H0z" fill="#000" opacity=".1"/>` +
			Array.from({ length: across * 2 }, (_, i) => at(w * ((i + 0.5) / (across * 2)))).map((x) => `<circle cx="${x}" cy="17" r="8" fill="#000" opacity=".42"/><rect x="${x - 5}" y="-16" width="10" height="36" rx="5" fill="#f3f2f8"/>`).join('') + art
	};
}

/** What keeps a sheet where it is. */
export function tape(ink: string): Drawn {
	const strip = (fill: string) => `<path d="M2 0H148l-3 7 4 6-4 7 3 7-2 7H3l3-7-5-7 4-6-4-7z" ${fill}/>`;
	return { id: 'tape', w: 150, h: 34, tilt: 2.6, plates: [], words: [], art: `<defs>${made('strip', 'cloth')}</defs>${strip(`fill="${rich(ink, 0.62, true)}" opacity=".88"`)}${strip('fill="url(#strip)"')}` };
}
