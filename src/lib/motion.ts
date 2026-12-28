import { tick } from 'svelte';
import type { Attachment } from 'svelte/attachments';
import { cubicOut } from 'svelte/easing';
import { prefersReducedMotion } from 'svelte/motion';
import { slide, type TransitionConfig } from 'svelte/transition';

/** For readers who asked their device for less movement, things just appear. */
const ms = (duration: number) => (prefersReducedMotion.current ? 0 : duration);

/** Opens and closes something in the flow of the page, so what is below moves aside instead of jumping. */
export function unfold(node: Element, { duration = 260, axis = 'y' as 'x' | 'y' } = {}): TransitionConfig {
	const base = slide(node, { duration: ms(duration), easing: cubicOut, axis });
	return { ...base, css: (t, u) => `${base.css!(t, u)};opacity:${Math.min(1, t * 1.4 - 0.4)}` };
}

/** One thing taking another's place. */
export function swap(_node: Element, { duration = 200, y = 6 } = {}): TransitionConfig {
	return { duration: ms(duration), easing: cubicOut, css: (t, u) => `opacity:${t};transform:translateY(${u * y}px)` };
}

/** A digit taking another's place, from just below the line. */
export const rise = (_node: Element, { delay = 0 } = {}): TransitionConfig => ({ duration: ms(520), delay: ms(delay), easing: cubicOut, css: (t, u) => `opacity:${t};top:${u * 0.42}em` });

/** One panel after another: in from the side one is going to, out the other way. Lay them over each other. */
export function glide(_node: Element, { by = 40, duration = 380, delay = 0 } = {}): TransitionConfig {
	return { duration: ms(duration), delay: ms(delay), easing: cubicOut, css: (t, u) => `opacity:${t * t};transform:translateX(${u * by}px)` };
}

const EASE = 'cubic-bezier(0.22, 1, 0.36, 1)';

/**
 * What something is made of, as far as it can be seen: its blocks from the top. One that is all there
 * is, or taller than the screen, counts as what is in it. `seen` is false for what is still on its way in.
 */
function blocks(parts: ArrayLike<Element>, seen: boolean, most = 9): Element[] {
	const found: Element[] = [];
	const only = parts.length === 1;
	for (const child of Array.from(parts)) {
		if (found.length >= most) break;
		const box = child.getBoundingClientRect();
		if (box.height < 2 || (seen && (box.bottom < 0 || box.right < 0))) continue;
		if (seen && box.top > innerHeight) break;
		const whole = child.matches('p, a, button, figure, pre') || child.children.length < (only ? 1 : 2);
		if (!whole && (only || box.height > innerHeight * 0.7)) found.push(...blocks(child.children, seen, most - found.length));
		else found.push(child);
	}
	return found;
}

/**
 * Brings the parts of something in, one a little after the other. Only what can be seen, and only by
 * moving it, which costs a phone little. A part that holds one of `but` was there already, and stays.
 * `dim` is how much of it is to be seen from the first moment, so that there is never an empty page.
 */
export function come(what: Element | Element[], { x = 0, y = 0, gap = 32, duration = 420, delay = 0, seen = true, but = '', dim = 0 } = {}): void {
	if (prefersReducedMotion.current) return;
	const from = { opacity: dim, transform: `translate3d(${x}px, ${y}px, 0)` };
	blocks(Array.isArray(what) ? what : what.children, seen)
		.filter((part) => !but || !(part.matches(but) || part.querySelector(but)))
		.forEach((part, i) => part.animate([from, { opacity: 1, offset: 0.75 }, { opacity: 1, transform: 'none' }], { duration, delay: delay + i * gap, easing: EASE, fill: 'backwards' }));
}

/** On a placeholder: what takes its place comes in, rather than being there all at once. */
export const standIn: Attachment<HTMLElement> = (node) => {
	const around = node.parentElement;
	const others = new Set(around?.children);
	return () => void tick().then(() => around?.isConnected && come([...around.children].filter((c) => !others.has(c)), { y: 14 }));
};

/**
 * For what lies under a row of tabs. When another is chosen its contents come in from the side that tab
 * is on. `at` says which one it is, counted from the left; anything but a number has no side, and rises.
 */
export function turned(at: () => number | string | boolean): Attachment<HTMLElement> {
	let last: ReturnType<typeof at> | undefined;
	return (node) => {
		const [from, to] = [last, at()];
		last = to;
		if (from === undefined || from === to) return;
		come(node, typeof to === 'number' ? { x: Math.sign(to - Number(from)) * 40 } : { y: 14 });
	};
}

/** Something soft was poked, and gives. */
export function squash(node: Element | null | undefined): void {
	if (prefersReducedMotion.current) return;
	node?.animate([{ transform: 'none' }, { transform: 'scale(0.92)', offset: 0.22 }, { transform: 'scale(1.045)', offset: 0.56 }, { transform: 'scale(0.992)', offset: 0.8 }, { transform: 'none' }], { duration: 760, easing: 'ease-in-out' });
}

/** Holds still until whatever is laid over it has covered it. */
export const stay = (_node: Element, { duration = 1000 } = {}): TransitionConfig => ({ duration: ms(duration), css: () => '' });

/** Words that were hidden come into focus. */
export function focus(_node: Element, { duration = 520, delay = 0 } = {}): TransitionConfig {
	return { duration: ms(duration), delay: ms(delay), easing: cubicOut, css: (t, u) => `opacity:${t};filter:blur(${u * 9}px)` };
}

/**
 * Something that grows out of its place on the page and goes back there, `turn` degrees askew. When that
 * place cannot be seen it comes from close by. What was cut off there is uncovered on the way.
 */
export function outOf(node: HTMLElement, { place, turn = 0, duration = 460 }: { place: () => Element | null | undefined; turn?: number; duration?: number }): TransitionConfig {
	return {
		duration: ms(duration),
		easing: cubicOut,
		css: (t, u) => {
			const from = place()?.getBoundingClientRect();
			const [w, h] = [node.offsetWidth, node.offsetHeight];
			if (!from?.width || !w || from.bottom < 0 || from.top > innerHeight) return `opacity:${t};transform:scale(${1 - u * 0.08})`;
			const scale = Math.max(from.width / w, from.height / h);
			const x = from.x + from.width / 2 - (node.offsetLeft + w / 2);
			const y = from.y + from.height / 2 - (node.offsetTop + h / 2);
			const cut = [h - from.height / scale, w - from.width / scale].map((over) => `${Math.max(0, (over / 2) * u).toFixed(1)}px`).join(' ');
			return `transform:translate(${x * u}px,${y * u}px) scale(${1 + (scale - 1) * u})${turn ? ` perspective(1600px) rotateY(${turn * u}deg)` : ''};${turn ? '' : `clip-path:inset(${cut} round ${8 * u}px)`}`;
		}
	};
}

/** How a sheet goes: down off a phone, back into the page on a wide screen. */
export function leave(_node: Element): TransitionConfig {
	const phone = innerWidth < 640;
	return {
		duration: ms(phone ? 240 : 170),
		easing: cubicOut,
		css: (t, u) => (phone ? `transform:translateY(${u * 100}%)` : `opacity:${t};transform:translateY(${u * 8}px) scale(${1 - u * 0.03})`)
	};
}
