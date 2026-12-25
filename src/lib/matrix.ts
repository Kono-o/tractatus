import { generator } from './marble';

export interface Matrix {
	/** The lines that keep the cells apart, and how thick they are. */
	gaps: string;
	gap: number;
	/** Cells a little lighter than what is under them, a little more so, and a little darker. */
	light: string;
	bright: string;
	dark: string;
}

const grids = new Map<string, Matrix>();

/** How much of a cell's room is left empty around it. */
const GAP = 0.16;

/**
 * A field of small squares to lay over a sheet, `across` of them to its height, all one size and the
 * same distance apart. Which of them catch the light differs, and they gather towards one side: a
 * grid that is the same all over is wallpaper.
 */
export function matrix(seed: string, { ratio = 1, across = 12 }: { ratio?: number; across?: number } = {}): Matrix {
	const key = `${ratio}/${across}/${seed}`;
	const known = grids.get(key);
	if (known) return known;

	const random = generator(`${seed}#`);
	const width = 100 * ratio;
	const pitch = 100 / across;
	const gap = pitch * GAP;
	const side = pitch - gap;
	// Whole columns, with whatever is too much cut off both ends alike.
	const columns = Math.ceil(width / pitch - 0.001);
	const start = (width - columns * pitch) / 2;
	const n = (v: number) => +v.toFixed(2);

	const [angle, phase] = [random() * 6.28, random() * 6.28];
	const out: Matrix = { gaps: '', gap: n(gap), light: '', bright: '', dark: '' };
	for (let i = 0; i <= columns; i++) out.gaps += `M${n(start + i * pitch)} 0v100`;
	for (let j = 0; j <= across; j++) out.gaps += `M0 ${n(j * pitch)}h${n(width)}`;
	for (let j = 0; j < across; j++)
		for (let i = 0; i < columns; i++) {
			const [x, y] = [start + i * pitch, j * pitch];
			const cell = `M${n(x + gap / 2)} ${n(y + gap / 2)}h${n(side)}v${n(side)}h${n(-side)}z`;
			const [u, v] = [x / 100 - ratio / 2, y / 100 - 0.5];
			const here = 0.5 + 0.5 * Math.sin((u * Math.cos(angle) + v * Math.sin(angle)) * 4.2 + phase);
			const luck = random();
			if (luck < 0.1 + 0.3 * here) out[random() < 0.3 ? 'bright' : 'light'] += cell;
			else if (luck > 0.98 - 0.26 * (1 - here)) out.dark += cell;
		}
	if (grids.size > 400) grids.clear();
	grids.set(key, out);
	return out;
}
