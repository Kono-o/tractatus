import { errorMessage } from '$lib/api/errors';
import { APP_VERSION, isNativeApp } from '$lib/native';
import { dialogs } from '$lib/stores/dialogs.svelte';
import { download, findUpdate, isHere, isNewer, notesFor, pathOf, tidy, updater, type Update } from './updater';

const [SEEN, LATER, AUTO] = ['tractatus:version', 'tractatus:update-later', 'tractatus:update-auto'];
const HOUR = 3_600_000;

/** What Android answers when it will not install something, in words. */
const REASONS: Record<string, string> = {
	corrupt: 'The download was damaged on the way. Try again.',
	missing: 'The download is gone. Try again.',
	storage: 'There is not enough room on this phone. Free some space and try again.',
	conflict: 'This phone has a Tractatus that was signed with another key. Uninstall it, then install the new one from GitHub. What you saved is in your account.',
	blocked: 'This phone does not allow it.',
	failed: 'Android could not install it. Try again.'
};

/** localStorage throws where it is switched off, and none of this is worth failing over. */
const kept = {
	get: (key: string) => {
		try {
			return localStorage.getItem(key);
		} catch {
			return null;
		}
	},
	set: (key: string, value: string) => {
		try {
			localStorage.setItem(key, value);
		} catch {
			/* asked again next time */
		}
	}
};

const editing = () => location.pathname.startsWith('/write/');

/**
 * The Android app keeping itself up to date. On free Wi-Fi a new version is fetched before anyone is
 * told; then it is offered, and where Android allows it, installed by itself once the app is left alone.
 */
class Updates {
	found = $state.raw<Update | null>(null);
	stage = $state<'offered' | 'fetching' | 'ready' | 'permission' | 'installing' | 'failed'>('offered');
	/** 0 to 1. */
	progress = $state(0);
	error = $state('');
	/** The popup is showing. */
	open = $state(false);
	checking = $state(false);
	auto = $state(true);
	/** Android lets it be put in without a question. */
	silent = $state(false);
	/** What changed, after the app has been replaced by a newer one. */
	news = $state.raw<{ version: string; notes: string } | null>(null);

	/** The reader has pressed Update, so carry on without asking again. */
	#wanted = $state(false);
	#checked = 0;
	#started = false;

	/** Worth a small reminder while the popup is out of the way. */
	readonly working = $derived(this.#wanted && !this.open && (this.stage === 'fetching' || this.stage === 'ready'));

	#paused = false;
	#notesDue = false;
	loadingNotes = $state(false);
	#pendingNotes = '';
	#reminder?: ReturnType<typeof setTimeout>;
	#retry?: ReturnType<typeof setTimeout>;
	#later = '';
	#updating = false;

	async start(): Promise<void> {
		if (!isNativeApp() || this.#started) return;
		this.#started = true;
		this.auto = kept.get(AUTO) !== 'off';
		this.#later = kept.get(LATER) ?? '';
		const before = kept.get(SEEN);
		this.#notesDue = !!before && isNewer(APP_VERSION, before);
		if (!this.#notesDue) kept.set(SEEN, APP_VERSION);
		// Cleanup is separate from acknowledgement. Reopening unread notes must not erase a newer APK.
		if (this.#notesDue && kept.get('tractatus:update-cleaned') !== APP_VERSION) {
			kept.set('tractatus:update-cleaned', APP_VERSION);
			void tidy().catch(() => {});
		}

		const { App } = await import('@capacitor/app');
		await App.addListener('resume', () => {
			this.#paused = false;
			void this.#back().catch(() => {});
		});
		await App.addListener('pause', () => {
			this.#paused = true;
			void this.#away().catch(() => {});
		});
		window.addEventListener('online', () => this.#refresh());
		document.addEventListener('visibilitychange', () => {
			if (!document.hidden) this.#refresh();
		});
		await new Promise((done) => setTimeout(done, 1500));
		this.#refresh();
	}

	#refresh(): void {
		if (this.#paused || document.hidden) return;
		if (this.#notesDue && !this.loadingNotes && !this.#pendingNotes && !this.news) {
			void this.readNews().catch(() => this.#retryLater());
		}
		const elapsed = Date.now() - this.#checked;
		if (!this.open && !this.#wanted && (!this.#checked || elapsed < 0 || elapsed >= 6 * HOUR)) {
			void this.check().catch(() => this.#retryLater());
		}
		this.#present();
	}

	#retryLater(): void {
		if (this.#retry) return;
		this.#retry = setTimeout(() => {
			this.#retry = undefined;
			this.#refresh();
		}, 5 * 60_000);
	}

	/** A single cached release lets the reader revisit the notes offline. */
	async readNews(manual = false): Promise<void> {
		if (this.loadingNotes || this.news) return;
		this.loadingNotes = true;
		const key = 'tractatus:update-notes';
		const prefix = APP_VERSION + '\n';
		const cached = kept.get(key);
		try {
			const text = cached?.startsWith(prefix) ? cached.slice(prefix.length) : (await notesFor(APP_VERSION)).trim();
			if (!text) {
				this.finishNews();
				if (manual) throw new Error('There are no notes for this version.');
				return;
			}
			if (!cached?.startsWith(prefix)) kept.set(key, prefix + text);
			if (!manual || (!this.open && !this.#paused && !document.hidden)) this.#pendingNotes = text;
		} finally {
			this.loadingNotes = false;
			this.#present();
		}
	}

	finishNews(): void {
		kept.set(SEEN, APP_VERSION);
		this.#notesDue = false;
		this.#pendingNotes = '';
		this.news = null;
		this.#present(1500);
	}

	/** One pending wake-up, even after several resumes. Recheck visibility and focus at display time. */
	#present(delay = 0): void {
		clearTimeout(this.#reminder);
		if (this.#paused || document.hidden || this.news || this.open || this.#wanted) return;
		if (this.loadingNotes || (!this.#pendingNotes && (!this.found || this.checking || this.stage === 'fetching'))) return;
		if (delay || dialogs.busy || editing() || document.activeElement?.matches('input, textarea, [contenteditable]')) {
			this.#reminder = setTimeout(() => this.#present(), delay || 1000);
			return;
		}
		if (this.#pendingNotes) {
			this.news = { version: APP_VERSION, notes: this.#pendingNotes };
			return;
		}
		const [version, until] = this.#later.split(' ');
		const remaining = Number(until) - Date.now();
		if (version === this.found?.version && remaining > 0 && remaining <= 24 * HOUR) {
			this.#reminder = setTimeout(() => this.#refresh(), remaining);
			return;
		}
		this.open = true;
	}

	/** Returns whether there is a newer one. `asked` is someone pressing a button, who is always answered. */
	async check(asked = false): Promise<boolean> {
		if (this.checking || this.#wanted || this.open || this.stage === 'fetching' || this.#updating) {
			if (asked && this.found) this.open = true;
			return Boolean(this.found);
		}
		this.checking = true;
		let free = false;
		let found: Update | null;
		try {
			let it;
			[found, { it }] = await Promise.all([findUpdate(), updater()]);
			if (!found) {
				this.found = null;
				this.stage = 'offered';
				this.#checked = Date.now();
				return false;
			}
			const { silent, canInstall, metered } = await it.state();
			this.silent = silent && canInstall;
			this.stage = (await isHere(found)) ? 'ready' : 'offered';
			this.found = found;
			this.error = '';
			this.#checked = Date.now();
			free = !metered;
		} catch (error) {
			this.#checked = 0;
			this.#retryLater();
			if (!this.found) throw error;
			if (asked) this.open = true;
			else queueMicrotask(() => this.#present(1000));
			return true;
		} finally {
			this.checking = false;
		}
		// By itself it is fetched first and offered after, so that there is nothing left to wait for.
		if (!asked && free && this.auto && this.stage === 'offered') await this.#fetch().catch(() => (this.stage = 'offered'));
		if (asked) this.open = true;
		else this.#present();
		return true;
	}

	/** The one button: whatever is left to do, up to the new version starting. */
	async update(): Promise<void> {
		const found = this.found;
		if (!found || this.#updating || (this.#wanted && this.stage !== 'ready' && this.stage !== 'permission')) return;
		this.#updating = true;
		this.#wanted = true;
		this.error = '';
		try {
			if (this.stage === 'fetching' || !(await isHere(found))) await this.#fetch();
			else this.stage = 'ready';
			// Put away in the meantime: it waits, and says so, instead of closing the app on someone.
			if (!this.open || this.#paused || document.hidden) return;
			const { it } = await updater();
			const { silent, canInstall } = await it.state();
			if (!this.open || this.#paused || document.hidden) return;
			this.silent = silent && canInstall;
			if (!canInstall) {
				this.stage = 'permission';
				return;
			}
			this.stage = 'installing';
			await it.install({ path: pathOf(found), sha256: found.sha256 });
		} catch (e) {
			const code = (e as { code?: string })?.code ?? '';
			this.#wanted = false;
			if (code === 'cancelled') this.stage = 'ready';
			else {
				this.stage = 'failed';
				this.error = REASONS[code] ?? errorMessage(e);
				if (!this.open) this.#present(1000);
			}
		} finally {
			this.#updating = false;
		}
	}

	async allow(): Promise<void> {
		try {
			await (await updater()).it.openSettings();
		} catch {
			this.#wanted = false;
			this.stage = 'failed';
			this.error = 'Android settings could not be opened. Try again.';
		}
	}

	/** Out of the way. What is being downloaded goes on; what was only offered waits a day. */
	hide(later = false): void {
		if (this.stage === 'installing') return;
		this.open = false;
		if (this.stage === 'fetching' && this.#wanted) return;
		this.#wanted = false;
		if (this.stage === 'permission') this.stage = 'ready';
		if (!this.found) return;
		// Back, swipe and Close only pause this session. Only Later survives a restart.
		this.#later = `${this.found.version} ${Date.now() + (later ? 24 * HOUR : HOUR)}`;
		if (later) kept.set(LATER, this.#later);
		this.#present();
	}

	setAuto(on: boolean): void {
		this.auto = on;
		kept.set(AUTO, on ? 'on' : 'off');
	}

	/** The app is being left. If it stays that way, the new version may go in, unless that would cost someone their words. */
	async #away(): Promise<void> {
		if (!this.found || !this.silent) return;
		const { found } = this;
		const words = dialogs.busy || editing() || [...document.querySelectorAll('textarea')].some((box) => box.value);
		const { it } = await updater();
		await it.installWhenAway(this.#paused && this.auto && this.stage === 'ready' && !words ? { path: pathOf(found), sha256: found.sha256 } : {});
	}

	#coming: Promise<void> | null = null;
	/** Asked for twice, it is still one download. */
	#fetch(): Promise<void> {
		return (this.#coming ??= (async () => {
			this.stage = 'fetching';
			this.progress = 0;
			await download(this.found!, (fraction) => (this.progress = fraction));
			this.progress = 1;
			this.stage = 'ready';
		})().finally(() => (this.#coming = null)));
	}

	/** Back from Android's settings, or from anywhere else. */
	async #back(): Promise<void> {
		if (this.stage === 'permission' && this.open) {
			if ((await (await updater()).it.state()).canInstall) await this.update();
		} else this.#refresh();
	}
}

export const updates = new Updates();
