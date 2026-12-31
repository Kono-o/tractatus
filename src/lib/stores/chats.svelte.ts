import { auth } from '$lib/api/auth.svelte';
import { answerRequest, leaveChat, muteChat, readChat, sendMessage, setMessageLike, startChat, unsendMessage } from '$lib/api/mutations';
import { getChat, myChats } from '$lib/api/queries';
import { ApiError, errorMessage } from '$lib/api/errors';
import { net } from '$lib/offline/net.svelte';
import { keepUnsent, unsentChats, unsentIn } from '$lib/offline/unsent';
import type { AuthorRef, Chat, ChatPage, Message, Ref } from '$lib/api/schema';
import { appendPage } from '$lib/pagination';
import { uuid } from '$lib/id';
import { asInput } from '$lib/refs';
import { push } from './push.svelte';
import { social } from './social.svelte';

/** While people are writing, and once it has been quiet for a while. */
const BRISK = 2500;
const SLOW = 9000;
const QUIET_AFTER = 60_000;
/** The list, while it is on the screen. */
const LIST = 9000;

/** A message of the reader's own that the server has not got yet. */
export type Sending = Message & { failed?: string; /** Written without a connection. It goes by itself when there is one. */ held?: boolean; /** What a link in it leads to, still being looked up. */ late?: Promise<Ref[]> };

/** Asks again and again while somebody is looking: `every` says how long to wait after each answer. */
function keepAsking(ask: () => Promise<unknown>, every: () => number): () => void {
	let timer: ReturnType<typeof setTimeout>;
	let over = false;
	let running = false;
	const turn = async () => {
		if (over || running) return;
		running = true;
		clearTimeout(timer);
		if (document.visibilityState === 'visible') await ask().catch(() => {});
		running = false;
		if (!over) timer = setTimeout(turn, every());
	};
	const look = () => document.visibilityState === 'visible' && void turn();
	document.addEventListener('visibilitychange', look);
	timer = setTimeout(turn, every());
	return () => {
		over = true;
		clearTimeout(timer);
		document.removeEventListener('visibilitychange', look);
	};
}

/** Everything the reader is talking about with others, newest first. */
class Chats {
	items = $state.raw<Chat[]>([]);
	status = $state<'idle' | 'loading' | 'ready' | 'failed'>('idle');
	error = $state('');
	next = $state.raw<string | null>(null);
	#talks = new Map<string, Talk>();
	#owner: string | null = null;
	#watched = 0;
	#request = 0;

	follow(owner: string | null): void {
		if (owner === this.#owner) return;
		this.#owner = owner;
		this.#request++;
		this.error = '';
		this.items = [];
		this.next = null;
		this.status = 'idle';
		for (const talk of this.#talks.values()) talk.close();
		this.#talks.clear();
		if (owner && net.online) this.resume();
		// The list may be on the screen before it is known whose it is.
		if (owner && this.#watched) void this.load();
	}

	async load(): Promise<void> {
		const owner = this.#owner;
		if (!owner) return;
		const request = ++this.#request;
		if (this.status !== 'ready') this.status = 'loading';
		try {
			const page = await myChats();
			if (this.#request !== request) return;
			// Older ones that were fetched on this visit stay below.
			const fresh = new Set(page.items.map((c) => c.id));
			const oldest = page.items.at(-1)?.lastAt ?? '';
			const below = page.hasMore ? this.items.filter((c) => !fresh.has(c.id) && c.lastAt < oldest) : [];
			this.items = [...page.items, ...below];
			if (!below.length) this.next = page.hasMore ? page.nextCursor : null;
			this.error = '';
			this.status = 'ready';
			this.count();
		} catch (e) {
			if (this.#request !== request) return;
			this.error = errorMessage(e);
			if (this.status !== 'ready') this.status = 'failed';
		}
	}
	async more(): Promise<void> {
		if (!this.next) return;
		const owner = this.#owner;
		const request = this.#request;
		const cursor = this.next;
		const page = await myChats({ cursor });
		if (owner !== this.#owner || this.next !== cursor || request !== this.#request) return;
		const merged = appendPage({ items: this.items, hasMore: true, nextCursor: cursor }, page);
		this.items = merged.items;
		this.next = merged.nextCursor;
		this.count();
	}
	/** Keeps the list current. Call from an effect. */
	watch(): () => void {
		this.#watched++;
		void this.load();
		const stop = keepAsking(() => this.load(), () => LIST);
		return () => {
			this.#watched--;
			stop();
		};
	}

	of = (id: string): Chat | undefined => this.items.find((c) => c.id === id);
	/** What is newer in one conversation. The dot at the top follows. */
	put(chat: Chat): void {
		// Nothing in it yet, or not any more.
		this.items = !chat.last ? this.items.filter((c) => c.id !== chat.id) : [chat, ...this.items.filter((c) => c.id !== chat.id)].sort((a, b) => b.lastAt.localeCompare(a.lastAt));
		this.count();
	}
	drop(id: string): void {
		// A list fetched before leaving must not put the conversation back.
		this.#request++;
		if (this.status === 'loading') void this.load();
		this.items = this.items.filter((c) => c.id !== id);
		this.#talks.get(id)?.close();
		this.#talks.delete(id);
		if (this.#owner) keepUnsent(this.#owner, id, []);
		this.count();
	}
	/** With more of them than are here, the server knows better. */
	count(): void {
		if (this.status === 'ready' && !this.next) social.chats = this.items.filter((c) => c.unread && !c.muted).length;
	}

	talk(id: string): Talk {
		this.follow(auth.userId);
		let talk = this.#talks.get(id);
		if (!talk) this.#talks.set(id, (talk = new Talk(id)));
		return talk;
	}

	/** Something was said, before anybody asked for it. `here` is the page they are on. */
	heard(path: string, here: string): void {
		const target = path.split(/[?#]/)[0];
		const id = target.split('/')[2];
		if (id && here === target) void this.talk(id).refresh(true);
		if (this.status === 'ready' || this.#watched) void this.load();
	}

	/** There is a connection again, for what was written without one. */
	resume(): void {
		if (this.#owner) for (const id of unsentChats(this.#owner)) this.talk(id).resume();
	}

	/** Throws, so whoever asked can say why. */
	async start(people: string[], title = '', group = false): Promise<Chat> {
		const owner = this.#owner;
		const result = await startChat(people, title, group);
		if (owner !== this.#owner || owner !== auth.userId) throw new ApiError('unauthorized');
		if (!result.ok) throw new Error(result.message);
		this.put(result.chat);
		this.talk(result.chat.id).chat ??= result.chat;
		return result.chat;
	}
	async mute(id: string, on: boolean): Promise<void> {
		const owner = this.#owner;
		const result = await muteChat(id, on);
		if (owner !== this.#owner || owner !== auth.userId) throw new ApiError('unauthorized');
		if (!result.ok) throw new Error(result.message);
		const talk = this.talk(id);
		if (talk.chat) talk.chat = { ...talk.chat, muted: on };
		this.items = this.items.map((c) => (c.id === id ? { ...c, muted: on } : c));
		this.count();
	}
	async leave(id: string): Promise<void> {
		const owner = this.#owner;
		const result = await leaveChat(id);
		if (owner !== this.#owner || owner !== auth.userId) throw new ApiError('unauthorized');
		if (!result.ok) throw new Error(result.message);
		this.drop(id);
	}
	async answer(id: string, accept: boolean): Promise<void> {
		const owner = this.#owner;
		const result = await answerRequest(id, accept);
		if (owner !== this.#owner || owner !== auth.userId) throw new ApiError('unauthorized');
		if (!result.ok) throw new Error(result.message);
		if (!accept) return this.drop(id);
		const talk = this.talk(id);
		if (talk.chat) talk.chat = { ...talk.chat, asked: false };
		this.items = this.items.map((c) => (c.id === id ? { ...c, asked: false } : c));
	}
}

/** One conversation: what was said, and what is still on its way. It outlives its page, which then opens at once. */
export class Talk {
	messages = $state.raw<Message[]>([]);
	sending = $state.raw<Sending[]>([]);
	chat = $state.raw<Chat | null>(null);
	seen = $state.raw<ChatPage['seen']>([]);
	canWrite = $state(true);
	hasMore = $state(false);
	ready = $state(false);
	/** Not theirs, or not there. */
	missing = $state(false);
	error = $state('');
	/** What was being written when the page was left. */
	draft = '';
	attached = $state.raw<Ref[]>([]);
	answering = $state.raw<Message | null>(null);

	// A delayed history page may still include a message that was just unsent.
	#deleted = new Set<string>();
	#cursor: string | null = null;
	#since: string | null = null;
	#stirred = Date.now();
	#asking: Promise<void> | null = null;
	#again = false;
	#read = '';
	#clearedLikes = '';

	/** Whose side of it this is. An answer that comes after they have left is nobody's. */
	readonly #mine = auth.userId;
	#closed = false;
	#watchers = 0;
	close(): void {
		this.#closed = true;
	}
	get #over(): boolean {
		return this.#closed || auth.userId !== this.#mine;
	}

	constructor(readonly id: string) {
		if (auth.userId) {
			// Older versions could save a pending link preview as an empty object.
			const seen = new Set<string>();
			this.sending = unsentIn<Sending>(auth.userId, id)
				.filter((m) => m && typeof m.id === 'string' && m.id && typeof m.body === 'string' &&
					typeof m.createdAt === 'string' && typeof m.author?.username === 'string' &&
					Array.isArray(m.refs) && m.refs.every((ref) => typeof ref?.kind === 'string') &&
					!seen.has(m.id) && seen.add(m.id))
				.map((m) => ({ ...m, late: undefined }));
		}
	}
	resume(): void {
		this.sending = this.sending.map((m) => (m.held ? { ...m, held: undefined } : m));
		void this.#deliver();
	}
	/** Closing the app does not lose them. */
	#keep(): void {
		if (!this.#mine || this.#over) return;
		// Keep every pending id until acknowledged, including the rest of a batch being retried.
		// The server accepts a repeated id once, even when a response was lost.
		keepUnsent(this.#mine, this.id, this.sending.map(({ late, ...message }) => ({ ...message, held: !message.failed })));
	}

	/** Loads it and keeps it current while it is on the screen. Call from an effect. */
	watch(): () => void {
		this.#stirred = Date.now();
		void this.refresh();
		this.#clearedLikes = '';
		this.#watchers++;
		const stop = keepAsking(() => this.refresh(), () => (Date.now() - this.#stirred > QUIET_AFTER ? SLOW : BRISK));
		return () => {
			this.#watchers--;
			stop();
		};
	}

	refresh(changed = false): Promise<void> {
		if (this.#over) return Promise.resolve();
		if (this.#asking) {
			// A push can arrive after the server has already taken its snapshot.
			if (changed) this.#again = true;
			return this.#asking;
		}
		return (this.#asking = this.#ask().finally(() => {
			this.#asking = null;
			if (this.#again) {
				this.#again = false;
				return this.refresh();
			}
		}));
	}
	async #ask(): Promise<void> {
		try {
			const page = await getChat(this.id, { since: this.#since });
			if (this.#over) return;
			this.error = '';
			if (!page) return void (this.missing = true);
			this.missing = false;
			if (!this.#since) {
				this.#cursor = page.nextCursor;
				this.hasMore = page.hasMore && !!page.nextCursor;
			}
			const known = new Set(this.messages.map((m) => m.id));
			if (page.items.some((m) => !known.has(m.id))) this.#stirred = Date.now();
			this.#take(page.items);
			this.#since = page.at;
			this.chat = page.chat;
			this.canWrite = page.canWrite;
			this.seen = page.seen;
			this.ready = true;
			chats.put(page.chat);
		} catch (e) {
			this.error = errorMessage(e);
		}
	}
	/** Puts messages in their places. One that is here already is replaced, because it may have been liked, and one that was unsent goes. */
	#take(some: Message[], older = false): void {
		if (!some.length) return;
		const all = new Map(this.messages.map((m) => [m.id, m]));
		const deleted = this.#deleted;
		for (const message of some) {
			if (message.deleted) deleted.add(message.id);
			if (message.reply?.deleted) deleted.add(message.reply.id);
		}
		for (const id of deleted) all.delete(id);
		// Something may have happened to one that lies further back than what is here.
		const oldest = this.hasMore ? this.messages[0]?.createdAt : undefined;
		for (const m of some) {
			if (deleted.has(m.id) || (older && all.has(m.id))) continue;
			if (older || !oldest || m.createdAt >= oldest || all.has(m.id)) all.set(m.id, m);
		}
		this.messages = [...all.values()].sort((a, b) => a.createdAt.localeCompare(b.createdAt) || a.id.localeCompare(b.id));
		if (deleted.size) {
			this.messages = this.messages.map((message) => withoutDeletedReply(message, deleted));
			if (this.answering && deleted.has(this.answering.id)) this.answering = null;
		}
		const here = new Set(some.map((m) => m.id));
		if (this.sending.some((m) => here.has(m.id) || (m.reply && deleted.has(m.reply.id)))) {
			this.sending = this.sending.map((message) => withoutDeletedReply(message, deleted));
			this.sending = this.sending.filter((m) => !here.has(m.id));
			this.#keep();
		}
	}

	async older(): Promise<void> {
		if (!this.#cursor || !this.hasMore) return;
		const cursor = this.#cursor;
		const page = await getChat(this.id, { cursor });
		if (!page || this.#over || cursor !== this.#cursor) return;
		this.#take(page.items, true);
		this.#cursor = page.nextCursor;
		this.hasMore = page.hasMore && !!page.nextCursor && page.nextCursor !== cursor && page.items.length > 0;
	}

	/** A view can report an older row after another page of messages has arrived. */
	viewed(message: string): void {
		const last = this.messages.at(-1);
		if (this.#over || !this.#watchers || last?.id !== message || document.visibilityState !== 'visible') return;
		if (this.#clearedLikes !== message) {
			this.#clearedLikes = message;
			void push.clear(`liked:${this.id}`);
		}
		if (!this.chat?.unread || this.chat.asked || last.id === this.#read) return;
		this.#read = last.id;
		readChat(this.id, last.id)
			.then((result) => {
				if (this.#over || !this.chat || this.#read !== last.id) return;
				if (!result.ok || this.messages.at(-1)?.id !== last.id) return void (this.#read = '');
				void push.clear(`chat:${this.id}`);
				this.chat = { ...this.chat, unread: 0 };
				chats.put(this.chat);
				if (chats.next || chats.status !== 'ready') void social.load(auth.userId);
			})
			.catch(() => { if (this.#read === last.id) this.#read = ''; });
	}

	/** It is there at once, and says so if it could not be sent. */
	send(author: AuthorRef, body: string, refs: Ref[], reply: Message | null, late?: Promise<Ref[]>): void {
		this.#stirred = Date.now();
		const message: Sending = {
			late, id: uuid(), kind: 'text', author, createdAt: new Date().toISOString(), deleted: false, body: body.trim(), refs,
			reply: reply && { id: reply.id, username: reply.author.username, body: reply.body.slice(0, 160), what: reply.refs[0]?.kind ?? null, deleted: false }
		};
		if (this.sending.some((m) => m.held)) message.held = true;
		this.sending = [...this.sending, message];
		this.#keep();
		if (message.held && net.online) return this.resume();
		void this.#deliver();
	}
	retry(id: string): void {
		this.sending = this.sending.map((m) => (m.id === id ? { ...m, failed: undefined, held: undefined } : m));
		this.#keep();
		void this.#deliver();
	}
	discard(id: string): void {
		this.sending = this.sending.filter((m) => m.id !== id);
		this.#keep();
	}

	#busy = false;
	/** One at a time, so that they arrive in the order they were written. */
	async #deliver(): Promise<void> {
		if (this.#busy || this.#over) return;
		this.#busy = true;
		// Whoever is signed in by now must not say what somebody else wrote.
		for (let next; !this.#over && (next = this.sending.find((m) => !m.failed && !m.held)); ) {
			const { id, body, reply } = next;
			// What a link leads to is only extra. Without it the message goes all the same.
			const refs = next.late ? [...next.refs, ...(await next.late.catch(() => []))] : next.refs;
			if (this.#over) break;
			if (!this.sending.some((m) => m.id === id)) continue;
			if (next.late) this.sending = this.sending.map((m) => (m.id === id ? { ...m, refs, late: undefined } : m));
			try {
				const result = await sendMessage(this.id, id, body, refs.map(asInput), reply?.id ?? null);
				if (!result.ok) throw new Error(result.message);
				if (this.#over) break;
				this.#take([result.message]);
				if (this.chat && this.chat.lastAt <= result.message.createdAt) {
					const { message: m } = result;
					this.chat = { ...this.chat, asked: false, lastAt: m.createdAt, last: { username: m.author.username, mine: true, kind: 'text', deleted: false, body: m.body.slice(0, 160), what: m.refs[0]?.kind ?? null, createdAt: m.createdAt } };
					chats.put(this.chat);
				}
			} catch (e) {
				const held = e instanceof ApiError && e.kind === 'offline';
				const failed = held ? undefined : errorMessage(e);
				// Those behind it would only fail the same way, and must not overtake it.
				this.sending = this.sending.map((m) => (m.id === id || (held && !m.failed) ? { ...m, failed, held } : m));
				this.#keep();
			}
		}
		this.#busy = false;
	}

	/** There at once, and taken back if it did not work. */
	async like(id: string): Promise<void> {
		const [before, me] = [this.messages.find((m) => m.id === id), auth.userId];
		if (!before || !me) return;
		const likes = before.likes ?? [];
		const on = !likes.includes(me);
		this.#take([{ ...before, likes: on ? [...likes, me] : likes.filter((one) => one !== me) }]);
		try {
			const result = await setMessageLike(id, on);
			if (!result.ok) throw new Error(result.message);
			if (!this.#over && this.messages.some((m) => m.id === id)) this.#take([result.message]);
		} catch (e) {
			if (!this.#over && this.messages.some((m) => m.id === id)) this.#take([before]);
			throw e;
		}
	}

	/** As if it had never been said. */
	async unsend(id: string): Promise<void> {
		const result = await unsendMessage(id);
		if (!result.ok) throw new Error(result.message);
		const removed = this.messages.find((message) => message.id === id);
		if (removed) this.#take([{ ...removed, deleted: true }]);
		void this.refresh(true);
	}
}

function withoutDeletedReply<T extends Message>(message: T, deleted: Set<string>): T {
	const reply = message.reply;
	if (!reply || !deleted.has(reply.id)) return message;
	return { ...message, reply: { ...reply, body: '', what: null, deleted: true } };
}

export const chats = new Chats();

/** Sends something to several conversations at once. Answers with those it did not reach, and why. */
export async function sendTo(targets: { chat?: string; username?: string }[], body: string, refs: Ref[]): Promise<string[]> {
	const problems: string[] = [];
	const owner = auth.userId;
	const sent = new Set<string>();
	for (const { chat, username } of targets) {
		try {
			if (!owner || auth.userId !== owner) throw new ApiError('unauthorized');
			const id = chat ?? (await chats.start([username!])).id;
			if (sent.has(id)) continue;
			const result = await sendMessage(id, uuid(), body, refs.map(asInput));
			if (!result.ok) throw new Error(result.message);
			sent.add(id);
			if (auth.userId === owner) void chats.talk(id).refresh(true);
		} catch (e) {
			problems.push(errorMessage(e));
		}
	}
	void chats.load();
	return problems;
}

export const titleOf = (chat: Chat): string => chat.title || (chat.people.length ? chat.people.map((p) => `@${p.username}`).join(', ') : chat.kind === 'group' ? 'Only you' : 'Somebody who left');
