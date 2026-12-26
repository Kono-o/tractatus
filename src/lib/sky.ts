import { MOODS, asChosen, channels, type Lit } from './light';
import { animate, borrow, giveBack, hold, isStill, paint, type Values } from './paint';
import { light } from './stores/light.svelte';
import { theme } from './stores/theme.svelte';

/** Somewhere the light is seen through: the whole of it behind the page, or a strip of it under the bar. */
export interface Pane {
	/** What it hangs in, and fills. */
	frame: HTMLElement;
	/** Turns true once there is a picture. */
	drawn: () => void;
	/** A strip from the top of it, whose last few pixels fade away. */
	fade?: number;
	/** Nothing of it is to be seen just now. */
	off?: () => boolean;
	begun?: boolean;
	canvas?: HTMLCanvasElement;
}

/** How fast its hours go by. At a real sky's pace nobody would see it move. */
const PACE = 5.5;
/** How fast each of its colours goes to another, from where it dies away to where it is hottest: a new light spreads from its source. */
const SPREAD = [2.2, 2.6, 3.2, 4.2, 5.4];

const PAPER = [251, 250, 247].map((v) => v / 255);
const BLACK = [0, 0, 0];

/** Every light there is, so that all of them can change with the theme in the same instant. */
const skies = new Set<Sky>();

/** One light, and where it is up to: its colours on their way to others, its swell, its hour. */
export class Sky {
	busy = false;
	/** The size of the whole light in CSS pixels, by its largest pane. */
	#width = 0;
	#height = 0;
	#panes = new Set<Pane>();
	#lit: Lit = { mood: MOODS.night, strength: 0 };
	#goal: number[] = [];
	#now: number[] = [];
	#time = 20 + Math.random() * 200;
	#energy = 0;
	#swelling = 0;
	#swells = light.swells;

	/** `ground` is for a light on a card, whose colour is not the page's. One that comes `after` another goes on from where that is. */
	constructor(private isLight: () => boolean, private ground?: () => readonly number[], private after?: Sky) {}

	/** The colours it stands in, for something else that wants the same. */
	get colours(): Pick<Lit, 'mood' | 'chosen'> {
		return { mood: this.#lit.mood, chosen: this.#lit.chosen };
	}
	turn(lit: Lit): void {
		const other = this.#lit.mood !== lit.mood && this.#now.length > 0;
		this.#lit = lit;
		this.#aim();
		if (isStill()) this.snap();
		else if (other) this.#stir = 0.7;
	}
	/** Seconds that it is still livelier for, because its colours have just changed. */
	#stir = 0;

	#aim(): void {
		const paper = this.isLight();
		this.#goal = [...(this.#lit.chosen ? asChosen : channels)(this.#lit.mood, paper), ...(this.ground?.() ?? (paper ? PAPER : BLACK)), this.#lit.strength * (paper ? 1 : 0.88)];
		if (this.#now.length) return;
		this.#now = this.#goal.slice();
		const before = this.after;
		if (!before || !before.#now.length) return;
		this.#time = before.#time;
		this.#now.splice(0, 15, ...before.#now.slice(0, 15));
	}
	/** Straight to where it was going. */
	snap(): void {
		this.#aim();
		this.#now = this.#goal.slice();
		this.#draw();
	}

	open(pane: Pane): () => void {
		const canvas = (pane.canvas = pane.frame.appendChild(borrow()));
		skies.add(this);
		this.#panes.add(pane);
		const whole = pane.fade === undefined;
		const measure = () => {
			const { clientWidth: w, clientHeight: h } = pane.frame;
			if (!w || !h) return;
			if (whole) [this.#width, this.#height] = [w, h];
			else this.#strip = h;
			this.#draw();
		};
		const sizing = new ResizeObserver(measure);
		sizing.observe(pane.frame);
		// The whole light keeps the time; a strip of it is drawn in the same breath.
		const stop = whole ? animate(pane.frame, 32, (passed) => this.#step(passed)) : undefined;
		return () => {
			sizing.disconnect();
			stop?.();
			this.#panes.delete(pane);
			giveBack(canvas);
			if (!this.#panes.size) skies.delete(this);
		};
	}
	#strip = 0;

	#step(passed: number): void {
		if (light.swells !== this.#swells) {
			this.#swells = light.swells;
			this.#swelling = 1;
		}
		this.#swelling = Math.max(0, this.#swelling - passed / 1.6);
		this.#stir = Math.max(0, this.#stir - passed);
		const wanted = Math.max(this.#swelling > 0 ? 1 : 0, this.busy ? 0.5 : 0, this.#stir > 0 ? 0.4 : 0);
		this.#energy += (wanted - this.#energy) * (1 - Math.exp(-passed * (wanted > this.#energy ? 3.5 : 1.1)));
		this.#time += passed * PACE * (1 + this.#energy * 1.6);
		this.#now = this.#now.map((v, i) => {
			const left = this.#goal[i] - v;
			return Math.abs(left) < 0.002 ? this.#goal[i] : v + left * (1 - Math.exp(-passed * (i < 15 ? SPREAD[Math.floor(i / 3)] : 5)));
		});
		this.#draw();
	}

	/** As it is at this moment, for a pane that comes back into sight. */
	show = (): void => this.#draw();

	#draw(): void {
		if (!this.#width || !this.#now.length) return;
		const wide = Math.max(0, Math.min(1, (this.#width - 390) / 700));
		const values: Values = {
			time: this.#time, wide, c: this.#now.slice(0, 15), page: this.#now.slice(15, 18),
			// Brighter than this, paper is only white.
			strength: Math.min(this.isLight() ? 1 : 1.5, this.#now[18] * (1 + this.#energy * 0.5)),
			// How far its colours wander from what they are. A yellow that was asked for should not turn up orange.
			sway: this.#lit.chosen ? 0.3 : 1
		};
		const scale = this.#width > 700 ? 1 : 1.5;
		for (const pane of this.#panes) {
			// Once at least, so that there is a picture when it is wanted.
			if (pane.begun && pane.off?.()) continue;
			const height = pane.fade === undefined ? this.#height : this.#strip;
			if (height && pane.canvas && paint(pane.canvas, 'light', this.#width, height, scale, { ...values, part: height / this.#height, fade: (pane.fade ?? 0) / height + 0.0001 })) {
				pane.begun = true;
				pane.drawn();
			}
		}
	}
}

/** The one behind the page, which the bars at the top are cut from. */
export const pageSky = new Sky(() => theme.light);

/** The theme has changed: all at once, and in step with the rest of the page. */
export function snapSkies(): void {
	for (const sky of skies) sky.snap();
	hold(120);
}
