import type { Page } from '@playwright/test';
import { expect, test } from './support';

// The website's policy does not go along into the Android build.
test.use({ bypassCSP: true });

const SIZE = 9_300_000;
const NOTES = '**A calmer library.** Shelves open faster.\n\n- Better covers\n- Fewer taps';

interface Phone { canInstall?: boolean; metered?: boolean; here?: boolean; fail?: string; seen?: string; latest?: string }

/** The Android shell as the page sees it: a bridge, and the few native things updating needs. */
async function phone(page: Page, { canInstall = true, metered = true, here = false, fail, seen, latest = '9.1.0' }: Phone = {}): Promise<void> {
	await page.route('https://api.github.com/**', (route) =>
		route.fulfill({
			json: {
				tag_name: `v${latest}`, body: NOTES, draft: false, prerelease: false,
				assets: [{ name: 'tractatus.apk', browser_download_url: 'https://github.com/a.apk', size: SIZE, digest: `sha256:${'a'.repeat(64)}` }]
			}
		})
	);
	await page.addInitScript(
		({ canInstall, metered, here, fail, seen, size }) => {
			if (seen && !localStorage.getItem('tractatus:version')) localStorage.setItem('tractatus:version', seen);
			const listeners: Record<string, ((data: unknown) => void)[]> = {};
			const fake = { calls: [] as string[], canInstall, here, emit: (name: string, data: unknown = {}) => listeners[name]?.forEach((f) => f(data)), finish: () => {} };
			const plugin = (name: string, promises: string[]) => ({
				name,
				methods: [...promises.map((name) => ({ name, rtype: 'promise' })), { name: 'addListener', rtype: 'callback' }, { name: 'removeListener', rtype: 'callback' }]
			});
			const answer = async (method: string): Promise<unknown> => {
				fake.calls.push(method);
				if (method === 'state') return { canInstall: fake.canInstall, silent: true, metered };
				if (method === 'stat') {
					if (!fake.here) throw new Error('No such file');
					return { size };
				}
				if (method === 'downloadFile') {
					await new Promise<void>((done) => (fake.finish = done));
					fake.here = true;
				}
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
						plugin('App', ['exitApp', 'getInfo']),
						plugin('SystemBars', ['setStyle']),
						plugin('StatusBar', ['setBackgroundColor']),
						plugin('IconSwitcher', ['setIcon', 'setBackground']),
						plugin('Filesystem', ['stat', 'mkdir', 'downloadFile', 'rmdir']),
						plugin('Updater', ['state', 'openSettings', 'install', 'installWhenAway'])
					],
					nativePromise: (_: string, method: string) => answer(method),
					nativeCallback: (_: string, method: string, options: { eventName: string }, callback: (data: unknown) => void) => {
						if (method === 'addListener') (listeners[options.eventName] ??= []).push(callback);
						return Promise.resolve('1');
					}
				}
			});
		},
		{ canInstall, metered, here, fail, seen, size: SIZE }
	);
}

type Fake = { calls: string[]; canInstall: boolean; emit(name: string, data?: unknown): void; finish(): void };
const native = <T>(page: Page, run: (fake: Fake) => T) => page.evaluate(`(${run})(window.phone)`) as Promise<T>;
const popup = (page: Page, name: string | RegExp) => page.getByRole('dialog', { name });
const calls = (page: Page) => native(page, (p) => p.calls);

test('a new version is offered at the start, fetched and installed', async ({ page }) => {
	await phone(page);
	await page.goto('/');
	const offered = popup(page, 'Version 9.1.0 is out');
	await expect(offered).toContainText('A calmer library.');
	await expect(offered).toContainText('8.9 MB');
	await offered.getByRole('button', { name: 'Update now' }).click();

	await expect(popup(page, 'Fetching 9.1.0')).toBeVisible();
	await expect.poll(() => calls(page)).toContain('downloadFile');
	await native(page, (p) => p.emit('progress', { url: 'https://github.com/a.apk', bytes: 4_650_000, contentLength: 0 }));
	await expect(popup(page, 'Fetching 9.1.0')).toContainText('50%');
	// Out of the way, it goes on in a corner, and does not close the app by itself.
	await page.getByRole('button', { name: 'Hide' }).click();
	const pill = page.getByRole('button', { name: 'Fetching 9.1.0, 50%' });
	await expect(pill).toBeVisible();
	await native(page, (p) => p.finish());
	await page.getByRole('button', { name: 'Version 9.1.0 is ready' }).click();
	expect(await calls(page)).not.toContain('install');

	await popup(page, 'Version 9.1.0 is ready').getByRole('button', { name: 'Update now' }).click();
	await expect(popup(page, 'Almost there')).toBeVisible();
	expect(await calls(page)).toContain('install');
});

test('on Wi-Fi it is fetched before anyone is told', async ({ page }) => {
	await phone(page, { metered: false });
	await page.goto('/');
	await expect.poll(() => calls(page)).toContain('downloadFile');
	await expect(page.getByRole('dialog')).toHaveCount(0);
	await native(page, (p) => p.finish());
	await expect(popup(page, 'Version 9.1.0 is ready')).toBeVisible();
	await page.getByRole('button', { name: 'Later' }).click();
	// Left alone, it may go in by itself.
	await native(page, (p) => p.emit('pause'));
	await expect.poll(() => calls(page)).toContain('installWhenAway');
	// Put off for a day.
	const asked = page.waitForResponse('https://api.github.com/**');
	await page.reload();
	await asked;
	await page.waitForTimeout(1500);
	await expect(page.getByRole('dialog')).toHaveCount(0);
});

test('Android asks for permission once, and the update carries on after it', async ({ page }) => {
	await phone(page, { canInstall: false, here: true });
	await page.goto('/');
	// Nothing is promised that has not been allowed yet.
	await expect(popup(page, 'Version 9.1.0 is ready')).not.toContainText('by itself');
	await popup(page, 'Version 9.1.0 is ready').getByRole('button', { name: 'Update now' }).click();
	await popup(page, 'One thing first').getByRole('button', { name: 'Open settings' }).click();
	await expect.poll(() => calls(page)).toContain('openSettings');
	await native(page, (p) => {
		p.canInstall = true;
		p.emit('resume');
	});
	await expect(popup(page, 'Almost there')).toBeVisible();
});

test('a failed install says why', async ({ page }) => {
	await phone(page, { here: true, fail: 'storage' });
	await page.goto('/');
	await popup(page, 'Version 9.1.0 is ready').getByRole('button', { name: 'Update now' }).click();
	await expect(popup(page, 'That did not work').getByRole('alert')).toContainText('not enough room');
	await expect(page.getByRole('button', { name: 'Try again' })).toBeVisible();
});

test('after an update it says what is new, once', async ({ page }) => {
	await phone(page, { seen: '1.0.0', latest: '0.1.0' });
	await page.goto('/');
	await expect(popup(page, /What’s new in/)).toContainText('Better covers');
	await page.getByRole('button', { name: 'Start reading' }).click();
	await expect(page.getByRole('dialog')).toHaveCount(0);
	await page.reload();
	await page.waitForTimeout(2500);
	await expect(page.getByRole('dialog')).toHaveCount(0);
});

test('looking for a new version by hand always answers', async ({ page }) => {
	await phone(page, { latest: '0.1.0' });
	await page.goto('/about');
	await page.getByRole('button', { name: 'Look for a new version' }).click();
	await expect(page.getByText('This is the newest version')).toBeVisible();
	await page.getByLabel('Update by itself').uncheck();
	await page.reload();
	await expect(page.getByLabel('Update by itself')).not.toBeChecked();
});

test('the website offers none of this', async ({ page }) => {
	await page.goto('/about');
	await expect(page.getByRole('link', { name: /Source code/ })).toBeVisible();
	await expect(page.getByText('Look for a new version')).toHaveCount(0);
});
