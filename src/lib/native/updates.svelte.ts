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

/** Nobody is in the middle of something that a popup would get in the way of. */
async function quiet(): Promise<void> {
	while (dialogs.busy || editing() || document.activeElement?.matches('input, textarea, [contenteditable]')) {
		await new Promise((done) => setTimeout(done, 1000));
	}
}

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

	async start(): Promise<void> {
		if (!isNativeApp() || this.#started) return;
		this.#started = true;
		this.auto = kept.get(AUTO) !== 'off';
		const { App } = await import('@capacitor/app');
		await App.addListener('resume', () => void this.#back().catch(() => {}));
		await App.addListener('pause', () => void this.#away().catch(() => {}));

		const before = kept.get(SEEN);
		kept.set(SEEN, APP_VERSION);
		if (before && isNewer(APP_VERSION, before)) {
			void tidy();
			const notes = await notesFor(APP_VERSION).catch(() => '');
			await quiet();
			if (notes) this.news = { version: APP_VERSION, notes };
			this.#checked = Date.now();
			return;
		}
		// Let the first page settle: nobody opened the app for this.
		await new Promise((done) => setTimeout(done, 1500));
		await this.check().catch(() => {});
	}

	/** Returns whether there is a newer one. `asked` is someone pressing a button, who is always answered. */
	async check(asked = false): Promise<boolean> {
		if (this.checking || (this.found && this.stage !== 'offered' && this.stage !== 'failed')) {
			if (asked && this.found) this.open = true;
			else if (this.stage === 'ready') await this.#offer();
			return Boolean(this.found);
		}
		this.checking = true;
		let free = false;
		let found: Update | null;
		try {
			let it;
			[found, { it }] = await Promise.all([findUpdate(), updater()]);
			this.#checked = Date.now();
			this.found = found;
			if (!found) return false;
			const { silent, canInstall, metered } = await it.state();
			this.silent = silent && canInstall;
			this.stage = (await isHere(found)) ? 'ready' : 'offered';
			free = !metered;
		} finally {
			this.checking = false;
		}
		// By itself it is fetched first and offered after, so that there is nothing left to wait for.
		if (!asked && free && this.auto && this.stage === 'offered') await this.#fetch().catch(() => (this.stage = 'offered'));
		if (asked) this.open = true;
		else await this.#offer();
		return true;
	}

	/** The one button: whatever is left to do, up to the new version starting. */
	async update(): Promise<void> {
		const found = this.found;
		if (!found || (this.#wanted && this.stage !== 'ready' && this.stage !== 'permission')) return;
		this.#wanted = true;
		this.error = '';
		try {
			if (this.stage === 'fetching' || !(await isHere(found))) await this.#fetch();
			// Put away in the meantime: it waits, and says so, instead of closing the app on someone.
			if (!this.open) return;
			const { it } = await updater();
			const { silent, canInstall } = await it.state();
			this.silent = silent && canInstall;
			if (!canInstall) {
				this.stage = 'permission';
				return;
			}
			this.stage = 'installing';
			await it.install({ path: pathOf(found), sha256: found.sha256 });
		} catch (e) {
			const code = (e as { code?: string }).code ?? '';
			this.#wanted = false;
			if (code === 'cancelled') this.stage = 'ready';
			else {
				this.stage = 'failed';
				this.error = REASONS[code] ?? errorMessage(e);
				this.open = true;
			}
		}
	}

	async allow(): Promise<void> {
		await (await updater()).it.openSettings();
	}

	/** Out of the way. What is being downloaded goes on; what was only offered waits a day. */
	hide(): void {
		if (this.stage === 'installing') return;
		this.open = false;
		if (this.stage === 'fetching' && this.#wanted) return;
		this.#wanted = false;
		if (this.stage === 'permission') this.stage = 'ready';
		if (this.found) kept.set(LATER, `${this.found.version} ${Date.now() + 24 * HOUR}`);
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
		await it.installWhenAway(this.auto && this.stage === 'ready' && !words ? { path: pathOf(found), sha256: found.sha256 } : {});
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
		} else if (Date.now() - this.#checked > 6 * HOUR) await this.check().catch(() => {});
	}

	/** Opens the popup, at a moment that suits, unless it was put off. */
	async #offer(): Promise<void> {
		await quiet();
		const [version, until] = (kept.get(LATER) ?? '').split(' ');
		if (version !== this.found?.version || Date.now() > Number(until)) this.open = true;
	}
}

export const updates = new Updates();
