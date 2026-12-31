import { setBlock, setBookmark, setFollow, setReadingGoal } from '$lib/api/mutations';
import { mySocial } from '$lib/api/queries';
import type { MessagePolicy } from '$lib/api/schema';
import { errorMessage } from '$lib/api/errors';
import { net } from '$lib/offline/net.svelte';
import { light } from './light.svelte';
import { push } from './push.svelte';
import { toasts } from './toasts.svelte';

const POLL_MS = 60_000;

/** Whom the reader follows and has blocked, and how much news is waiting. Loaded once per account. */
class Social {
	unread = $state(0);
	/** Conversations with something new in them. */
	chats = $state(0);
	messagesFrom = $state<MessagePolicy>('everyone');
	countsTime = $state(false);
	hasRecoveryCode = $state(true);
	ready = $state(false);
	/** Books they mean to finish, by year. */
	goals = $state.raw<Record<string, number>>({});
	#saved = $state.raw<ReadonlySet<string>>(new Set());
	#following = $state.raw<ReadonlySet<string>>(new Set());
	#blocked = $state.raw<ReadonlySet<string>>(new Set());
	#owner: string | null = null;
	#request = 0;
	#busy = new Set<string>();
	/** How often something changed here. An answer that was asked for before that does not know of it. */
	#writes = 0;
	#preferences = new Map<string, symbol>();
	#changed = new Map<string, number>();

	/** Ignore polls started before or during a change to this particular setting. */
	changingPreference(key: 'messagesFrom' | 'countsTime' | 'hasRecoveryCode'): () => void {
		const token = Symbol();
		this.#preferences.set(key, token);
		return () => {
			if (this.#preferences.get(key) !== token) return;
			this.#preferences.delete(key);
			this.#changed.set(key, this.#request);
		};
	}

	/** Whether they follow anybody at all. */
	get alone(): boolean {
		return !this.#following.size;
	}
	follows = (userId: string) => this.#following.has(userId);
	blocks = (userId: string) => this.#blocked.has(userId);
	saved = (essayId: string) => this.#saved.has(essayId);

	async load(owner: string | null): Promise<void> {
		const request = ++this.#request;
		if (owner !== this.#owner) {
			this.#owner = owner;
			this.#busy = new Set();
			this.#preferences.clear();
			this.#changed.clear();
			this.#following = this.#blocked = this.#saved = new Set();
			this.goals = {};
			this.messagesFrom = 'everyone';
			this.unread = this.chats = 0;
			this.countsTime = false;
			this.hasRecoveryCode = true;
			this.ready = false;
		}
		if (!owner) return;
		try {
			const writes = this.#writes;
			const mine = await mySocial();
			if (request !== this.#request) return;
			// A write in flight knows better than an answer that left before it.
			if (!this.#busy.size && writes === this.#writes) {
				this.#following = new Set(mine.following);
				this.#blocked = new Set(mine.blocked);
				this.#saved = new Set(mine.saved);
				this.goals = mine.goals ?? {};
			}
			const current = (key: string) => !this.#preferences.has(key) && (this.#changed.get(key) ?? 0) < request;
			this.unread = mine.unread;
			this.chats = mine.chats ?? 0;
			if (current('messagesFrom')) this.messagesFrom = mine.messagesFrom ?? 'everyone';
			if (current('countsTime')) this.countsTime = mine.countsTime ?? false;
			if (current('hasRecoveryCode')) this.hasRecoveryCode = mine.hasRecoveryCode;
			this.ready = true;
			// Read on another device, so there is nothing left to tell of on this one.
			if (!this.chats && net.online) void push.clear('chat:*');
		} catch {
			// Asked again at the next poll. Pages report their own failures.
		}
	}

	/** Checks for news while somebody is looking. */
	watch(): () => void {
		let last = Date.now();
		const check = () => {
			if (document.visibilityState !== 'visible' || Date.now() - last < 30_000) return;
			last = Date.now();
			void this.load(this.#owner);
		};
		const timer = setInterval(check, POLL_MS);
		document.addEventListener('visibilitychange', check);
		return () => {
			clearInterval(timer);
			document.removeEventListener('visibilitychange', check);
		};
	}

	/** Something is being changed. Call the answer when that is over. Somebody else may be here by then, and it is not `mine` any more. */
	#begin(key: string): (() => void) & { mine: () => boolean } {
		const [owner, busy] = [this.#owner, this.#busy];
		this.#writes++;
		busy.add(key);
		return Object.assign(() => (this.#writes++, void busy.delete(key)), { mine: () => this.#owner === owner });
	}

	/** Answers with the new follower count, or null when it did not happen. */
	async setFollow(person: { userId: string; username: string }, on: boolean): Promise<number | null> {
		if (this.#busy.has(person.userId)) return null;
		const done = this.#begin(person.userId);
		const before = this.#following;
		this.#following = toggled(before, person.userId, on);
		try {
			const result = await setFollow(person.username, on);
			if (!result.ok) throw new Error(result.message);
			return result.followerCount;
		} catch (e) {
			if (!done.mine()) return null;
			this.#following = toggled(this.#following, person.userId, !on);
			toasts.error(errorMessage(e));
			return null;
		} finally {
			done();
		}
	}

	async setSaved(essayId: string, on: boolean): Promise<void> {
		if (this.#busy.has(essayId)) return;
		const done = this.#begin(essayId);
		this.#saved = toggled(this.#saved, essayId, on);
		try {
			const result = await setBookmark(essayId, on);
			if (!result.ok) throw new Error(result.message);
		} catch (e) {
			if (!done.mine()) return;
			this.#saved = toggled(this.#saved, essayId, !on);
			toasts.error(errorMessage(e));
		} finally {
			done();
		}
	}

	/** Throws, so the form can say why. */
	async setGoal(year: number, goal: number | null): Promise<void> {
		const owner = this.#owner;
		const result = await setReadingGoal(year, goal);
		if (!result.ok) throw new Error(result.message);
		if (this.#owner !== owner) return;
		this.#writes++;
		this.goals = result.goals;
		if (goal) light.swell();
	}

	/** Throws, so a confirmation can stay open with the reason. */
	async setBlock(person: { userId: string; username: string }, on: boolean): Promise<void> {
		const owner = this.#owner;
		const result = await setBlock(person.username, on);
		if (!result.ok) throw new Error(result.message);
		if (this.#owner !== owner) return;
		this.#writes++;
		this.#blocked = toggled(this.#blocked, person.userId, on);
		if (on) this.#following = toggled(this.#following, person.userId, false);
	}
}

function toggled(set: ReadonlySet<string>, key: string, on: boolean): ReadonlySet<string> {
	const next = new Set(set);
	if (on) next.add(key);
	else next.delete(key);
	return next;
}

export const social = new Social();
