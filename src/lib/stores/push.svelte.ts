import { browser } from '$app/environment';
import { ApiError, errorMessage } from '$lib/api/errors';
import { dropPush, savePush } from '$lib/api/mutations';
import { accessToken } from '$lib/api/supabase';
import { isNativeApp } from '$lib/native';
import { inBrowser, type Leave, type News, type Way } from '$lib/push';
import { siteOrigin } from '$lib/site';
import { toasts } from './toasts.svelte';

/** Whether they want them on this device, and what the server knows of it. */
const WISH = 'tractatus-push';
const SAVED = 'tractatus-push-saved';
const WEEK = 7 * 86_400_000;
const read = (key: string) => {
	try {
		return browser ? localStorage.getItem(key) : null;
	} catch {
		return null;
	}
};
const write = (key: string, value: string) => {
	try {
		localStorage.setItem(key, value);
	} catch {
		// Without storage it is asked again next time.
	}
};
const way = async (): Promise<Way> => (isNativeApp() ? (await import('$lib/native/push')).onAndroid : inBrowser);
/** Which session it is, as the database calls it. */
function sessionOf(token: string): string {
	return JSON.parse(atob(token.split('.')[1].replace(/-/g, '+').replace(/_/g, '/'))).session_id ?? '';
}

/** Notifications of the phone or computer itself, on this device. On, unless somebody turns them off or their system says no. */
class Push {
	/** Null until it is known. */
	leave = $state<Leave | null>(null);
	busy = $state(false);
	/** Refresh the notifications page when a new non-chat notice arrives in the foreground. */
	noticeRevision = $state(0);
	#wish = $state(read(WISH));
	#reader: string | null = null;
	/** What a device needs to know of the server. Without it there is nothing to turn on. */
	#key = $state<string | null>(null);
	#heard = false;
	#onnews: ((news: News) => void) | null = null;
	#revision = 0;

	readonly on = $derived(this.leave === 'granted' && this.#wish === 'on');
	/** Nothing was decided on this device yet, so they are still to be turned on. */
	readonly open = $derived((this.leave === 'prompt' || this.leave === 'granted') && this.#wish === null && this.#key !== null);

	#want(wish: 'on' | 'off') {
		this.#wish = wish;
		write(WISH, wish);
	}

	/** Whoever is signed in now is who it is for. `onnews` when something came while they are looking. */
	async follow(reader: string | null, onnews: (news: News) => void): Promise<void> {
		const before = this.#reader;
		this.#reader = reader;
		this.#onnews = reader ? onnews : null;
		const revision = ++this.#revision;
		if (before && before !== reader) await this.clear();
		if (!reader || revision !== this.#revision) return;
		const here = await way();
		if (revision !== this.#revision) return;
		if (!this.#heard) {
			this.#heard = true;
			here.heard((news) => {
				if (!this.#onnews || this.#wish === 'off') return;
				if (news.channel !== 'messages' && !news.tag?.startsWith('liked:')) this.noticeRevision++;
				this.#onnews(news);
			});
		}
		await this.look();
		if (revision !== this.#revision) return;
		// Said again now and then, since the address can change and the session does.
		if (this.on) await this.#register(revision).catch(() => {});
		else if (this.leave !== 'never' && this.#wish === null) await this.#ask().catch(() => {});
	}

	/** What the phone or browser says about it. They can change it there. */
	async look(): Promise<void> {
		this.leave = await (await way()).allowed().catch((): Leave => 'never');
	}

	/** By itself, and once. In a browser that has not been asked yet it has to come from a press, any press. */
	async offer(): Promise<void> {
		if (this.#reader && !this.busy && this.open) await this.turnOn(true);
	}
	get needsPress(): boolean {
		return this.leave === 'prompt' && !isNativeApp();
	}

	async turnOn(quietly = false): Promise<void> {
		if (this.busy || !this.#reader) return;
		this.busy = true;
		const revision = ++this.#revision;
		try {
			const here = await way();
			this.leave = await here.ask();
			if (revision !== this.#revision) return;
			if (this.leave !== 'granted') {
				if (quietly || this.leave === 'prompt') this.#want('off');
				return;
			}
			await this.#register(revision, true);
			if (revision !== this.#revision) return;
			this.#want('on');
		} catch (e) {
			if (!quietly && revision === this.#revision) toasts.error(errorMessage(e));
		} finally {
			this.busy = false;
		}
	}

	async turnOff(): Promise<void> {
		if (this.busy) return;
		this.busy = true;
		this.#revision++;
		this.#want('off');
		try {
			const here = await way();
			const endpoint = await here.leave();
			write(SAVED, '');
			if (endpoint) await dropPush([endpoint]);
			await here.clear();
		} catch {
			// The device has let go of the address, so whatever is still sent there comes to nothing.
		} finally {
			this.busy = false;
		}
	}

	settings = async () => (await way()).settings?.();
	/** They have seen it here, or on another device, so it need not be up there any longer. */
	clear = async (tag?: string) => (await way()).clear(tag).catch(() => {});

	async #ask(): Promise<string> {
		if (this.#key) return this.#key;
		const response = await fetch(`${siteOrigin()}/api/push`);
		// Read whatever it is. An answer that nobody reads keeps its connection.
		const said = (await response.json().catch(() => null)) as { key?: string } | null;
		if (!response.ok || !said?.key) throw new Error('Notifications cannot be turned on right now. Try again later.');
		return (this.#key = said.key);
	}

	async #register(revision: number, always = false): Promise<void> {
		const token = await accessToken();
		if (!token) throw new ApiError('unauthorized');
		const here = await way();
		const key = await this.#ask();
		if (revision !== this.#revision) return;
		const address = await here.address(key);
		if (revision !== this.#revision) return;
		const mark = `${sessionOf(token)} ${address.endpoint}`;
		const [at, saved] = (read(SAVED) ?? '').split('|');
		if (!always && saved === mark && Date.now() - Number(at) < WEEK) return;
		const result = await savePush(address);
		if (revision !== this.#revision) return;
		if (!result.ok) throw new Error(result.message);
		write(SAVED, `${Date.now()}|${mark}`);
	}
}

export const push = new Push();
