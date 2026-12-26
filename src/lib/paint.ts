import { prefersReducedMotion } from 'svelte/motion';
import { marble } from './marble';
import { prefs } from './stores/prefs.svelte';

/**
 * Everything soft and moving is painted here: the light behind a page, the sheets that dress a profile,
 * the glow in a dialog. Each picture comes out of WebGL finished, grain and all, so that the browser has nothing left to blur or blend while a page is moving.
 */

const VERTEX = 'attribute vec2 p;uniform float flip;varying vec2 v;void main(){v=vec2(p.x,p.y*flip)*.5+.5;gl_Position=vec4(p,0.,1.);}';
const SHARED = `precision highp float;
varying vec2 v;
uniform vec2 size;
uniform float time;
float hash(vec2 p) {
	p = fract(p * vec2(123.34, 456.21));
	p += dot(p, p + 45.32);
	return fract(p.x * p.y);
}
// Turns a colour round the wheel without making it brighter or darker.
vec3 turn(vec3 c, float a) {
	float s = sin(a), k = cos(a);
	return clamp(mat3(
		.213 + k * .787 - s * .213, .213 - k * .213 + s * .143, .213 - k * .213 - s * .787,
		.715 - k * .715 - s * .715, .715 + k * .285 + s * .14, .715 - k * .715 + s * .715,
		.072 - k * .072 + s * .928, .072 - k * .072 - s * .283, .072 + k * .928 + s * .072) * c, 0., 1.);
}
`;

const FRAGMENTS = {
	light: `${SHARED}
uniform float wide, strength, part, fade;
uniform vec3 page, c[5];
float drift(float x, float t) { return sin(x * 2.1 + t * .43) * .5 + sin(x * 3.7 - t * .31 + 1.3) * .32 + sin(x * 6.1 + t * .23 + 4.) * .14; }
void main() {
	float y = (1. - v.y) * part;
	// Lies along the edge like a horizon, highest where the source is, which wanders.
	float source = mix(.62, .74, wide) + .13 * sin(time * .17);
	float x = (v.x - source) * mix(1.15, 1.75, wide);
	float reach = .16 + (.6 + .05 * sin(time * .29)) * exp(-x * x * 1.6) + .15 * drift(v.x * mix(1., 1.6, wide) + y * .7, time);
	float heat = clamp(1. - y / max(reach, .08), 0., 1.);
	// Coldest far from the source, so the colours lie across the page and not in plain stripes.
	heat *= .6 + .4 * exp(-x * x * 2.2) + .08 * drift(v.x * 1.3 - y + 9., time * 1.3);
	vec3 col = mix(c[0], c[1], smoothstep(.12, .4, heat));
	col = mix(col, c[2], smoothstep(.34, .6, heat));
	col = mix(col, c[3], smoothstep(.56, .8, heat));
	col = mix(col, c[4], smoothstep(.76, 1., heat));
	col = turn(col, .26 * sin(time * .26 + v.x * 1.9 - y * 1.4) + .1 * sin(time * .11 + 2.));
	float a = smoothstep(0., .5, heat) * strength;
	// Past full strength, which only a swell reaches, it shines.
	col *= max(1., a);
	float grain = hash(floor(vec2(v.x, y / part) * vec2(size.x, size.y) * 1.5 + 7.)) - .5;
	col = mix(page, col, min(a, 1.));
	col += grain * (.26 * min(a, 1.) * min(col, 1. - col + .1) + .006);
	float seen = 1. - smoothstep(1. - fade, 1., 1. - v.y);
	gl_FragColor = vec4(clamp(col, 0., 1.) * seen, seen);
}`,
	marble: `${SHARED}
uniform sampler2D bed;
uniform vec2 texels, margin;
uniform float ratio, across, phase;
// A cubic filter, so that a picture of a few dots across comes out as smooth as if it had been blurred.
vec3 soft(vec2 at) {
	at = at * texels - .5;
	vec2 f = fract(at), g = f * f, h = g * f;
	at -= f;
	vec2 w0 = (1. - f) * (1. - f) * (1. - f) / 6., w1 = (4. - 6. * g + 3. * h) / 6., w3 = h / 6., w2 = 1. - w0 - w1 - w3;
	vec2 a = w0 + w1, b = w2 + w3;
	vec2 p = (at + w1 / a - .5) / texels, q = (at + 1. + w3 / b + .5) / texels;
	return mix(mix(texture2D(bed, q).rgb, texture2D(bed, vec2(p.x, q.y)).rgb, a.x), mix(texture2D(bed, vec2(q.x, p.y)).rgb, texture2D(bed, p).rgb, a.x), a.y);
}
vec3 overlay(vec3 b, float s) { return mix(2. * b * s, 1. - 2. * (1. - b) * (1. - s), step(.5, b)); }
void main() {
	// Fills its frame as a picture would, with what is too much cut off alike on both sides.
	float shape = size.x / size.y;
	vec2 span = shape > ratio ? vec2(ratio, ratio / shape) : vec2(shape, 1.);
	vec2 p = (vec2(ratio, 1.) - span) * .5 + vec2(v.x, 1. - v.y) * span;
	float t = time * .55 + phase * 40.;
	vec2 flow = vec2(sin(p.y * 4.1 + t) + .6 * sin(p.y * 7.3 - t * .7 + p.x * 2.), cos(p.x * 3.3 - t * .8) + .6 * sin(p.x * 5.9 + t * .6)) * .034;
	vec3 col = soft(((p + flow) / vec2(ratio, 1.)) * (1. - 2. * margin) + margin);
	col = turn(col, .3 * sin(t * .42 + p.x * 1.3 + p.y * 1.1));
	// The cells: small rounded squares, evenly set, each a little brighter or darker as a slow wave goes by.
	vec2 g = p * across, cell = floor(g), f = abs(fract(g) - .5);
	float edge = across * span.y / size.y;
	float d = length(max(f - .085, 0.)) - .145;
	float mark = 1. - smoothstep(-edge * .5, edge * .5, d);
	float luck = hash(cell + phase * 91.);
	float wave = .5 + .5 * sin(dot(cell / across - .5, vec2(cos(phase * 6.28), sin(phase * 6.28))) * 5.2 - t * .9 + luck * 1.6);
	float lit = .05 + .24 * wave * wave * step(luck, .42) - .13 * (1. - wave) * step(.88, luck);
	col = mix(col, overlay(col, step(0., lit)), mark * abs(lit));
	col = mix(col, overlay(col, .5 + (hash(floor(v * size * 1.6) + phase) - .5) * .9), .2);
	gl_FragColor = vec4(clamp(col, 0., 1.), 1.);
}`
};

type Kind = keyof typeof FRAGMENTS;
export type Values = Record<string, number | readonly number[]>;
interface Brush {
	program: WebGLProgram;
	at: Map<string, { where: WebGLUniformLocation; type: number }>;
}
interface Bench {
	gl: WebGLRenderingContext;
	/** Null for one that this phone cannot make. */
	brushes: Partial<Record<Kind, Brush | null>>;
	coming: Partial<Record<Kind, WebGLProgram>>;
	/** With it the phone makes them on the side, and can be asked whether it is done. */
	aside: { COMPLETION_STATUS_KHR: number } | null;
	beds: Map<string, WebGLTexture>;
	lost: boolean;
}

let unable = false;

function setUp(surface: HTMLCanvasElement | OffscreenCanvas): Bench | null {
	if (unable) return null;
	const gl = surface.getContext('webgl', { alpha: true, antialias: false, depth: false, powerPreference: 'low-power' }) as WebGLRenderingContext | null;
	if (!gl) return (unable = true, null);
	const ready = () => {
		gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
		gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
		gl.enableVertexAttribArray(0);
		gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);
	};
	ready();
	const b: Bench = { gl, brushes: {}, coming: {}, aside: gl.getExtension('KHR_parallel_shader_compile'), beds: new Map(), lost: false };
	// A phone takes everything away from an app it has put aside, and gives it back empty.
	surface.addEventListener('webglcontextlost', (e) => {
		e.preventDefault();
		b.lost = true;
	});
	surface.addEventListener('webglcontextrestored', () => {
		Object.assign(b, { brushes: {}, coming: {}, beds: new Map(), lost: false });
		ready();
	});
	return b;
}

/* ── Canvases ───────────────────────────────────────────────────────────── */

/** The canvases that move, each with a context of its own. */
const live = new Map<HTMLCanvasElement, Bench>();
/** Some that are not wanted just now. Making one anew takes longer than a sheet has to open in. */
const spare: HTMLCanvasElement[] = [];
/** A phone lets a page have eight, and for one more takes the oldest away. */
const MOST = 7;
export const roomForMore = (): boolean => spare.length > 0 || live.size < MOST;

export const borrow = (): HTMLCanvasElement => spare.pop() ?? document.createElement('canvas');
export function giveBack(canvas: HTMLCanvasElement): void {
	canvas.remove();
	const b = live.get(canvas);
	if (!b) return;
	if (spare.length < 2 && !b.lost) return void spare.push(canvas);
	live.delete(canvas);
	b.gl.getExtension('WEBGL_lose_context')?.loseContext();
}

function brush({ gl, brushes, coming, aside }: Bench, kind: Kind): Brush | null {
	const known = brushes[kind];
	if (known !== undefined) return known;
	const program = (coming[kind] ??= make(gl, kind));
	// To ask how it went before it is done would keep the page waiting.
	if (aside && !isStill() && !gl.getProgramParameter(program, aside.COMPLETION_STATUS_KHR)) return null;
	delete coming[kind];
	if (!gl.getProgramParameter(program, gl.LINK_STATUS)) return (brushes[kind] = null);
	const at: Brush['at'] = new Map();
	for (let i = 0; i < gl.getProgramParameter(program, gl.ACTIVE_UNIFORMS); i++) {
		const { name, type } = gl.getActiveUniform(program, i)!;
		at.set(name.replace('[0]', ''), { where: gl.getUniformLocation(program, name)!, type });
	}
	return (brushes[kind] = { program, at });
}

function make(gl: WebGLRenderingContext, kind: Kind): WebGLProgram {
	const program = gl.createProgram()!;
	for (const [type, source] of [[gl.VERTEX_SHADER, VERTEX], [gl.FRAGMENT_SHADER, FRAGMENTS[kind]]] as const) {
		const shader = gl.createShader(type)!;
		gl.shaderSource(shader, source);
		gl.compileShader(shader);
		gl.attachShader(program, shader);
	}
	gl.bindAttribLocation(program, 0, 'p');
	gl.linkProgram(program);
	return program;
}

function use(b: Bench, kind: Kind, values: Values, flip = 1): boolean {
	const { gl } = b;
	const found = brush(b, kind);
	if (!found) return false;
	gl.useProgram(found.program);
	for (const [name, value] of Object.entries({ ...values, flip })) {
		const slot = found.at.get(name);
		if (!slot) continue;
		if (typeof value === 'number') gl.uniform1f(slot.where, value);
		else if (slot.type === gl.FLOAT_VEC2) gl.uniform2fv(slot.where, value);
		else gl.uniform3fv(slot.where, value);
	}
	return true;
}

/** Draws one picture into a borrowed canvas. Sizes are in CSS pixels. False when it could not, or not yet. */
export function paint(canvas: HTMLCanvasElement, kind: Kind, width: number, height: number, scale: number, values: Values, sheet?: Sheet): boolean {
	const [w, h] = [Math.ceil(width * scale), Math.ceil(height * scale)];
	if (!w || !h) return false;
	const b = live.get(canvas) ?? setUp(canvas);
	if (!b || b.lost) return false;
	live.set(canvas, b);
	if (canvas.width !== w) canvas.width = w;
	if (canvas.height !== h) canvas.height = h;
	b.gl.viewport(0, 0, w, h);
	if (!use(b, kind, { ...values, ...(sheet && bed(b, sheet)), size: [width, height] })) return false;
	b.gl.drawArrays(b.gl.TRIANGLES, 0, 3);
	return true;
}

/* ── Sheets ─────────────────────────────────────────────────────────────── */

export interface Sheet {
	seed: string;
	ratio: number;
	across: number;
}

/** A sheet is out of focus, so sixteen dots to its height are plenty: the shader makes them soft. */
const [DOTS, SPARE] = [16, 3];

function bed(b: Bench, { seed, ratio }: Sheet): Values {
	const { gl, beds } = b;
	const [w, h] = [Math.round(DOTS * ratio) + SPARE * 2, DOTS + SPARE * 2];
	const key = `${ratio}/${seed}`;
	let texture = beds.get(key);
	if (texture) gl.bindTexture(gl.TEXTURE_2D, texture);
	else {
		if (beds.size > 80) {
			for (const old of beds.values()) gl.deleteTexture(old);
			beds.clear();
		}
		const canvas = document.createElement('canvas');
		[canvas.width, canvas.height] = [w, h];
		const ctx = canvas.getContext('2d', { willReadFrequently: true })!;
		ctx.setTransform(DOTS / 100, 0, 0, DOTS / 100, SPARE, SPARE);
		marble(seed, { ratio }).paint(ctx, (SPARE / DOTS) * 100);
		texture = gl.createTexture()!;
		beds.set(key, texture);
		gl.bindTexture(gl.TEXTURE_2D, texture);
		gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGB, gl.RGB, gl.UNSIGNED_BYTE, canvas);
		for (const side of [gl.TEXTURE_WRAP_S, gl.TEXTURE_WRAP_T]) gl.texParameteri(gl.TEXTURE_2D, side, gl.CLAMP_TO_EDGE);
		for (const filter of [gl.TEXTURE_MIN_FILTER, gl.TEXTURE_MAG_FILTER]) gl.texParameteri(gl.TEXTURE_2D, filter, gl.LINEAR);
	}
	return { texels: [w, h], margin: [SPARE / w, SPARE / h] };
}

const phaseOf = (seed: string) => [...seed].reduce((sum, letter) => (sum * 31 + letter.charCodeAt(0)) % 9973, 7) / 9973;

/** One moment of a sheet that moves. */
export function paintSheet(canvas: HTMLCanvasElement, sheet: Sheet, width: number, height: number, time: number): boolean {
	return paint(canvas, 'marble', width, height, density(), { ratio: sheet.ratio, across: sheet.across, phase: phaseOf(sheet.seed), time }, sheet);
}

const density = () => Math.min(2, Math.max(1, devicePixelRatio || 1));

const prints = new Map<string, ImageData>();
interface Order {
	key: string;
	canvas: HTMLCanvasElement;
	sheet: Sheet;
	width: number;
	height: number;
	done: () => void;
}
let orders: Order[] = [];
/** Where they are drawn, out of sight. */
let plate: OffscreenCanvas | undefined;
let bench: Bench | null = null;

function put({ canvas, done }: Order, print: ImageData): void {
	canvas.width = print.width;
	canvas.height = print.height;
	// Kept out of the graphics card, or every small picture on the page would be a layer of its own.
	canvas.getContext('2d', { willReadFrequently: true })?.putImageData(print, 0, 0);
	done();
}

/** Draws all the sheets that were asked for since the last frame on one plate, and cuts it up. */
function press(): void {
	if (typeof OffscreenCanvas === 'undefined') return;
	const surface = (plate ??= new OffscreenCanvas(256, 256));
	const b = (bench ??= setUp(surface));
	if (!b) return;
	if (b.lost || !brush(b, 'marble')) return void ((b.lost || b.coming.marble) && setTimeout(() => requestAnimationFrame(press), b.lost ? 500 : 0));
	const { gl } = b;
	const waiting = orders;
	orders = [];
	const scale = density();
	const wanted = new Map<string, Order & { x: number; y: number; w: number; h: number }>();
	let [x, y, row, wide] = [0, 0, 0, 0];
	for (const order of waiting) {
		if (wanted.has(order.key) || prints.has(order.key)) continue;
		const [w, h] = [Math.ceil(order.width * scale), Math.ceil(order.height * scale)];
		if (x + w > 1024 && x) [x, y, row] = [0, y + row, 0];
		wanted.set(order.key, { ...order, x, y, w, h });
		x += w;
		row = Math.max(row, h);
		wide = Math.max(wide, x);
	}
	if (wanted.size) {
		// Large enough for most, and only ever made larger.
		if (surface.width < wide) surface.width = wide;
		if (surface.height < y + row) surface.height = y + row;
		for (const job of wanted.values()) {
			gl.viewport(job.x, job.y, job.w, job.h);
			// Upside down, since that is how it is read back.
			if (!use(b, 'marble', { ...bed(b, job.sheet), size: [job.width, job.height], ratio: job.sheet.ratio, across: job.sheet.across, phase: phaseOf(job.sheet.seed), time: 0 }, -1)) return;
			gl.drawArrays(gl.TRIANGLES, 0, 3);
		}
		if (prints.size > 240) prints.clear();
		for (const job of wanted.values()) {
			const print = new ImageData(job.w, job.h);
			gl.readPixels(job.x, job.y, job.w, job.h, gl.RGBA, gl.UNSIGNED_BYTE, new Uint8Array(print.data.buffer));
			prints.set(job.key, print);
		}
	}
	for (const order of waiting) {
		const print = prints.get(order.key);
		if (print) put(order, print);
	}
}

/** A sheet that keeps still, for the small ones a list is full of. Drawn once and then kept. */
export function printSheet(canvas: HTMLCanvasElement, sheet: Sheet, width: number, height: number, done: () => void): void {
	const key = `${sheet.seed}/${sheet.ratio}/${sheet.across}/${width}x${height}`;
	const order = { key, canvas, sheet, width, height, done };
	const known = prints.get(key);
	if (known) return put(order, known);
	if (orders.push(order) === 1) requestAnimationFrame(press);
}

/* ── The clock ──────────────────────────────────────────────────────────── */

interface Living {
	node: Element;
	/** Milliseconds from one picture to the next. */
	pace: number;
	draw: (passed: number) => void;
	seen: boolean;
	last: number;
}
const living = new Set<Living>();
let timer: ReturnType<typeof setTimeout> | undefined;
let held = 0;
/** How long the pictures of one round take to ask for. A phone that is slow to do it is asked less often. */
let cost = 0;

export const isStill = () => prefersReducedMotion.current || prefs.motion === 'still';

/** Nothing is painted for this long, so that a page can be built or moved without company. */
export function hold(ms: number): void {
	held = Math.max(held, performance.now() + ms);
}

function round(): void {
	timer = undefined;
	if (document.hidden || isStill() || ![...living].some((l) => l.seen)) return;
	const now = performance.now();
	const calm = prefs.motion === 'calm';
	if (now >= held) {
		for (const l of living) {
			if (!l.seen || now - l.last < l.pace * (calm ? 2 : 1) - 8) continue;
			// Time that was not watched has not passed, or everything would jump.
			l.draw(Math.min(0.1, (now - l.last) / 1000) * (calm ? 0.45 : 1));
			l.last = now;
		}
		cost += (performance.now() - now - cost) * 0.08;
	}
	next();
}
function next(): void {
	if (timer !== undefined || !living.size) return;
	timer = setTimeout(() => requestAnimationFrame(round), cost > 7 ? 90 : cost > 4 ? 50 : 24);
}

let watch: IntersectionObserver | undefined;
function begin(): void {
	if (watch) return;
	watch = new IntersectionObserver((entries) => {
		for (const { target, isIntersecting } of entries) for (const l of living) if (l.node === target) l.seen = isIntersecting;
		next();
	});
	document.addEventListener('visibilitychange', next);
	// While a finger moves the page, the page has the phone to itself.
	if (matchMedia('(pointer: coarse)').matches) addEventListener('scroll', () => hold(160), { capture: true, passive: true });
}

/** Calls `draw` for as long as the node can be seen, at its own pace. It is always drawn once. */
export function animate(node: Element, pace: number, draw: (passed: number) => void): () => void {
	begin();
	const l: Living = { node, pace, draw, seen: false, last: 0 };
	living.add(l);
	draw(0);
	watch!.observe(node);
	return () => {
		living.delete(l);
		watch!.unobserve(node);
	};
}

/** After the setting for movement was changed. */
export const wake = (): void => next();
