import type { CDPSession } from '@playwright/test';
import { expect, signIn, test } from './support';

// What a push service does with a browser is left to them. From where it hands something over, it is ours.
// The small browser that CI has for the other tests has no notifications.
test.use({ launchOptions: { args: ['--disable-features=NativeNotifications'] }, serviceWorkers: 'allow', permissions: ['notifications'], channel: process.env.CI ? 'chromium' : 'chrome' });

const said = (body: string) => JSON.stringify({
	title: '@bertrand', body, path: '/messages', tag: 'chat:1', channel: 'messages', face: '', who: '@bertrand', said: body, room: ''
});

test('what comes in while nobody looks is shown by the system, and leads to its page', async ({ page, context }) => {
	const cdp: CDPSession = await context.newCDPSession(page);
	const found = new Promise<string>((done) => cdp.on('ServiceWorker.workerRegistrationUpdated', ({ registrations }) => registrations[0] && done(registrations[0].registrationId)));
	await cdp.send('ServiceWorker.enable');
	await page.goto('/about');
	await page.evaluate(() => navigator.serviceWorker.ready.then(() => undefined));
	const registrationId = await found;
	const origin = new URL(page.url()).origin;
	const push = (data: string) => cdp.send('ServiceWorker.deliverPushMessage', { origin, registrationId, data });
	const shown = () => page.evaluate(async () => (await (await navigator.serviceWorker.ready).getNotifications()).map(({ title, body, tag }) => ({ title, body, tag })));

	// Somebody is looking, so the page is told and the system is not.
	await page.evaluate(() => navigator.serviceWorker.addEventListener('message', ({ data }) => ((window as any).heard = data.type)));
	await push(said('While you look'));
	await expect.poll(() => page.evaluate(() => (window as any).heard)).toBe('news');
	expect(await shown()).toEqual([]);

	const worker = context.serviceWorkers()[0];
	await worker.evaluate(() => ((self as any).clients.matchAll = async () => []));
	await push(said('Are you there?'));
	await expect.poll(shown).toEqual([{ title: '@bertrand', body: 'Are you there?', tag: 'chat:1' }]);
	const artwork = () => page.evaluate(async () => {
		const [notification] = await (await navigator.serviceWorker.ready).getNotifications();
		return { badge: new URL((notification as Notification & { badge: string }).badge).pathname, icon: notification.icon };
	});
	const night = await artwork();
	expect(night.badge).toBe('/badge_shut.png');
	expect(night.icon).toMatch(/^data:image\/png/);
	await page.getByRole('button', { name: 'Switch to the light theme' }).click();
	await expect(page.locator('html')).not.toHaveClass(/dark/);
	await push(said('It is about section seven.'));
	await expect.poll(shown).toEqual([{ title: '@bertrand', body: 'Are you there?\nIt is about section seven.', tag: 'chat:1' }]);
	const day = await artwork();
	expect(day.badge).toBe('/badge.png');
	expect(day.icon).toMatch(/^data:image\/png/);
	expect(day.icon).not.toBe(night.icon);
});

/** Stands in for the push service, and for whoever answers the browser's question. */
const pretend = (first: NotificationPermission) => {
	const bytes = (n: number) => new Uint8Array(n).fill(7).buffer;
	let there: object | null = null;
	const made = (applicationServerKey: ArrayBuffer) => ({
		endpoint: 'https://fcm.googleapis.com/fcm/send/pretend', options: { applicationServerKey },
		getKey: (name: string) => bytes(name === 'auth' ? 16 : 65), unsubscribe: async () => ((there = null), true)
	});
	PushManager.prototype.getSubscription = async () => there as PushSubscription | null;
	PushManager.prototype.subscribe = async () => (there = made(bytes(65))) as unknown as PushSubscription;
	const said = () => (localStorage.getItem('asked') ? 'granted' : first);
	Object.defineProperty(Notification, 'permission', { get: said });
	Notification.requestPermission = async () => (localStorage.setItem('asked', String(Number(localStorage.getItem('asked')) + 1)), said());
};

test('they are on from the start, once the browser has been answered', async ({ page }) => {
	await page.addInitScript(pretend, 'default' as NotificationPermission);
	await page.route('**/api/push', (route) => route.fulfill({ json: { key: 'B'.repeat(87) } }));
	await signIn(page, 'gottlob');
	const box = page.getByRole('switch', { name: /^Notifications/ });
	await expect(box).not.toBeChecked();
	const saved = page.waitForResponse('**/rpc/save_push');
	await page.getByRole('heading', { name: 'This device' }).click();
	expect(await (await saved).json()).toEqual({ ok: true });
	await expect(box).toBeChecked();

	// Whoever turns them off is left alone.
	const dropped = page.waitForResponse('**/rpc/drop_push');
	await box.click();
	expect(await (await dropped).json()).toEqual({ ok: true, gone: 1 });
	await page.reload();
	await expect(box).not.toBeChecked();
	await page.getByRole('heading', { name: 'This device' }).click();
	await expect(box).not.toBeChecked();
	expect(await page.evaluate(() => localStorage.getItem('asked'))).toBe('1');
});

test('while they look at something else in the app, it says so at the top', async ({ page }) => {
	await page.addInitScript(pretend, 'granted' as NotificationPermission);
	await page.route('**/api/push', (route) => route.fulfill({ json: { key: 'B'.repeat(87) } }));
	const listening = page.waitForResponse('**/rpc/save_push');
	await signIn(page, 'gottlob');
	await listening;
	const tell = (data: string) => page.evaluate((data) => void navigator.serviceWorker.dispatchEvent(new MessageEvent('message', { data: { type: 'news', news: JSON.parse(data) } })), data);
	const banner = page.locator('[aria-live] a[href="/messages"]');
	await tell(said('Are you there?'));
	await expect(banner).toContainText('Are you there?');
	// The next one from there takes its place, and it goes by itself.
	await tell(said('It is about section seven.'));
	await expect(banner).toHaveCount(1);
	await expect(banner).toContainText('It is about section seven.');
	await expect(banner).toHaveCount(0, { timeout: 9000 });
	await tell(said('Never mind.'));
	await banner.click();
	await expect(page).toHaveURL('/messages');
	await expect(banner).toHaveCount(0);
	// Nobody needs telling of what they have in front of them.
	await tell(said('Or do.'));
	await page.waitForTimeout(400);
	await expect(banner).toHaveCount(0);
});

test('an open notifications page picks up a foreground notice without a manual reload', async ({ page }) => {
	await page.addInitScript(pretend, 'granted' as NotificationPermission);
	await page.route('**/api/push', (route) => route.fulfill({ json: { key: 'B'.repeat(87) } }));
	await signIn(page, 'gottlob');
	let arrived = false;
	const notice = {
		id: 'one', kind: 'follow', actor: { userId: 'other', username: 'newreader', avatarSeed: 'newreader', avatarUrl: null },
		createdAt: new Date().toISOString(), read: false
	};
	await page.route('**/rpc/list_notifications', (route) => route.fulfill({
		json: { items: arrived ? [notice] : [], nextCursor: null, hasMore: false }
	}));
	await page.goto('/notifications');
	await expect(page.getByText('Nothing yet', { exact: true })).toBeVisible();
	arrived = true;
	const marked = page.waitForResponse('**/rpc/mark_notifications_read');
	await page.evaluate(() => navigator.serviceWorker.dispatchEvent(new MessageEvent('message', {
		data: { type: 'news', news: { title: 'New follower', body: '', channel: 'people', tag: 'follow:/@newreader', path: '/@newreader', face: '' } }
	})));
	await expect(page.getByRole('main').getByText(/started following you/)).toBeVisible();
	expect((await marked).ok()).toBe(true);
});
