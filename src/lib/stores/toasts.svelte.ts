import { toneOf } from '$lib/tone';
import { buzz, type Sparks } from '$lib/touch';

/** What a message is about, which picks its icon and colour. */
export type Mark =
	| 'done' | 'book' | 'link' | 'copied' | 'gone' | 'kept' | 'pen' | 'published' | 'back' | 'file' | 'key'
	| 'out' | 'flag' | 'goal' | 'error' | 'offline' | 'wait';

export interface Toast {
	id: number;
	message: string;
	tone: 'info' | 'error';
	mark: Mark;
	/** How long it stays, unless a hand is on it. */
	lasts: number;
	action?: { label: string; run: () => void };
	/** Thrown from the icon, for the few things that deserve it. */
	spark?: Sparks;
}
type More = Partial<Pick<Toast, 'mark' | 'action' | 'spark'>>;

let nextId = 1;

class Toasts {
	items = $state<Toast[]>([]);
	/** Nothing is taken away from under a hand. */
	held = $state(false);
	#clocks = new Map<number, { timer: ReturnType<typeof setTimeout>; ends: number }>();

	show(message: string, { mark = 'done', action, spark }: More = {}): void {
		if (spark) buzz('done');
		this.#push({ id: nextId++, message, tone: 'info', mark, action, spark, lasts: action || spark ? 7000 : 3500 });
	}

	/** Something is on the clipboard. Since version 13 Android shows that by itself, picture and all. */
	copied(message: string, mark: Mark = 'copied'): void {
		if (!(Number(/Android (\d+)/.exec(navigator.userAgent)?.[1]) >= 13)) this.show(message, { mark });
	}

	error(message: string): void {
		buzz('wrong');
		const tone = toneOf(message);
		this.#push({ id: nextId++, message, tone: 'error', mark: tone === 'offline' || tone === 'wait' ? tone : 'error', lasts: 7000 });
	}

	clear(): void {
		for (const clock of this.#clocks.values()) clearTimeout(clock.timer);
		this.#clocks.clear();
		this.items = [];
		this.held = false;
	}

	dismiss(id: number): void {
		clearTimeout(this.#clocks.get(id)?.timer);
		this.#clocks.delete(id);
		this.items = this.items.filter((t) => t.id !== id);
		if (!this.items.length) this.held = false;
	}

	/** What a message was about is over. */
	drop(mark: Mark): void {
		for (const { id, mark: about } of this.items) if (about === mark) this.dismiss(id);
	}

	hold(): void {
		if (this.held) return;
		this.held = true;
		for (const { timer } of this.#clocks.values()) clearTimeout(timer);
		const now = Date.now();
		for (const clock of this.#clocks.values()) clock.ends -= now;
	}

	release(): void {
		if (!this.held) return;
		this.held = false;
		for (const [id, { ends }] of this.#clocks) this.#wind(id, Math.max(600, ends));
	}

	#wind(id: number, ms: number): void {
		this.#clocks.set(id, { timer: setTimeout(() => this.dismiss(id), ms), ends: Date.now() + ms });
	}

	#push(toast: Toast): void {
		// The same failure twice in a row is one message, not a stack of them.
		this.items = [...this.items.filter((t) => t.message !== toast.message), toast].slice(-3);
		for (const [id, clock] of this.#clocks) {
			if (this.items.some((item) => item.id === id)) continue;
			clearTimeout(clock.timer);
			this.#clocks.delete(id);
		}
		if (this.held) this.#clocks.set(toast.id, { timer: setTimeout(() => {}), ends: toast.lasts });
		else this.#wind(toast.id, toast.lasts);
	}
}

export const toasts = new Toasts();
