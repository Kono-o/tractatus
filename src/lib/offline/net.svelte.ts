import { ApiError } from '$lib/api/errors';
import type { Rpc } from '$lib/api/rpc';
import { ACTIONS, AFTERWARDS, bookOf, unnamed, type Answers } from './actions';
import { answers, waiting, type Waiting } from './store';

/**
 * Between the app and the database. What was read is kept, and is the answer when there is no connection.
 * What is done without one is kept too, and sent when there is one again. Everything goes through here,
 * so nothing else has to know.
 */
const READS = new Set([
	'feed_page', 'following_feed', 'tag_feed', 'popular_tags', 'popular_books', 'recent_lists', 'list_essays', 'list_logs', 'list_lists', 'get_list', 'get_essay', 'get_log', 'public_profile', 'follow_list',
	'book_page', 'book_stats', 'discussion', 'my_bookmarks', 'my_social', 'my_profile', 'my_chats', 'get_chat', 'list_notifications', 'get_own_shelf', 'get_own_logs', 'get_own_essay', 'my_year', 'shared_year', 'years_around'
]);
type Args = Record<string, unknown>;
/** One conversation is asked for again and again, and only for what is new in it. */
const kept = (fn: string, args: Args) => READS.has(fn) && !args.p_since;
const named = (args: Args) => JSON.stringify(Object.fromEntries(Object.entries(args).filter(([, value]) => value != null)));

/** The connection went, or it is there and nothing comes through it. */
const cut = (e: unknown): boolean => e instanceof ApiError && (e.kind === 'offline' || (e.kind === 'server' && (e.status === 0 || e.status >= 502)));
/** How often something is tried that the server stumbles over, before it is given up. Each time the connection comes back, or the app is opened. */
const TRIES = 4;

class Net {
	/** Where the database is. */
	server = '';
	online = $state(true);
	/** What is still to be sent. */
	waiting = $state.raw<Waiting[]>([]);
	/** From when the oldest thing is that was shown for want of a newer one. */
	since = $state<number | null>(null);
	#reader = '';
	#probe: ReturnType<typeof setTimeout> | undefined;
	#sending: Promise<Sent> | null = null;

	start(): () => void {
		const look = () => {
			clearTimeout(this.#probe);
			if (navigator.onLine) void this.check();
			else this.#down();
		};
		if (!navigator.onLine) this.#down();
		addEventListener('online', look);
		addEventListener('offline', look);
		document.addEventListener('visibilitychange', this.#seen);
		return () => {
			removeEventListener('online', look);
			removeEventListener('offline', look);
			document.removeEventListener('visibilitychange', this.#seen);
			clearTimeout(this.#probe);
		};
	}
	#seen = () => void (!document.hidden && !this.online && this.check());

	#down(again = 0): void {
		this.online = false;
		clearTimeout(this.#probe);
		// The browser says when a connection is there. Whether anything comes through it has to be tried.
		if (navigator.onLine) this.#probe = setTimeout(() => void this.check(again + 1), Math.min(60_000, 4000 * 2 ** again));
	}
	/** Whether the server can be reached, whatever it says. */
	async check(again = 0): Promise<boolean> {
		if (!navigator.onLine) return this.#down(), false;
		try {
			await fetch(`${this.server}/auth/v1/health`, { mode: 'no-cors', cache: 'no-store', signal: AbortSignal.timeout(8000) });
			clearTimeout(this.#probe);
			this.online = true;
			this.since = null;
			return true;
		} catch {
			this.#down(again);
			return false;
		}
	}

	/** Whose things are kept. Nobody's are shown to anybody else. */
	async follow(reader: string | null): Promise<void> {
		if (this.#reader === (reader ?? '')) return;
		this.#reader = reader ?? '';
		this.waiting = [];
		if (!reader) return;
		const all = await waiting.of(reader);
		if (this.#reader === reader) this.waiting = all;
		void answers.tidy();
	}
	/** They have signed out, or were. What they did and could not send waits for them, unless they left on purpose. */
	async forget(reader: string, all: boolean): Promise<void> {
		await Promise.all([answers.forget(reader), all && waiting.forget(reader)]);
	}

	#answers = (reader: string): Answers => ({
		peek: async <T>(fn: string) => (await answers.of(reader, fn)).map(({ args, body }) => ({ args: JSON.parse(args) as Args, body: body as T })),
		change: async <T>(fn: string, to: (body: T, args: Args) => T) => {
			for (const one of await answers.of(reader, fn)) {
				const body = one.body == null ? one.body : to(one.body as T, JSON.parse(one.args));
				if (body !== one.body) await answers.put({ ...one, body });
			}
		}
	});

	/** The same for what others know: a book of the catalogue. */
	async remember<T>(what: string, id: string, read: () => Promise<T>): Promise<T> {
		try {
			const body = await read();
			void answers.put({ reader: '', fn: what, args: id, at: Date.now(), body });
			return body;
		} catch (e) {
			const had = await answers.get('', what, id);
			if (!had) throw e;
			return had.body as T;
		}
	}

	/** Puts what is kept between whoever asks and the server. `mine` is for what a reader asks as themselves. */
	between(call: Rpc, mine: boolean): Rpc {
		return async <T>(fn: string, args: Args = {}): Promise<T> => {
			const reader = mine ? this.#reader : '';
			const action = mine && reader ? ACTIONS[fn] : undefined;
			try {
				// A page that was kept brings the answers it was made of, so those are asked for all the same.
				if (mine && !navigator.onLine) throw new ApiError('offline');
				// What is not there yet has no name to call it by.
				const asked = unnamed(args.p_id) && fn === 'save_reading_log' ? { ...args, p_id: null } : args;
				const body = await call<T>(fn, asked);
				if (kept(fn, args)) void answers.put({ reader, fn, args: named(args), at: Date.now(), body });
				else if (args.p_since && fn === 'get_chat') void this.#follows(reader, args, body);
				else if (reader && (body as { ok?: boolean } | null)?.ok) void this.#done(reader, fn, args, body as Args);
				return body;
			} catch (e) {
				if (!cut(e)) throw e;
				if (navigator.onLine) void this.check();
				if (kept(fn, args)) {
					const had = await answers.get(reader, fn, named(args));
					if (!had) throw e;
					this.since = Math.min(this.since ?? Infinity, had.at);
					return had.body as T;
				}
				const said = action && (await this.#later(reader, fn, args));
				if (!said) throw e;
				return said as T;
			}
		};
	}

	/** A few more messages in a conversation that is kept. */
	async #follows(reader: string, args: Args, body: unknown): Promise<void> {
		const page = body as { items: { id: string; createdAt: string; deleted?: boolean }[] } | null;
		if (!page?.items.length) return;
		const had = (await answers.of(reader, 'get_chat')).find((one) => (JSON.parse(one.args) as Args).p_id === args.p_id && !(JSON.parse(one.args) as Args).p_cursor);
		if (!had?.body) return;
		const before = had.body as typeof page & object;
		const all = new Map([...before.items, ...page.items].map((m) => [m.id, m]));
		const { hasMore: _, nextCursor: __, ...rest } = page as unknown as Args;
		await answers.put({ ...had, at: Date.now(), body: { ...before, ...rest, items: [...all.values()].filter((m) => !m.deleted).sort((a, b) => a.createdAt.localeCompare(b.createdAt)).slice(-120) } });
	}

	/** The server said yes: what is kept here says the same, and nothing older about it is still to be sent. */
	async #done(reader: string, fn: string, args: Args, result: Args): Promise<void> {
		const known = this.#answers(reader);
		const action = ACTIONS[fn];
		if (action && this.waiting.some(({ key }) => key === action.key(args))) await this.discard(action.key(args));
		await (action?.apply ?? AFTERWARDS[fn])?.(args, result, known);
	}

	/** Does it here, and keeps it to be sent. Null when that is not possible. */
	async #later(reader: string, fn: string, args: Args): Promise<Args | null> {
		const known = this.#answers(reader);
		const action = ACTIONS[fn];
		const guess = await action.guess(args, known);
		if (!guess) return null;
		if (guess.ok === false) return guess;
		const result: Args = { ok: true, ...guess };
		let one: Waiting = { reader, key: action.key(args), fn, args, at: Date.now(), says: await action.says(args, known) };
		if (unnamed(args.p_id)) {
			// About a log that is itself still waiting, so it is that one which changes.
			const key = `log:${bookOf(args.p_id)}`;
			const log = this.waiting.find((w) => w.key === key);
			if (fn === 'delete_reading_log') {
				await this.discard(key);
				await action.apply?.(args, result, known);
				return result;
			}
			if (!log) return null;
			one = { ...log, args: { ...(fn === 'save_reading_log' ? args : { ...log.args, p_page: args.p_page, p_page_count: args.p_page_count }), p_id: null } };
		}
		if (!(await waiting.put(one))) return null;
		await action.apply?.(args, result, known);
		if (this.#reader === reader) this.waiting = [...this.waiting.filter(({ key }) => key !== one.key), one];
		return result;
	}

	async discard(key: string): Promise<void> {
		await waiting.drop(this.#reader, key);
		this.waiting = this.waiting.filter((one) => one.key !== key);
	}

	/** Sends what is waiting, in order. Stops when the connection goes again. */
	send(call: Rpc): Promise<Sent> {
		return (this.#sending ??= this.#send(call).finally(() => (this.#sending = null)));
	}
	async #send(call: Rpc): Promise<Sent> {
		const sent: Sent = { done: 0, refused: [] };
		const reader = this.#reader;
		if (!reader) return sent;
		for (const one of await waiting.of(reader)) {
			if (this.#reader !== reader) break;
			let result: Args;
			try {
				result = await call<Args>(one.fn, one.args);
				// Logged on another device in the meantime. This is what they said last.
				if (result.error === 'exists') result = await call<Args>(one.fn, { ...one.args, p_id: (result.log as { id: string }).id });
			} catch (e) {
				if (cut(e) || (e instanceof ApiError && (e.kind === 'unauthorized' || e.status === 429))) break;
				// It may only be a bad moment. What comes after it can go all the same.
				const tries = (one.tries ?? 0) + 1;
				if (tries < TRIES && (await waiting.still(one))) {
					await waiting.put({ ...one, tries });
					continue;
				}
				result = { ok: false, message: 'The server had trouble with it.' };
			}
			if (result.error === 'rate_limited') break;
			// Something newer may have taken its place while it was on its way.
			if (await waiting.still(one)) {
				await waiting.drop(reader, one.key);
				if (this.#reader === reader) this.waiting = this.waiting.filter(({ key, at }) => key !== one.key || at !== one.at);
			}
			if (result.ok) sent.done++;
			else sent.refused.push({ ...one, why: String(result.message ?? '') });
		}
		return sent;
	}
}
export interface Sent {
	done: number;
	refused: (Waiting & { why: string })[];
}

export const net = new Net();
