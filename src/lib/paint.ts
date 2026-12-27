import { prefersReducedMotion } from 'svelte/motion';
import { prefs } from './stores/prefs.svelte';

/**
 * Everything soft and moving is painted here: the light behind a page, the glow in a dialog, and the
 * paper behind faces and names, which `sheets.ts` hangs up. Each picture comes out of WebGL finished, grain and all, so that the browser has nothing left to blur or blend while a page is moving.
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

/**
 * Somebody's paper. `stirred` is for the moment it turns into another one: the new one is stirred into the
 * old from `origin` outwards, and the cells light up where it has got to. The plain one is in numbers in
 * server/sheet.ts as well, for the pictures that go with a link.
 */
const marbled = (stirred: boolean) => `${SHARED}
uniform sampler2D bed;
uniform vec2 texels, margin;
uniform float cell, phase;
// A cubic filter, so that a picture of a few dots across comes out as smooth as if it had been blurred.
vec3 soft(sampler2D from, vec2 at) {
	at = at * texels - .5;
	vec2 f = fract(at), g = f * f, h = g * f;
	at -= f;
	vec2 w0 = (1. - f) * (1. - f) * (1. - f) / 6., w1 = (4. - 6. * g + 3. * h) / 6., w3 = h / 6., w2 = 1. - w0 - w1 - w3;
	vec2 a = w0 + w1, b = w2 + w3;
	vec2 p = (at + w1 / a - .5) / texels, q = (at + 1. + w3 / b + .5) / texels;
	return mix(mix(texture2D(from, q).rgb, texture2D(from, vec2(p.x, q.y)).rgb, a.x), mix(texture2D(from, vec2(q.x, p.y)).rgb, texture2D(from, p).rgb, a.x), a.y);
}
vec3 overlay(vec3 b, float s) { return mix(2. * b * s, 1. - 2. * (1. - b) * (1. - s), step(.5, b)); }
vec2 round_(vec2 c, float a) { return vec2(c.x * cos(a) - c.y * sin(a), c.x * sin(a) + c.y * cos(a)); }
// The colours at a place, as they flow there just now.
vec3 colours(sampler2D from, float own, vec2 p) {
	float t = time * 2.1 + own * 40.;
	vec2 flow = vec2(sin(p.y * 4.1 + t) + .6 * sin(p.y * 7.3 - t * .7 + p.x * 2.), cos(p.x * 3.3 - t * .8) + .6 * sin(p.x * 5.9 + t * .6)) * .066;
	p = .5 + round_(p - .5, .3 * sin(t * .27));
	return turn(soft(from, (p + flow) * (1. - 2. * margin) + margin), .16 * sin(t * .42 + p.x * 1.3 + p.y * 1.1));
}
// How much brighter or darker a cell is than what is under it, as a wave goes by.
float lit(vec2 spot, float own) {
	float luck = hash(spot + own * 91.);
	float wave = .5 + .5 * sin(dot(spot * cell / size.y, vec2(cos(own * 6.28), sin(own * 6.28))) * 5.2 - (time * 2.1 + own * 40.) * .9 + luck * 1.6);
	return .05 + .24 * wave * wave * step(luck, .42) - .13 * (1. - wave) * step(.88, luck);
}
${
	stirred
		? `uniform sampler2D old;
uniform vec2 origin;
uniform float was, turned, reach, width, spin;
// Most in the middle, and not at all far from it.
vec2 whirl(vec2 p, vec2 heart, float a) { return heart + round_(p - heart, a * (1. - smoothstep(0., .8, length(p - heart)))); }`
		: ''
}
void main() {
	// A face is the square itself. A banner is the same square drawn out sideways, and never less than half of it, so that both have the same colours in the same places.
	float shape = size.x / size.y;
	vec2 from = vec2(v.x, 1. - v.y) - .5, much = vec2(min(shape, 1.), max(min(1. / shape, 1.), .5));
	vec2 p = .5 + from * much;
	p.x += from.y * .2 * smoothstep(1.4, 3., shape);
	// Small rounded squares, evenly set from the middle.
	vec2 g = from * size / cell + .5, spot = floor(g), f = abs(fract(g) - .5);
	float mark = 1. - smoothstep(-.5 / cell, .5 / cell, length(max(f - .085, 0.)) - .145);
${
	stirred
		? `	vec2 way = (from + .5 - origin) * vec2(shape, 1.), heart = .5 + (origin - .5) * much;
	float part = clamp((turned * (1. + width) - length(way) / reach) / width, 0., 1.), over = smoothstep(0., 1., part);
	float crest = sin(part * 3.1416) * abs(spin), front = crest * crest * crest;
	vec2 pushed = p - way / (length(way) + .05) * crest * .09;
	vec3 col = mix(colours(old, was, whirl(pushed, heart, spin * 2.8 * part * part)), colours(bed, phase, whirl(pushed, heart, -spin * 2.8 * (1. - part) * (1. - part))), over);
	col += (1. - col) * front * .1;
	float light = mix(lit(spot, was), lit(spot, phase), over) + front * (.2 + .5 * hash(spot + 3.));`
		: `	vec3 col = colours(bed, phase, p);
	float light = lit(spot, phase);`
}
	col = mix(col, overlay(col, step(0., light)), mark * min(abs(light), 1.));
	col = mix(col, overlay(col, .5 + (hash(floor(v * size * 1.6) + phase) - .5) * .9), .2);
	gl_FragColor = vec4(clamp(col, 0., 1.), 1.);
}`;

const FRAGMENTS = {
	light: `${SHARED}
uniform float wide, strength, part, fade, sway;
uniform vec3 page, c[5];
float drift(float x, float t) { return sin(x * 2.1 + t * .43) * .5 + sin(x * 3.7 - t * .31 + 1.3) * .32 + sin(x * 6.1 + t * .23 + 4.) * .14; }
void main() {
	float y = (1. - v.y) * part;
	// Lies along the edge like a horizon, highest where the source is, which wanders.
	float source = mix(.56, .68, wide) + .2 * sin(time * .17) + .07 * sin(time * .41 + 1.);
	float x = (v.x - source) * mix(1.15, 1.75, wide);
	float reach = .16 + (.6 + .09 * sin(time * .29)) * exp(-x * x * 1.6) + .19 * drift(v.x * mix(1., 1.6, wide) + y * .7, time);
	float heat = clamp(1. - y / max(reach, .08), 0., 1.);
	// Coldest far from the source, so the colours lie across the page and not in plain stripes.
	heat *= .6 + .4 * exp(-x * x * 2.2) + .08 * drift(v.x * 1.3 - y + 9., time * 1.3);
	vec3 col = mix(c[0], c[1], smoothstep(.12, .4, heat));
	col = mix(col, c[2], smoothstep(.34, .6, heat));
	col = mix(col, c[3], smoothstep(.56, .8, heat));
	col = mix(col, c[4], smoothstep(.76, 1., heat));
	col = turn(col, sway * (.32 * sin(time * .26 + v.x * 1.9 - y * 1.4) + .1 * sin(time * .11 + 2.)));
	float a = smoothstep(0., .5, heat) * strength;
	// Past full strength, which only a swell reaches, it shines.
	col *= max(1., a);
	float grain = hash(floor(vec2(v.x, y / part) * vec2(size.x, size.y) * 1.5 + 7.)) - .5;
	col = mix(page, col, min(a, 1.));
	col += grain * (.26 * min(a, 1.) * min(col, 1. - col + .1) + .006);
	float seen = 1. - smoothstep(1. - fade, 1., 1. - v.y);
	gl_FragColor = vec4(clamp(col, 0., 1.) * seen, seen);
}`,
	marble: marbled(false),
	stirred: marbled(true)
};

type Kind = keyof typeof FRAGMENTS;
export type Values = Record<string, number | readonly number[]>;
interface Brush {
	program: WebGLProgram;
	at: Map<string, { where: WebGLUniformLocation; type: number }>;
}
export interface Bench {
	gl: WebGLRenderingContext;
	/** Null for one that this phone cannot make. */
	brushes: Partial<Record<Kind, Brush | null>>;
	coming: Partial<Record<Kind, WebGLProgram>>;
	/** With it the phone makes them on the side, and can be asked whether it is done. */
	aside: { COMPLETION_STATUS_KHR: number } | null;
	lost: boolean;
}

let unable = false;

export function setUp(surface: HTMLCanvasElement | OffscreenCanvas, keep = false): Bench | null {
	if (unable) return null;
	const gl = surface.getContext('webgl', { alpha: true, antialias: false, depth: false, preserveDrawingBuffer: keep, powerPreference: 'low-power' }) as WebGLRenderingContext | null;
	if (!gl) return (unable = true, null);
	const ready = () => {
		gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
		gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
		gl.enableVertexAttribArray(0);
		gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);
	};
	ready();
	const b: Bench = { gl, brushes: {}, coming: {}, aside: gl.getExtension('KHR_parallel_shader_compile'), lost: false };
	// A phone takes everything away from an app it has put aside, and gives it back empty.
	surface.addEventListener('webglcontextlost', (e) => {
		e.preventDefault();
		b.lost = true;
	});
	surface.addEventListener('webglcontextrestored', () => {
		Object.assign(b, { brushes: {}, coming: {}, lost: false });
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
const roomForMore = (): boolean => spare.length > 0 || live.size < MOST;

export const borrow = (): HTMLCanvasElement => spare.pop() ?? document.createElement('canvas');
/** Has one ready before the first sheet is opened, which should not have to wait for its light. */
export function makeReady(): void {
	if (spare.length || !roomForMore()) return;
	const canvas = borrow();
	const b = setUp(canvas);
	if (!b) return;
	live.set(canvas, b);
	brush(b, 'light');
	spare.push(canvas);
}
export function giveBack(canvas: HTMLCanvasElement): void {
	canvas.remove();
	const b = live.get(canvas);
	if (!b) return;
	if (spare.length < 2 && !b.lost) return void spare.push(canvas);
	live.delete(canvas);
	b.gl.getExtension('WEBGL_lose_context')?.loseContext();
}

export function brush({ gl, brushes, coming, aside }: Bench, kind: Kind): Brush | null {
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

export function use(b: Bench, kind: Kind, values: Values, flip = 1): boolean {
	const { gl } = b;
	const found = brush(b, kind);
	if (!found) return false;
	gl.useProgram(found.program);
	for (const [name, value] of Object.entries({ ...values, flip })) {
		const slot = found.at.get(name);
		if (!slot) continue;
		if (slot.type === gl.SAMPLER_2D) gl.uniform1i(slot.where, Number(value));
		else if (typeof value === 'number') gl.uniform1f(slot.where, value);
		else if (slot.type === gl.FLOAT_VEC2) gl.uniform2fv(slot.where, value);
		else gl.uniform3fv(slot.where, value);
	}
	return true;
}

/** Draws one picture into a borrowed canvas. Sizes are in CSS pixels. False when it could not, or not yet. */
export function paint(canvas: HTMLCanvasElement, kind: Kind, width: number, height: number, scale: number, values: Values): boolean {
	const [w, h] = [Math.ceil(width * scale), Math.ceil(height * scale)];
	if (!w || !h) return false;
	const b = live.get(canvas) ?? setUp(canvas);
	if (!b || b.lost) return false;
	live.set(canvas, b);
	if (canvas.width !== w) canvas.width = w;
	if (canvas.height !== h) canvas.height = h;
	b.gl.viewport(0, 0, w, h);
	if (!use(b, kind, { ...values, size: [width, height] })) return false;
	b.gl.drawArrays(b.gl.TRIANGLES, 0, 3);
	return true;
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
/** Until when nothing is painted. */
let held = 0;
/** How long the pictures of one round take to ask for. A phone that is slow to do it is asked less often. */
let cost = 0;
/** What share of the frames came late while the page was being moved. Past a third, the page has the phone to itself. */
let late = 0;
let moving = 0;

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
	if (now >= held && (now >= moving || late < 0.34)) {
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
	timer = setTimeout(() => requestAnimationFrame(round), cost > 10 ? 66 : cost > 6 ? 40 : 24);
}

let watch: IntersectionObserver | undefined;
function begin(): void {
	if (watch) return;
	watch = new IntersectionObserver((entries) => {
		for (const { target, isIntersecting } of entries) for (const l of living) if (l.node === target) l.seen = isIntersecting;
		next();
	});
	document.addEventListener('visibilitychange', next);
	addEventListener('scroll', scrolled, { capture: true, passive: true });
}

function scrolled(): void {
	const at = performance.now();
	const resting = at >= moving;
	moving = at + 160;
	if (!resting) return;
	let last = at;
	const frame = () => {
		const now = performance.now();
		late += ((now - last > 25 ? 1 : 0) - late) * 0.06;
		last = now;
		if (now < moving) requestAnimationFrame(frame);
	};
	requestAnimationFrame(frame);
}

/** After the setting for movement was changed. */
export const wake = (): void => next();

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
