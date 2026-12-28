import { describe, expect, it } from 'vitest';
import { cloth } from '../src/lib/cloth';
import { MOODS, channels, fromPixels, fromSeed, fromTitle, hourly, hslOf, lightOf, luminance, type Mood } from '../src/lib/light';
import { inks, quiet } from '../src/lib/marble';
import { PAPERS } from '../src/lib/sum';

const contrast = (a: number, b: number) => (Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05);
const hex = (h: string) => luminance([1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16)) as [number, number, number]);
const steps = (mood: Mood, light: boolean) => {
	const flat = channels(mood, light).map((v) => v * 255);
	return [0, 1, 2, 3, 4].map((i) => luminance(flat.slice(i * 3, i * 3 + 3) as [number, number, number]));
};
const everyone: Mood[] = [...Object.values(MOODS), ...['ada', 'bertrand', 'gottlob', 'x', 'moore'].map(fromSeed), ...['Emma', 'Dune', 'Moby Dick', 'Ulysses'].map(fromTitle)];
const picture = (...colours: [number, number, number][]) => Array.from({ length: 24 * 36 }, (_, i) => [...colours[i % colours.length], 255]).flat();

describe('the light behind a page', () => {
	it('never gets bright or dark enough to hide the words on it', () => {
		for (const mood of everyone) {
			// Tokens from app.css: --muted for the header over the hottest part, --hint for what lies lower.
			const dark = steps(mood, false);
			for (const l of dark) expect(contrast(l, hex('#bcb9b4'))).toBeGreaterThan(4.3);
			for (const l of dark.slice(0, 3)) expect(contrast(l, hex('#a19ea5'))).toBeGreaterThan(4.1);
			for (const l of steps(mood, true)) expect(contrast(l, hex('#524e46'))).toBeGreaterThan(5.5);
		}
	});

	it('is never orange, yellow or pink of its own accord', () => {
		const own = [...everyone, ...Array.from({ length: 200 }, (_, i) => fromSeed(`reader ${i}`))].flat();
		const all = [...own, ...Array.from({ length: 200 }, (_, i) => quiet(`reader ${i}`)).flat(), ...Object.values(PAPERS).flatMap(({ dye }) => dye ?? []), ...Array.from({ length: 100 }, (_, i) => cloth(`Book ${i}`).paper)];
		for (const colour of all) {
			const [h, s] = hslOf(colour);
			if (s > 0.1) expect(h >= 135 && h <= 285, `${colour} at ${Math.round(h)}`).toBe(true);
		}
	});
	it('leaves every colour there is to the faces', () => {
		const hues = Array.from({ length: 200 }, (_, i) => hslOf(inks(`reader ${i}`)[0])[0]);
		for (let from = 0; from < 360; from += 60) expect(hues.some((h) => h >= from && h < from + 60), `${from} and on`).toBe(true);
	});
	it('goes from blue to purple on the pages anybody opens first', () => {
		for (const mood of [MOODS.dawn, MOODS.day, MOODS.dusk, MOODS.night]) {
			const hues = mood.map((colour) => hslOf(colour)[0]);
			expect(Math.min(...hues)).toBeLessThan(250);
			expect(Math.max(...hues)).toBeGreaterThan(250);
		}
	});
	it('takes its colours from a cover, cool end first', () => {
		const mood = fromPixels(picture([20, 60, 200], [20, 60, 200], [220, 90, 30]))!;
		const [cool, hot] = [mood[1], mood[4]].map((h) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16)));
		expect(cool[2]).toBeGreaterThan(cool[0]);
		expect(hot[0]).toBeGreaterThan(hot[2]);
		expect(fromPixels(picture([120, 120, 122], [10, 10, 10]))).toBeNull();
	});

	it('follows the page, the book and the hour', () => {
		expect(lightOf('/shelf', {}, 12).mood).toBe(MOODS.shelf);
		expect(lightOf('/', {}, 6).mood).not.toEqual(lightOf('/', {}, 23).mood);
		expect(lightOf('/book/[olid]', { book: { title: 'Emma', cover: 'https://covers.test/1.jpg' } }, 12).cover).toBe('https://covers.test/1.jpg');
		// A page that failed to load has no data to go by.
		expect(lightOf('/[username]', {}, 12).mood).toBeTruthy();
		for (let h = 0; h < 24; h++) expect(hourly(h)).toHaveLength(5);
	});
});
