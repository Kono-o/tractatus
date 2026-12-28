import { describe, expect, it } from 'vitest';
import { asChosen, hsl, hslOf, luminance, type Mood } from '../src/lib/light';
import { FEWEST, GAP, MOST, RAMPS, add, chance, colourAt, evenly, isLight, moodOf, move, rampFrom, remove, strip } from '../src/lib/ramps';

const contrast = (a: number, b: number) => (Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05);
const bright = (hex: string) => luminance([1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16)) as [number, number, number]);
const steps = (mood: Mood, light: boolean) => {
	const flat = asChosen(mood, light).map((v) => v * 255);
	return [0, 1, 2, 3, 4].map((i) => luminance(flat.slice(i * 3, i * 3 + 3) as [number, number, number]));
};
/** The same luck every time. */
const dice = (seed: number) => () => ((seed = (seed * 16807) % 2147483647) - 1) / 2147483646;

describe('a light of one’s own', () => {
	it('goes through its points, and stays as it is beyond them', () => {
		const ramp = [{ at: 0.2, hex: '#ff0000' }, { at: 0.8, hex: '#0000ff' }];
		expect([0, 0.2, 0.8, 1].map((at) => colourAt(ramp, at))).toEqual(['#ff0000', '#ff0000', '#0000ff', '#0000ff']);
		// Halfway from red to blue is a purple.
		expect(Math.abs(hslOf(colourAt(ramp, 0.5))[0] - 290)).toBeLessThan(25);
		for (const { ramp } of RAMPS) expect(moodOf(ramp)).toEqual(ramp.map((stop) => stop.hex));
		expect(strip(RAMPS[0].ramp)).toMatch(/^linear-gradient\(to right, #101a9c 0\.0%, .* #7a66f5 100\.0%\)$/);
	});

	it('never hides the words on it, whatever is chosen', () => {
		const flat = ['#ffffff', '#000000', '#ffff00', '#00ff00', '#00ffff', '#ff00ff', '#808080'].map((hex) => [hex, hex, hex, hex, hex] as unknown as Mood);
		const all = [...RAMPS.map(({ ramp }) => moodOf(ramp)), ...flat, ...Array.from({ length: 40 }, (_, i) => moodOf(chance(dice(i + 1))))];
		for (const mood of all) {
			for (const l of steps(mood, false)) expect(contrast(l, bright('#bcb9b4'))).toBeGreaterThan(4.3);
			for (const l of steps(mood, true)) expect(contrast(l, bright('#524e46'))).toBeGreaterThan(5.5);
		}
	});

	it('shows what was asked for', () => {
		const hues = (hex: string, light: boolean) => {
			const [r, g, b] = asChosen([hex, hex, hex, hex, hex] as unknown as Mood, light).slice(12).map((v) => Math.round(v * 255).toString(16).padStart(2, '0'));
			return hslOf(`#${r}${g}${b}`);
		};
		for (const h of [0, 40, 60, 120, 200, 280, 340]) for (const light of [true, false]) {
			const off = Math.abs(hues(hsl(h, 0.8, 0.55), light)[0] - h);
			expect(Math.min(off, 360 - off), `${h}`).toBeLessThan(12);
		}
		// Grey stays grey, and black goes out.
		expect(hues('#808080', false)[1]).toBeLessThan(0.05);
		expect(steps(['#000000', '#000000', '#000000', '#000000', '#000000'], false)[4]).toBeLessThan(0.001);
	});

	it('is changed a point at a time', () => {
		const ramp = evenly(['#000000', '#ff0000', '#ffffff']);
		// Nobody overtakes anybody.
		expect(move(ramp, 1, 2)[1].at).toBeCloseTo(1 - GAP);
		expect(move(ramp, 1, -1)[1].at).toBeCloseTo(GAP);
		expect(move(ramp, 0, 0.3)[0].at).toBe(0.3);
		const more = add(ramp, 0.75)!;
		expect(more.i).toBe(2);
		expect(more.ramp[2].hex).toBe(colourAt(ramp, 0.75));
		expect(add(ramp, 0.52)).toBeNull();
		expect(add(evenly(['#000000', '#000000', '#000000', '#000000', '#000000']), 0.6)).toBeNull();
		expect(remove(ramp, 1)).toHaveLength(2);
		expect(remove(remove(ramp, 1), 0)).toHaveLength(FEWEST);
	});

	it('is only taken from storage when it is one', () => {
		for (const { ramp } of RAMPS) expect(rampFrom(JSON.parse(JSON.stringify(ramp)))).toEqual(ramp);
		const no = [null, 'x', [], [{ at: 0, hex: '#000000' }], [{ at: 0.5, hex: '#000000' }, { at: 0.2, hex: '#ffffff' }], [{ at: 0, hex: 'red' }, { at: 1, hex: '#ffffff' }], [{ at: 0, hex: '#000000' }, { at: 'x', hex: '#ffffff' }], [null, null], Array(MOST + 1).fill({ at: 0.5, hex: '#000000' })];
		for (const kept of no) expect(rampFrom(kept), JSON.stringify(kept)).toBeNull();
		expect(['own', 'mine', 'tide', 'x', null].map(isLight)).toEqual([true, true, true, false, false]);
	});

	it('can be left to chance', () => {
		for (let i = 1; i < 30; i++) expect(rampFrom(chance(dice(i)))).toHaveLength(5);
	});
});
