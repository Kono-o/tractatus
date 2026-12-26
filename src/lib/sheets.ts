import { cellOf, marble, phaseOf } from './marble';
import { brush, isStill, setUp, use, type Bench, type Values } from './paint';
import { prefs } from './stores/prefs.svelte';

/**
 * The paper behind faces and names. All that is in sight is drawn on one plate out of sight, five times
 * a second, and every picture dissolves into the next until the one after it is there. The browser does
 * the dissolving by itself, at the full rate of the screen and whatever the page is busy with. This far
 * out of focus, and with a grain that stays where it is, nobody can tell it from movement.
 *
 * Each paper is two canvases. The one on top comes and goes like a tide, for all of them at once and by
 * the clock of the page, and whichever is out of sight for an instant gets the next picture.
 */

/** Milliseconds from one picture to the next. At every multiple of it, one of the two is out of sight. */
const STEP = 200;

/** Whose it is, and what it is coloured with if not with its own inks. */
export interface Paper {
	seed: string;
	dye?: readonly string[];
}
interface Hung extends Paper {
	/** The one below, and the one on it that comes and goes. */
	layers: [HTMLCanvasElement, HTMLCanvasElement];
	/** Which of them is to be seen while there is no tide. */
	top: 0 | 1;
	tide?: Animation;
	width: number;
	height: number;
	seen: boolean;
	/** It has shown a picture of this size. */
	shown: boolean;
	next?: Piece;
	drawn: () => void;
}
/** Part of what was read from the plate. */
interface Piece {
	all: ImageData;
	x: number;
	y: number;
	w: number;
	h: number;
}

const hung = new Map<Element, Hung>();
/** All papers are at the same moment, so that someone's face is the same one wherever it is on the page. */
let beat = 0;

/* ── The plate ──────────────────────────────────────────────────────────── */

let plate: OffscreenCanvas | undefined;
let bench: Bench | null = null;
let cuts: (Omit<Piece, 'all'> & { of: Hung[] })[] = [];

/** Null when there is no way to draw, or not yet. */
function ready(): Bench | null {
	if (typeof OffscreenCanvas === 'undefined') return null;
	bench ??= setUp((plate ??= new OffscreenCanvas(512, 512)), true);
	return bench && !bench.lost && brush(bench, 'marble') ? bench : null;
}
/** Whether it is worth asking again. */
const coming = () => Boolean(bench && (bench.lost || bench.coming.marble));

/** Twice as fine as the page at most, and coarser for one that fills a wall. */
const fineness = (width: number, height: number) => Math.min(2, Math.max(1, devicePixelRatio || 1), Math.max(1, Math.sqrt(500_000 / (width * height))));

/** Draws them as they are at this moment. What was on the plate has to be off it. */
function print({ gl }: Bench, papers: Hung[]): void {
	const surface = plate!;
	const wanted = new Map<string, Hung[]>();
	for (const one of papers) {
		const key = `${one.dye ?? ''}/${one.seed}/${one.width}x${one.height}`;
		wanted.get(key)?.push(one) ?? wanted.set(key, [one]);
	}
	let [x, y, row, wide] = [0, 0, 0, surface.width];
	cuts = [...wanted.values()].sort(([a], [b]) => b.height - a.height).map((of) => {
		const { width, height } = of[0];
		const scale = fineness(width, height);
		const [w, h] = [Math.ceil(width * scale), Math.ceil(height * scale)];
		if (x && x + w > wide) [x, y, row] = [0, y + row, 0];
		const cut = { x, y, w, h, of };
		wide = Math.max(wide, w);
		x += w;
		row = Math.max(row, h);
		return cut;
	});
	// Only ever made larger, and seldom.
	if (surface.width < wide) surface.width = wide;
	if (surface.height < y + row) surface.height = y + row;
	for (const { x, y, w, h, of: [{ seed, dye, width, height }] } of cuts) {
		gl.viewport(x, y, w, h);
		// Upside down, since that is how it is read back.
		use(bench!, 'marble', { ...bed(gl, { seed, dye }), cell: cellOf(height), phase: phaseOf(seed), time: beat, size: [width, height] }, -1);
		gl.drawArrays(gl.TRIANGLES, 0, 3);
	}
}

/** Takes what was drawn off the plate. A step later the graphics card is long done with it, and nothing has to wait. */
function collect({ gl }: Bench): void {
	if (!cuts.length) return;
	const [wide, high] = [Math.max(...cuts.map((c) => c.x + c.w)), Math.max(...cuts.map((c) => c.y + c.h))];
	const all = new ImageData(wide, high);
	gl.readPixels(0, 0, wide, high, gl.RGBA, gl.UNSIGNED_BYTE, new Uint8Array(all.data.buffer));
	for (const { of, ...at } of cuts) for (const one of of) one.next = { all, ...at };
	cuts = [];
}

function put(canvas: HTMLCanvasElement, { all, x, y, w, h }: Piece): void {
	if (canvas.width !== w) canvas.width = w;
	if (canvas.height !== h) canvas.height = h;
	canvas.getContext('2d', { willReadFrequently: true })?.putImageData(all, -x, -y, x, y, w, h);
}

/** A paper is out of focus, so sixteen dots to its height are plenty: the shader makes them soft. The rest is what moves into sight. */
const [DOTS, SPARE] = [16, 5];
const WHOLE = DOTS + SPARE * 2;
let beds = new Map<string, WebGLTexture>();
let bedsOf: Bench['brushes'] | undefined;

function bed(gl: WebGLRenderingContext, { seed, dye }: Paper): Values {
	// A phone that took everything away has taken these too.
	if (bedsOf !== bench!.brushes) [beds, bedsOf] = [new Map(), bench!.brushes];
	const key = `${dye ?? ''}/${seed}`;
	let texture = beds.get(key);
	if (texture) gl.bindTexture(gl.TEXTURE_2D, texture);
	else {
		if (beds.size > 80) {
			for (const old of beds.values()) gl.deleteTexture(old);
			beds.clear();
		}
		const canvas = document.createElement('canvas');
		canvas.width = canvas.height = WHOLE;
		const ctx = canvas.getContext('2d', { willReadFrequently: true })!;
		ctx.setTransform(DOTS / 100, 0, 0, DOTS / 100, SPARE, SPARE);
		marble(seed, dye).paint(ctx, (SPARE / DOTS) * 100);
		texture = gl.createTexture()!;
		beds.set(key, texture);
		gl.bindTexture(gl.TEXTURE_2D, texture);
		gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGB, gl.RGB, gl.UNSIGNED_BYTE, canvas);
		for (const side of [gl.TEXTURE_WRAP_S, gl.TEXTURE_WRAP_T]) gl.texParameteri(gl.TEXTURE_2D, side, gl.CLAMP_TO_EDGE);
		for (const filter of [gl.TEXTURE_MIN_FILTER, gl.TEXTURE_MAG_FILTER]) gl.texParameteri(gl.TEXTURE_2D, filter, gl.LINEAR);
	}
	return { texels: [WHOLE, WHOLE], margin: [SPARE / WHOLE, SPARE / WHOLE] };
}

/* ── The clock ──────────────────────────────────────────────────────────── */

let timer: ReturnType<typeof setTimeout> | undefined;
let asked = false;

/** So long before the tide turns, the frame that comes next is the one closest to it. */
const AHEAD = 10;
/** Wakes up for the next turn that there is still time for. */
function next(): void {
	if (timer !== undefined) return;
	const from = performance.now() + AHEAD;
	timer = setTimeout(() => requestAnimationFrame(turn), Math.ceil(from / STEP) * STEP - from);
}

function rise(one: Hung): void {
	if (one.tide || !one.shown) return;
	const [under, over] = one.layers;
	// The same on both at first, and then it does not matter how high the tide is.
	(one.top ? under : over).getContext('2d')!.drawImage(one.layers[one.top], 0, 0);
	one.tide = over.animate({ opacity: [0, 1] }, { duration: STEP, iterations: Infinity, direction: 'alternate' });
	one.tide.startTime = 0;
}
function settle(one: Hung): void {
	if (!one.tide) return;
	one.top = Math.round(one.tide.effect?.getComputedTiming().progress ?? 0) as 0 | 1;
	one.layers[1].style.opacity = `${one.top}`;
	one.tide.cancel();
	one.tide = one.next = undefined;
}

/** Sets those in sight going, and lets the others rest. */
export function wakeSheets(): void {
	const still = isStill();
	for (const one of hung.values()) (one.seen && !still ? rise : settle)(one);
	if (!still && !document.hidden && [...hung.values()].some((one) => one.tide)) next();
}

function turn(now: number): void {
	timer = undefined;
	const moving = [...hung.values()].filter((one) => one.tide);
	if (document.hidden || isStill() || !moving.length) return wakeSheets();
	const at = Math.round(now / STEP);
	const b = ready();
	// Too late, and it would be seen to jump. Better that it goes back to where it was, which nobody notices.
	if (b && Math.abs(now - at * STEP) < STEP * 0.15) {
		collect(b);
		for (const one of moving) {
			if (one.next) put(one.layers[at % 2 ? 0 : 1], one.next);
			one.next = undefined;
		}
		beat += (STEP / 1000) * (prefs.motion === 'calm' ? 0.45 : 1);
		print(b, moving);
	}
	next();
}

/** For those with nothing to show yet, which cannot wait for the next step. */
function begin(): void {
	asked = false;
	const bare = [...hung.values()].filter((one) => !one.shown && one.width);
	if (!bare.length) return;
	const b = ready();
	if (!b) return void (coming() && setTimeout(ask, bench!.lost ? 500 : 0));
	collect(b);
	print(b, bare);
	collect(b);
	for (const one of bare) {
		for (const layer of one.layers) put(layer, one.next!);
		one.next = undefined;
		one.shown = true;
		one.drawn();
	}
	wakeSheets();
}
function ask(): void {
	if (!asked) asked = Boolean(requestAnimationFrame(begin));
}

let watch: IntersectionObserver | undefined;

/** Puts somebody's paper in a frame, at whatever size that has. `drawn` is called once there is a picture. */
export function hang(frame: HTMLElement, paper: Paper, drawn: () => void): () => void {
	if (!watch) {
		watch = new IntersectionObserver((entries) => {
			for (const { target, isIntersecting } of entries) {
				const one = hung.get(target);
				if (one) one.seen = isIntersecting;
			}
			wakeSheets();
		});
		document.addEventListener('visibilitychange', wakeSheets);
	}
	const layer = () => frame.appendChild(document.createElement('canvas'));
	const one: Hung = { ...paper, layers: [layer(), layer()], top: 0, width: 0, height: 0, seen: false, shown: false, drawn };
	one.layers[1].style.opacity = '0';
	hung.set(frame, one);
	const sizing = new ResizeObserver(([{ contentRect: box }]) => {
		const [width, height] = [Math.round(box.width), Math.round(box.height)];
		if (!width || !height || (width === one.width && height === one.height)) return;
		// What is there is stretched until the right one has come.
		Object.assign(one, { width, height, shown: false, next: undefined });
		ask();
	});
	sizing.observe(frame);
	watch.observe(frame);
	return () => {
		sizing.disconnect();
		one.tide?.cancel();
		watch!.unobserve(frame);
		hung.delete(frame);
		for (const canvas of one.layers) canvas.remove();
	};
}
