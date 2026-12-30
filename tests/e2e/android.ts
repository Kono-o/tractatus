import type { Page } from '@playwright/test';

const SIZE = 9_300_000;
const NOTES = '**A calmer library.** Shelves open faster.\n\n- Better covers\n- Fewer taps';

export interface Phone { canInstall?: boolean; metered?: boolean; here?: boolean; fail?: string; seen?: string; latest?: string; first?: boolean; launch?: string; linksHere?: boolean; apps?: { words: string[]; pictures: string[] } }

export interface Sent { app?: string; title?: string; text?: string; picture?: string }

/** The Android shell as the page sees it: a bridge, and the few native things updating needs. */
export async function phone(page: Page, { canInstall = true, metered = true, here = false, fail, seen, latest = '9.1.0', first = false, launch, linksHere = true, apps = { words: [], pictures: [] } }: Phone = {}): Promise<void> {
	await page.route('https://api.github.com/**', (route) =>
		route.fulfill({
			json: {
				tag_name: `v${latest}`, body: NOTES, draft: false, prerelease: false,
				assets: [{ name: 'tractatus.apk', browser_download_url: 'https://github.com/a.apk', size: SIZE, digest: `sha256:${'a'.repeat(64)}` }]
			}
		})
	);
	// Pictures come from the website, which for a test is the one it has just built.
	await page.route('https://tractatus-opal.vercel.app/api/**', async (route) => {
		const { pathname, search } = new URL(route.request().url());
		const response = await route.fetch({ url: `http://localhost:4173${pathname}${search}` }).catch(() => null);
		// The page may have gone by the time a cover has come.
		await (response ? route.fulfill({ response }) : route.abort()).catch(() => {});
	});
	await page.addInitScript(
		({ canInstall, metered, here, fail, seen, first, size, launch, linksHere, apps }) => {
			if (!first) localStorage.setItem('tractatus:met', '1');
			if (seen && !localStorage.getItem('tractatus:version')) localStorage.setItem('tractatus:version', seen);
			const listeners: Record<string, ((data: unknown) => void)[]> = {};
			const fake = { calls: [] as string[], canInstall, here, emit: (name: string, data: unknown = {}) => listeners[name]?.forEach((f) => f(data)), finish: () => {}, saved: null as null | { name: string; type: string; data: string }, sent: null as null | Sent, icon: null as null | string };
			const plugin = (name: string, promises: string[]) => ({
				name,
				methods: [...promises.map((name) => ({ name, rtype: 'promise' })), { name: 'addListener', rtype: 'callback' }, { name: 'removeListener', rtype: 'callback' }]
			});
			const answer = async (method: string, options: unknown): Promise<unknown> => {
				fake.calls.push(method);
				if (method === 'getLaunchUrl') {
					// It answers in order, so after the link itself.
					await new Promise((done) => setTimeout(done));
					return launch ? { url: launch } : undefined;
				}
				if (method === 'state') return { here: linksHere, canInstall: fake.canInstall, silent: true, metered };
				if (method === 'stat') {
					if (!fake.here) throw new Error('No such file');
					return { size };
				}
				if (method === 'downloadFile') {
					await new Promise<void>((done) => (fake.finish = done));
					fake.here = true;
				}
				if (method === 'save') {
					fake.saved = options as typeof fake.saved;
					return { saved: true };
				}
				if (method === 'setIcon') fake.icon = (options as { plan: { icon: string }[] }).plan[0].icon;
				if (method === 'apps') return apps;
				if (method === 'allowed' || method === 'ask') return { leave: 'denied' };
				if (method === 'send') fake.sent = options as Sent;
				if (method === 'install') {
					if (fail) throw Object.assign(new Error('no'), { code: fail });
					await new Promise(() => {});
				}
				return {};
			};
			Object.assign(window, {
				phone: fake,
				androidBridge: { postMessage() {} },
				Capacitor: {
					isNativePlatform: () => true,
					PluginHeaders: [
						plugin('App', ['minimizeApp', 'getInfo', 'getLaunchUrl']),
						plugin('Links', ['state', 'followed', 'openSettings']),
						plugin('SystemBars', ['setStyle']),
						plugin('StatusBar', ['setBackgroundColor']),
						plugin('IconSwitcher', ['setIcon', 'pinIcon', 'setBackground', 'awake']),
						plugin('Files', ['save']),
						plugin('Sharing', ['apps', 'send', 'copy']),
						plugin('Push', ['allowed', 'ask', 'address', 'leave', 'clear', 'settings']),
						plugin('Filesystem', ['stat', 'mkdir', 'downloadFile', 'rmdir']),
						plugin('Updater', ['state', 'openSettings', 'install', 'installWhenAway'])
					],
					nativePromise: (_: string, method: string, options: unknown) => answer(method, options),
					nativeCallback: (_: string, method: string, options: { eventName: string }, callback: (data: unknown) => void) => {
						if (method === 'addListener') (listeners[options.eventName] ??= []).push(callback);
						// The phone keeps the link it opened the app with until somebody asks.
						if (launch && options.eventName === 'appUrlOpen') setTimeout(() => callback({ url: launch }));
						return Promise.resolve('1');
					}
				}
			});
		},
		{ canInstall, metered, here, fail, seen, first, size: SIZE, launch, linksHere, apps }
	);
}

export type Fake = { calls: string[]; canInstall: boolean; emit(name: string, data?: unknown): void; finish(): void; saved: { name: string; type: string; data: string } | null; sent: Sent | null; icon: string | null };
export const native = <T>(page: Page, run: (fake: Fake) => T) => page.evaluate(`(${run})(window.phone)`) as Promise<T>;
export const calls = (page: Page) => native(page, (p) => p.calls);
