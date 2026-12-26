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

/** One panel after another: in from the side one is going to, out the other way. Lay them over each other. */
export function glide(_node: Element, { by = 40, duration = 380, delay = 0 } = {}): TransitionConfig {
	return { duration: ms(duration), delay: ms(delay), easing: cubicOut, css: (t, u) => `opacity:${t * t};transform:translateX(${u * by}px)` };
}

/** Words that were hidden come into focus. */
export function focus(_node: Element, { duration = 520 } = {}): TransitionConfig {
	return { duration: ms(duration), easing: cubicOut, css: (t, u) => `opacity:${t};filter:blur(${u * 9}px)` };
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
