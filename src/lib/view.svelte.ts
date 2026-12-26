import { isHttpError, isRedirect, type LoadEvent } from '@sveltejs/kit';
import { browser } from '$app/environment';
import { page } from '$app/state';
import { ApiError, errorMessage } from './api/errors';
import { era } from './era';

/**
 * What a page shows, kept after the page is left. Going somewhere never waits for the network: a page
 * that was seen before is there at once and is read again behind the reader's back, and one that was not
 * is a placeholder until it has been read. The layout does the choosing, so inside a page `value` is there.
 */
export class View<T> {
	value = $state.raw() as T;
	ready = $state(false);
	problem = $state.raw<{ status: number; message: string } | null>(null);
	/** What was here is at another address now. The layout goes there once this page is the one on show. */
	moved = $state.raw<string | null>(null);
	/** What was scrolled in below it, by the name of its feed. */
	below = $state.raw<Record<string, unknown>>({});
	at = 0;
	#era = 0;
	#read: () => Promise<T>;
	#reading: Promise<boolean> | null = null;

	constructor(read: () => Promise<T>) {
		this.#read = read;
	}
	fill(value: T): this {
		this.value = value;
		this.#date();
		this.ready = true;
		this.problem = null;
		return this;
	}
	#date(): void {
		this.at = Date.now();
		this.#era = era();
	}
	get stale(): boolean {
		// Back shows a page as it was left, unless the reader changed something since.
		return this.#era !== era() || (!returning && Date.now() - this.at > FRESH);
	}
	/** True when it worked. When it did not, what was there stays, unless it is no longer anywhere. */
	refresh(): Promise<boolean> {
		return (this.#reading ??= this.#read()
			.then(
				(value) => {
					// The same again is no reason to draw anything anew, or to lose what was scrolled in below it.
					if (this.ready && JSON.stringify(value) === JSON.stringify(this.value)) this.#date();
					else this.fill(value);
					return true;
				},
				(e: unknown) => {
					if (isRedirect(e)) {
						this.moved = e.location;
						return true;
					}
					// Taken down since: there is no keeping it.
					const gone = isHttpError(e) && [404, 410].includes(e.status);
					if (gone) this.ready = false;
					// Nobody's mistake: the connection went, or the reader did before it was through.
					const cut = e instanceof ApiError || (e instanceof TypeError && /fetch|network|load failed/i.test(e.message));
					if (!this.ready) this.problem = isHttpError(e) ? { status: e.status, message: e.body.message } : { status: 500, message: cut ? errorMessage(e instanceof ApiError ? e : new ApiError('offline')) : 'Something went wrong on this page.' };
					if (!isHttpError(e) && !cut) console.error(e);
					return false;
				}
			)
			.finally(() => (this.#reading = null)));
	}
}

const views = new Map<string, View<unknown>>();
const FRESH = 20_000;
let started = false;
let returning = false;

/** From here on nothing waits. Until then the page the server drew is being taken over, and needs its data. */
export const startViews = (): void => void (started = true);
/** How far down each page was when it was left. */
const depths = new Map<string, number>();
let deep = false;
export function leaving(from: string, to: string, back: boolean): void {
	depths.set(from, scrollY);
	returning = back;
	deep = back && (depths.get(to) ?? Infinity) > 200;
}
/** Whether the page that is being made is seen from its top, so that the rest of it can follow. Not when the server drew it. */
export const fromTheTop = (): boolean => browser && started && !deep;

/** Makes a page's `load` out of a function that reads what it needs. */
export function view<E extends LoadEvent, T>(read: (event: E) => Promise<T>) {
	return async (event: E): Promise<{ view: View<T> }> => {
		const made = new View(() => read(event));
		if (!browser) return { view: made.fill(await read(event)) };

		const { pathname, searchParams } = event.url;
		const key = [pathname, ...['q', 'in', 'sort'].map((name) => searchParams.get(name))].join('\n');
		const known = views.get(key) as View<T> | undefined;
		if (known?.ready && !known.moved) {
			views.delete(key);
			views.set(key, known);
			if (known.stale) void known.refresh();
			return { view: known };
		}
		if (views.size > 40) views.delete(views.keys().next().value!);
		views.set(key, made);
		// The app's own shell has nothing drawn in it, so there is nothing to wait for there either.
		// Nor does it do to clear away a page whose own box is being typed in.
		if (!started && document.getElementById('main')) made.fill(await read(event));
		else if (page.url.pathname === pathname) await made.refresh();
		else void made.refresh();
		return { view: made };
	};
}
