import type { Attachment } from 'svelte/attachments';
import { prefersReducedMotion } from 'svelte/motion';

/**
 * Books that are on one slide and on the next are carried over: they fly from where they stood to where
 * they are now, and turn on the way when they stood and now lie.
 */
interface Was {
	node: HTMLElement;
	x: number;
	y: number;
	long: number;
	lying: boolean;
}
const [LASTS, EASE] = [820, 'cubic-bezier(0.45, 0, 0.12, 1)'];
const long = (node: HTMLElement, lying: boolean) => (lying ? node.offsetWidth : node.offsetHeight);

export class Carrier {
	#was = new Map<string, Was>();

	/** To be called just before the slide changes. */
	note(stage: HTMLElement | undefined): void {
		this.#was.clear();
		if (!stage || prefersReducedMotion.current) return;
		const { innerWidth: w, innerHeight: h } = window;
		for (const node of stage.querySelectorAll<HTMLElement>('[data-book]')) {
			const id = node.dataset.book!;
			const box = node.getBoundingClientRect();
			// One that cannot be seen comes from nowhere.
			if (this.#was.has(id) || !box.width || box.right < 0 || box.left > w || box.bottom < 0 || box.top > h) continue;
			const lying = 'lying' in node.dataset;
			this.#was.set(id, { node, x: box.x + box.width / 2, y: box.y + box.height / 2, long: long(node, lying), lying });
		}
	}

	/** For the slide that comes. Books on a shelf are there a frame later, once it is known how large it is. */
	arrive: Attachment<HTMLElement> = (slide) => {
		if (!this.#was.size) return;
		const was = this.#was;
		this.#was = new Map();
		let frame = requestAnimationFrame(() => {
			let n = 0;
			const flights: { node: HTMLElement; from: Was }[] = [];
			for (const node of slide.querySelectorAll<HTMLElement>('[data-book]')) {
				const from = was.get(node.dataset.book!);
				if (!from || from.node === node) continue;
				was.delete(node.dataset.book!);
				flights.push({ node, from });
			}
			// It does not come in as the others do.
			for (const { node } of flights) for (const animation of node.getAnimations()) if (animation.effect?.getComputedTiming().iterations !== Infinity) animation.finish();
			const places = flights.map(({ node }) => node.getBoundingClientRect());
			flights.forEach(({ node, from }, i) => {
				const lying = 'lying' in node.dataset;
				const size = long(node, lying);
				if (!size) return;
				const [dx, dy] = [from.x - (places[i].x + places[i].width / 2), from.y - (places[i].y + places[i].height / 2)];
				const turn = from.lying === lying ? 0 : lying ? 90 : -90;
				// Around its middle, wherever it is hung up.
				const [ox, oy] = getComputedStyle(node).transformOrigin.split(' ').map(parseFloat);
				const [cx, cy] = [node.offsetWidth / 2 - ox, node.offsetHeight / 2 - oy];
				const away = (share: number) => `translate(${dx * share}px, ${dy * share - Math.sin(share * Math.PI) * 26}px) translate(${cx}px, ${cy}px) rotate(${turn * share}deg) scale(${1 + (from.long / size - 1) * share}) translate(${-cx}px, ${-cy}px)`;
				from.node.style.visibility = 'hidden';
				node.animate([0, 0.25, 0.5, 0.75, 1].map((at) => ({ transform: away(1 - at), offset: at })), { duration: LASTS, delay: Math.min(420, n++ * 16), easing: EASE, fill: 'backwards', composite: 'add' });
			});
		});
		return () => cancelAnimationFrame(frame);
	};
}
