import { setBlock, setBookmark, setFollow, setReadingGoal } from '$lib/api/mutations';
import { mySocial } from '$lib/api/queries';
import type { MessagePolicy } from '$lib/api/schema';
import { errorMessage } from '$lib/api/errors';
import { light } from './light.svelte';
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
	#busy = new Set<string>();

	/** Whether they follow anybody at all. */
	get alone(): boolean {
		return !this.#following.size;
	}
	follows = (userId: string) => this.#following.has(userId);
	blocks = (userId: string) => this.#blocked.has(userId);
	saved = (essayId: string) => this.#saved.has(essayId);

	async load(owner: string | null): Promise<void> {
		if (owner !== this.#owner) {
			this.#owner = owner;
			this.#following = this.#blocked = this.#saved = new Set();
			this.goals = {};
			this.unread = this.chats = 0;
			this.countsTime = false;
			this.hasRecoveryCode = true;
			this.ready = false;
		}
		if (!owner) return;
		try {
			const mine = await mySocial();
			// A write in flight knows better than an answer that left before it.
			if (this.#owner !== owner || this.#busy.size) return;
			this.#following = new Set(mine.following);
			this.#blocked = new Set(mine.blocked);
			this.#saved = new Set(mine.saved);
			this.goals = mine.goals ?? {};
			this.unread = mine.unread;
			this.chats = mine.chats ?? 0;
			this.messagesFrom = mine.messagesFrom ?? 'everyone';
			this.countsTime = mine.countsTime ?? false;
			this.hasRecoveryCode = mine.hasRecoveryCode;
			this.ready = true;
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

	/** Answers with the new follower count, or null when it did not happen. */
	async setFollow(person: { userId: string; username: string }, on: boolean): Promise<number | null> {
		if (this.#busy.has(person.userId)) return null;
		this.#busy.add(person.userId);
		const before = this.#following;
		this.#following = toggled(before, person.userId, on);
		try {
			const result = await setFollow(person.username, on);
			if (!result.ok) throw new Error(result.message);
			return result.followerCount;
		} catch (e) {
			this.#following = toggled(this.#following, person.userId, !on);
			toasts.error(errorMessage(e));
			return null;
		} finally {
			this.#busy.delete(person.userId);
		}
	}

	async setSaved(essayId: string, on: boolean): Promise<void> {
		if (this.#busy.has(essayId)) return;
		this.#busy.add(essayId);
		this.#saved = toggled(this.#saved, essayId, on);
		try {
			const result = await setBookmark(essayId, on);
			if (!result.ok) throw new Error(result.message);
		} catch (e) {
			this.#saved = toggled(this.#saved, essayId, !on);
			toasts.error(errorMessage(e));
		} finally {
			this.#busy.delete(essayId);
		}
	}

	/** Throws, so the form can say why. */
	async setGoal(year: number, goal: number | null): Promise<void> {
		const result = await setReadingGoal(year, goal);
		if (!result.ok) throw new Error(result.message);
		this.goals = result.goals;
		if (goal) light.swell();
	}

	/** Throws, so a confirmation can stay open with the reason. */
	async setBlock(person: { userId: string; username: string }, on: boolean): Promise<void> {
		const result = await setBlock(person.username, on);
		if (!result.ok) throw new Error(result.message);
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
