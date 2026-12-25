import { generator } from './marble';

export interface Matrix {
	/** SVG on a square 100 high and `100 * ratio` wide. `id` keeps its pattern apart from others on the page. */
	draw: (id: string) => string;
	/** The cells that differ from the rest, each as its corner, and what all of them have in common. */
	cells: Record<'light' | 'bright' | 'dark', [x: number, y: number][]>;
	pitch: number;
	side: number;
}

const grids = new Map<string, Matrix>();

/** How much of a cell's room it fills, and how round its corners are. */
const [FILL, ROUND] = [0.46, 0.32];
/** Each kind's strength, meant for mixing by overlay. It is there to be found, not to be seen. */
const [ALL, LIGHT, BRIGHT, DARK] = [0.07, 0.07, 0.15, 0.09];

/**
 * A field of small rounded squares to lay over a sheet, like the dots of a display, `across` of them to
 * its height. Which of them are lit differs, and they gather towards one side: a grid that is the same
 * all over is wallpaper.
 */
export function matrix(seed: string, { ratio = 1, across = 18 }: { ratio?: number; across?: number } = {}): Matrix {
	const key = `${ratio}/${across}/${seed}`;
	const known = grids.get(key);
	if (known) return known;

	const random = generator(`${seed}#`);
	const width = 100 * ratio;
	const n = (v: number) => +v.toFixed(2);
	const pitch = 100 / across;
	const side = pitch * FILL;
	const round = side * ROUND;
	// Whole columns, with whatever is too much cut off both ends alike.
	const columns = Math.ceil(width / pitch - 0.001);
	const start = (width - columns * pitch) / 2;
	const inset = (pitch - side) / 2;

	const [angle, phase] = [random() * 6.28, random() * 6.28];
	const cells: Matrix['cells'] = { light: [], bright: [], dark: [] };
	for (let j = 0; j < across; j++)
		for (let i = 0; i < columns; i++) {
			const [x, y] = [start + i * pitch, j * pitch];
			const [u, v] = [x / 100 - ratio / 2, y / 100 - 0.5];
			const here = 0.5 + 0.5 * Math.sin((u * Math.cos(angle) + v * Math.sin(angle)) * 4.2 + phase);
			const luck = random();
			if (luck < 0.04 + 0.26 * here) cells[random() < 0.3 ? 'bright' : 'light'].push([x + inset, y + inset]);
			else if (luck > 0.99 - 0.14 * (1 - here)) cells.dark.push([x + inset, y + inset]);
		}

	// A square with a thick round-cornered outline is a rounded square, in a third of the letters.
	const [inner, line] = [n(side - 2 * round), n(2 * round)];
	const path = (kind: keyof typeof cells, colour: string, opacity: number) => `<path d="${cells[kind].map(([x, y]) => `M${n(x + round)} ${n(y + round)}h${inner}v${inner}h-${inner}z`).join('')}" fill="${colour}" stroke="${colour}" stroke-width="${line}" stroke-linejoin="round" opacity="${opacity}"/>`;
	const drawn = path('light', '#fff', LIGHT) + path('bright', '#fff', BRIGHT) + path('dark', '#000', DARK);
	const out: Matrix = {
		cells,
		pitch,
		side,
		draw: (id) => `<pattern id="${id}" x="${n(start)}" width="${+pitch.toFixed(4)}" height="${+pitch.toFixed(4)}" patternUnits="userSpaceOnUse"><rect x="${n(inset)}" y="${n(inset)}" width="${n(side)}" height="${n(side)}" rx="${n(round)}" fill="#fff"/></pattern><path d="M0 0h${n(width)}v100H0z" fill="url(#${id})" opacity="${ALL}"/>${drawn}`
	};
	if (grids.size > 400) grids.clear();
	grids.set(key, out);
	return out;
}
