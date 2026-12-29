/**
 * Draws the materials that lie over what is on the slides of a year: creased paper and woven cloth.
 * Each is a small tile without a seam, black where it is in the shade and white where it is lit, so
 * that it goes over any colour: `node scripts/textures.ts`, and the tiles are in src/lib/textures.
 */
import { writeFileSync } from 'node:fs';
import { crc32, deflateSync } from 'node:zlib';

let luck = 20;
const next = () => ((luck = (Math.imul(luck, 1103515245) + 12345) & 0x7fffffff) >>> 8) / 0x7fffff;

/** Grey with a share of opacity, in as few steps as do, and `strong` at the most. `shade` is from -1 to 1. */
function tile(name: string, size: number, shade: (x: number, y: number) => number, steps: number, strong: number) {
	const row = size * 2 + 1;
	const raw = Buffer.alloc(row * size);
	for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) {
		const s = Math.max(-1, Math.min(1, shade(x, y)));
		const at = y * row + 1 + x * 2;
		raw[at] = s > 0 ? 255 : 0;
		raw[at + 1] = Math.round((Math.round(Math.abs(s) * steps) / steps) * strong * 255);
	}
	const chunk = (type: string, data: Buffer) => {
		const body = Buffer.concat([Buffer.from(type), data]);
		const [long, sum] = [Buffer.alloc(4), Buffer.alloc(4)];
		long.writeUInt32BE(data.length);
		sum.writeUInt32BE(crc32(body));
		return Buffer.concat([long, body, sum]);
	};
	const head = Buffer.alloc(13);
	head.writeUInt32BE(size, 0);
	head.writeUInt32BE(size, 4);
	head.set([8, 4, 0, 0, 0], 8);
	const png = Buffer.concat([Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), chunk('IHDR', head), chunk('IDAT', deflateSync(raw, { level: 9 })), chunk('IEND', Buffer.alloc(0))]);
	writeFileSync(new URL(`../src/lib/textures/${name}.png`, import.meta.url), png);
	console.log(name, png.length);
}

/* Paper that was crumpled and laid flat again. Every fold is a long bent line with a slope on either side, and none goes all the way across. */
const SIZE = 384;
/** Slow and without a seam, about -1 to 1. */
const drift = (most: number) => {
	const waves = Array.from({ length: 7 }, () => [Math.round((next() * 2 - 1) * most), Math.round((next() * 2 - 1) * most), next()]);
	return (x: number, y: number) => waves.reduce((sum, [i, j, from]) => sum + Math.sin(((i * x + j * y) / SIZE + from) * Math.PI * 2), 0) / 2.6;
};
const folds = Array.from({ length: 13 }, (_, n) => {
	const [most, turn] = [n < 5 ? 2 : n < 9 ? 4 : 7, n * 2.4 + next() * 0.4];
	const [i, j] = [Math.round(Math.cos(turn) * most), Math.round(Math.sin(turn) * most)];
	return { i, j, from: next(), bend: drift(3), there: drift(n < 5 ? 2 : 4), lean: 0.35 + 0.65 * Math.abs(i * 0.8 + j * 0.6) / Math.hypot(i, j), share: n < 5 ? 0.34 : n < 9 ? 0.26 : 0.17, sharp: SIZE / Math.hypot(i, j) };
});
tile('paper', SIZE, (x, y) => {
	let sum = 0;
	for (const { i, j, from, bend, there, lean, share, sharp } of folds) {
		const along = (i * x + j * y) / SIZE + from + bend(x, y) * 0.09;
		// How far to the nearest fold, in dots, and which side of it this is.
		const at = along - Math.floor(along);
		const [near, side] = at < 0.25 ? [at, 1] : at < 0.75 ? [Math.abs(at - 0.5), at < 0.5 ? 1 : -1] : [1 - at, -1];
		const far = near * sharp;
		const strong = Math.max(0, Math.min(1, there(x, y) * 0.8 + 0.42));
		// The slope is steepest at the fold and soon as flat as the rest.
		sum += share * strong * (side * lean * Math.min(1, far / 1.6) * (0.35 + 0.65 * Math.exp(-far / 26)) * 1.5 + 0.55 * Math.exp(-((far / 1.1) ** 2)) * (at < 0.25 || at > 0.75 ? 1 : -1));
	}
	// Most paper is so light that only shade is seen on it.
	return sum * 0.72 - 0.3 + (next() - 0.5) * 0.16;
}, 20, 0.105);

/* Cloth: threads over and under each other, none quite as thick as the next. */
const threads = Array.from({ length: 48 }, () => [next(), next()]);
tile('cloth', 144, (x, y) => {
	const [i, j] = [Math.floor(x / 3), Math.floor(y / 3)];
	const over = (i + j) % 2;
	const round = over ? [0.1, 0.55, -0.35][y % 3] : [0.1, 0.4, -0.5][x % 3];
	return round * (0.7 + 0.6 * (over ? threads[j][0] : threads[i][1])) + (threads[j][0] - 0.5) * 0.5 + (threads[i][1] - 0.5) * 0.5 + (next() - 0.5) * 0.25;
}, 12, 0.16);
