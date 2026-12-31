import { ApiError } from '$lib/api/errors';
import type { Chat, ChatPage, Message, Page } from '$lib/api/schema';
import type { Rpc } from '$lib/api/rpc';
import { ACTIONS, ESSAY_CHANGES, bookOf, unnamed, type Answers } from './actions';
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
	#checking: Promise<boolean> | null = null;
	#connection = 0;
	#sending: Promise<Sent> | null = null;
	#account = 0;
	#chatRevision = 0;
	#local = Promise.resolve();

	/** Apply local read-modify-write operations in order, without serializing network calls. */
	#enqueue<T>(work: () => Promise<T>): Promise<T> {
		const next = this.#local.then(work);
		this.#local = next.then(() => {}, () => {});
		return next;
	}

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
			this.#connection++;
			this.#checking = null;
		};
	}
	#seen = () => void (!document.hidden && !this.online && this.check());

	#down(again = 0): void {
		this.#connection++;
		this.#checking = null;
		this.online = false;
		clearTimeout(this.#probe);
		// The browser says when a connection is there. Whether anything comes through it has to be tried.
		if (navigator.onLine) this.#probe = setTimeout(() => void this.check(again + 1), Math.min(60_000, 4000 * 2 ** again));
	}
	/** Whether the server can be reached, whatever it says. */
	check(again = 0): Promise<boolean> {
		if (!navigator.onLine) {
			this.#down();
			return Promise.resolve(false);
		}
		if (this.#checking) return this.#checking;
		clearTimeout(this.#probe);
		const generation = this.#connection;
		const task = Promise.resolve().then(() => this.#check(again, generation)).finally(() => {
			if (this.#checking === task) this.#checking = null;
		});
		this.#checking = task;
		return task;
	}
	async #check(again: number, generation: number): Promise<boolean> {
		if (generation !== this.#connection) return false;
		try {
			await fetch(`${this.server}/auth/v1/health`, { mode: 'no-cors', cache: 'no-store', signal: AbortSignal.timeout(8000) });
			if (generation !== this.#connection) return false;
			if (!navigator.onLine) return this.#down(), false;
			clearTimeout(this.#probe);
			this.online = true;
			this.since = null;
			return true;
		} catch {
			if (generation === this.#connection) this.#down(again);
			return false;
		}
	}

	/** Whose things are kept. Nobody's are shown to anybody else. */
	async follow(reader: string | null): Promise<void> {
		if (this.#reader === (reader ?? '')) return;
		const account = ++this.#account;
		this.#reader = reader ?? '';
		this.since = null;
		this.#sending = null;
		this.waiting = [];
		if (!reader) return;
		await this.#enqueue(async () => {
			const all = await waiting.of(reader);
			if (this.#account === account) this.waiting = all;
		});
		void answers.tidy();
	}
	/** They have signed out, or were. What they did and could not send waits for them, unless they left on purpose. */
	async forget(reader: string, all: boolean): Promise<void> {
		await this.#enqueue(() => Promise.all([answers.forget(reader), all && waiting.forget(reader)]));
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
			const account = this.#account;
			const chatRevision = this.#chatRevision;
			const reader = mine ? this.#reader : '';
			const action = mine && reader ? ACTIONS[fn] : undefined;
			if (action) {
				await this.#local;
				if (account !== this.#account) throw new ApiError('unauthorized');
			}
			const queued = action && this.waiting.find((one) => one.key === action.key(args));
			try {
				// A page that was kept brings the answers it was made of, so those are asked for all the same.
				if (mine && !navigator.onLine) throw new ApiError('offline');
				// What is not there yet has no name to call it by.
				const asked = unnamed(args.p_id) && fn === 'save_reading_log' ? { ...args, p_id: null } : args;
				const body = await call<T>(fn, asked);
				if (mine && account !== this.#account) throw new ApiError('unauthorized');
				const removed = fn === 'leave_chat' || (fn === 'answer_request' && args.p_accept === false);
				if (reader && ((removed && (body as { ok?: boolean } | null)?.ok) || (fn === 'get_chat' && body === null))) {
					this.#chatRevision++;
					await this.#enqueue(() => this.#forgetChat(reader, removed ? args.p_chat : args.p_id)).catch(() => {});
					if (account !== this.#account) throw new ApiError('unauthorized');
				} else if (reader && (fn === 'get_chat' || fn === 'my_chats')) {
					void this.#enqueue(async () => {
						if (account !== this.#account || chatRevision !== this.#chatRevision) return;
						if (fn === 'get_chat' && args.p_since) await this.#follows(reader, args, body);
						else await answers.put({ reader, fn, args: named(args), at: Date.now(), body });
					}).catch(() => {});
				} else if (kept(fn, args)) {
					void answers.put({ reader, fn, args: named(args), at: Date.now(), body });
				} else if (reader && (action || ESSAY_CHANGES.has(fn)) && (body as { ok?: boolean } | null)?.ok) {
					const cached = this.#enqueue(async () => {
						if (account === this.#account) await this.#done(reader, fn, args, body as Args, queued);
					}).catch(() => {});
					// The writer can close as soon as Saved appears, taking any unfinished cache write with it.
					if (ESSAY_CHANGES.has(fn)) await cached;
					if (account !== this.#account) throw new ApiError('unauthorized');
				}
				return body;
			} catch (e) {
				if (mine && account !== this.#account) throw new ApiError('unauthorized');
				if (!cut(e)) throw e;
				if (navigator.onLine) void this.check();
				if (kept(fn, args)) {
					await this.#local;
					const had = await answers.get(reader, fn, named(args));
					if (mine && account !== this.#account) throw new ApiError('unauthorized');
					if (!had) throw e;
					this.since = Math.min(this.since ?? Infinity, had.at);
					return had.body as T;
				}
				const said = action && await this.#enqueue(async () =>
					account === this.#account ? this.#later(reader, fn, args) : null
				);
				if (mine && account !== this.#account) throw new ApiError('unauthorized');
				if (!said) throw e;
				return said as T;
			}
		};
	}

	/** Leaving or declining clears older pages too, including the inbox preview. */
	async #forgetChat(reader: string, id: unknown): Promise<void> {
		if (typeof id !== 'string') return;
		const known = this.#answers(reader);
		await Promise.all([
			known.change<ChatPage | null>('get_chat', (page, args) => args.p_id === id ? null : page),
			known.change<Page<Chat>>('my_chats', (page) =>
				page.items.some(chat => chat.id === id) ? { ...page, items: page.items.filter(chat => chat.id !== id) } : page
			)
		]);
	}

	/** A few more messages in a conversation that is kept. */
	async #follows(reader: string, args: Args, body: unknown): Promise<void> {
		const page = body as ChatPage | null;
		if (!page?.items.length) return;
		const changed = new Map(page.items.map(m => [m.id, m]));
		const deleted = new Set(page.items.filter(m => m.deleted).map(m => m.id));
		for (const had of await answers.of(reader, 'get_chat')) {
			if (reader !== this.#reader) return;
			const query = JSON.parse(had.args) as Args;
			if (!had.body || query.p_id !== args.p_id) continue;
			const before = had.body as ChatPage;
			const older = Boolean(query.p_cursor);
			if (older && !before.items.some(m => changed.has(m.id) || (m.reply && deleted.has(m.reply.id)))) continue;
			const all = new Map(before.items.map(m => [m.id, m]));
			for (const m of page.items) {
				if (m.deleted) all.delete(m.id);
				else if (!older || all.has(m.id)) all.set(m.id, m);
			}
			const items = [...all.values()].map((message): Message => {
				const reply = message.reply;
				if (!reply || !deleted.has(reply.id)) return message;
				return { ...message, reply: { ...reply, body: '', what: null, deleted: true } };
			});
			items.sort((a, b) => a.createdAt.localeCompare(b.createdAt) || a.id.localeCompare(b.id));
			const { hasMore: _, nextCursor: __, ...rest } = page;
			await answers.put({ ...had, at: Date.now(), body: { ...before, ...rest, items: older ? items : items.slice(-120) } });
		}
	}

	/** The server said yes: what is kept here says the same, and nothing older about it is still to be sent. */
	async #done(reader: string, fn: string, args: Args, result: Args, queued?: Waiting): Promise<void> {
		const known = this.#answers(reader);
		const action = ACTIONS[fn];
		if (action) {
			const current = this.waiting.find((one) => one.key === action.key(args));
			if (current && current !== queued) return;
			if (current) await this.discard(current.key);
			if (reader !== this.#reader || this.waiting.some((one) => one.key === action.key(args))) return;
		}
		if (ESSAY_CHANGES.has(fn)) {
			// A new essay has no get_own_essay response yet. Keep the first save too.
			const id = args.p_id ?? result.id;
			if (!id) return;
			const key = named({ p_id: id });
			const previous = await answers.get(reader, 'get_own_essay', key);
			if (reader !== this.#reader || (!previous?.body && fn !== 'save_essay')) return;
			const before = previous?.body as Args | undefined;
			const { ok: _, excerpt: __, ...fields } = result;
			if (typeof fields.rev === 'number' && typeof before?.rev === 'number' && fields.rev < before.rev) return;
			const body = fn === 'delete_essay' ? null : {
				...before, ...fields, ...(fn === 'save_essay' ? { content: args.p_content } : {})
			};
			await answers.put({ reader, fn: 'get_own_essay', args: key, at: Date.now(), body });
			return;
		}
		await action?.apply?.(args, result, known);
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
		if (reader !== this.#reader) return null;
		if (unnamed(args.p_id)) {
			// About a log that is itself still waiting, so it is that one which changes.
			const key = `log:${bookOf(args.p_id)}`;
			const log = this.waiting.find((w) => w.key === key);
			if (fn === 'delete_reading_log') {
				if (!log || !(await this.discard(key))) return null;
				await action.apply?.(args, result, known);
				return result;
			}
			if (!log) return null;
			const updated = fn === 'save_reading_log' ? args : {
				...log.args, p_page: args.p_page, p_page_count: args.p_page_count ?? log.args.p_page_count
			};
			one = { ...log, at: Math.max(one.at, log.at + 1), tries: 0, args: { ...updated, p_id: null } };
		}
		const previous = this.waiting.find((w) => w.key === one.key);
		if (previous) one.at = Math.max(one.at, previous.at + 1);
		if (!(await waiting.put(one))) return null;
		// Once durable, the change must remain visible even if a cached response is damaged.
		if (this.#reader === reader) this.waiting = [...this.waiting.filter(({ key }) => key !== one.key), one];
		try {
			await action.apply?.(args, result, known);
		} catch {
			// The next successful read refreshes the cache.
		}
		return result;
	}

	async discard(key: string): Promise<boolean> {
		const entry = this.waiting.find((one) => one.key === key);
		if (!entry || !(await waiting.settle(entry))) return false;
		this.waiting = this.waiting.filter((one) => one !== entry);
		return true;
	}

	/** Sends what is waiting, in order. Stops when the connection goes again. */
	send(call: Rpc): Promise<Sent> {
		if (this.#sending) return this.#sending;
		const task = this.#send(call).finally(() => {
			if (this.#sending === task) this.#sending = null;
		});
		this.#sending = task;
		return task;
	}
	async #send(call: Rpc): Promise<Sent> {
		const sent: Sent = { done: 0, refused: [] };
		const reader = this.#reader;
		const account = this.#account;
		await this.#local;
		if (!reader) return sent;
		for (const one of await waiting.of(reader)) {
			if (!(await waiting.still(one))) continue;
			if (this.#account !== account) break;
			let result: Args;
			try {
				result = await call<Args>(one.fn, one.args);
				// Logged on another device in the meantime. This is what they said last.
				if (this.#account !== account) break;
				if (result.error === 'exists' && one.fn === 'save_reading_log') {
					if (!(await waiting.still(one)) || this.#account !== account) continue;
					result = await call<Args>(one.fn, { ...one.args, p_id: (result.log as { id: string }).id });
				}
			} catch (e) {
				if (this.#account !== account || cut(e) || (e instanceof ApiError && (e.kind === 'unauthorized' || e.status === 429))) break;
				// It may only be a bad moment. What comes after it can go all the same.
				const tries = (one.tries ?? 0) + 1;
				if (tries < TRIES) {
					await waiting.settle(one, tries);
					continue;
				}
				result = { ok: false, message: 'The server had trouble with it.' };
			}
			if (this.#account !== account || result.error === 'rate_limited') break;
			// Something newer may have taken its place while it was on its way.
			if (!(await waiting.settle(one))) continue;
			if (this.#account !== account) break;
			this.waiting = this.waiting.filter(({ key, at }) => key !== one.key || at !== one.at);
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
