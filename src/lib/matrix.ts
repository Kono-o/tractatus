import { generator } from './marble';

export interface Matrix {
	/** The hairlines between cells. */
	gaps: string;
	/** Cells a little lighter than what is under them, a little more so, and a little darker. */
	light: string;
	bright: string;
	dark: string;
}

const grids = new Map<string, Matrix>();

/**
 * A field of small uneven cells to lay over a sheet, `across` of them to its height. They come in
 * blocks, each cut its own way, and gather towards one side: a grid that is the same all over is
 * wallpaper.
 */
export function matrix(seed: string, { ratio = 1, across = 12 }: { ratio?: number; across?: number } = {}): Matrix {
	const key = `${ratio}/${across}/${seed}`;
	const known = grids.get(key);
	if (known) return known;

	const random = generator(`${seed}#`);
	const width = 100 * ratio;
	const inBlock = across < 8 ? 2 : 4;
	const down = Math.round(across / inBlock);
	const along = Math.max(1, Math.round((width / 100) * down));
	const [blockW, blockH] = [width / along, 100 / down];
	const n = (v: number) => +v.toFixed(1);
	/** Where a block is cut: `inBlock` parts, none of them the same size as the next. */
	const cuts = (from: number, length: number) => {
		const parts = Array.from({ length: inBlock }, () => 0.72 + random() * 0.56);
		const whole = parts.reduce((a, b) => a + b);
		let at = from;
		return parts.map((part) => {
			const size = (part / whole) * length;
			at += size;
			return [at - size, size] as const;
		});
	};

	const [angle, phase] = [random() * 6.28, random() * 6.28];
	const out: Matrix = { gaps: '', light: '', bright: '', dark: '' };
	for (let j = 0; j < down; j++)
		for (let i = 0; i < along; i++) {
			const [columns, rows] = [cuts(i * blockW, blockW), cuts(j * blockH, blockH)];
			// The first cut of a block is its own edge, and the last edge is the next block's.
			for (const [x] of columns) out.gaps += `M${n(x)} ${n(j * blockH)}v${n(blockH)}`;
			for (const [y] of rows) out.gaps += `M${n(i * blockW)} ${n(y)}h${n(blockW)}`;
			for (const [y, h] of rows)
				for (const [x, w] of columns) {
					const cell = `M${n(x)} ${n(y)}h${n(w)}v${n(h)}h${n(-w)}z`;
					const [u, v] = [x / 100 - ratio / 2, y / 100 - 0.5];
					const here = 0.5 + 0.5 * Math.sin((u * Math.cos(angle) + v * Math.sin(angle)) * 4.2 + phase);
					const luck = random();
					if (luck < 0.1 + 0.3 * here) out[random() < 0.3 ? 'bright' : 'light'] += cell;
					else if (luck > 0.98 - 0.26 * (1 - here)) out.dark += cell;
				}
		}
	if (grids.size > 400) grids.clear();
	grids.set(key, out);
	return out;
}
