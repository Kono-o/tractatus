import { expect, test } from '@playwright/test';

const ANDROID = 'Mozilla/5.0 (Linux; Android 15; Pixel 8) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/146.0.0.0 Mobile Safari/537.36';
const RELEASES = /^https:\/\/github\.com\/Kono-o\/tractatus\/releases\//;

test('the page of the app leads to the newest release', async ({ page }) => {
	await page.goto('/');
	await page.locator('footer').getByRole('link', { name: 'App', exact: true }).click();
	await expect(page.getByRole('heading', { name: 'Tractatus for Android' })).toBeVisible();
	await expect(page.getByRole('link', { name: /^(Download|Get it on GitHub)$/ })).toHaveAttribute('href', RELEASES);
});

test('without an answer from GitHub it leads to the releases themselves', async ({ page }) => {
	await page.route('**/api/release', (route) => route.fulfill({ status: 502, json: {} }));
	await page.goto('/about');
	await page.getByRole('link', { name: 'an app for Android' }).click();
	await expect(page.getByRole('link', { name: 'Get it on GitHub' })).toHaveAttribute('href', /releases\/latest$/);
});

test('once it is on its way, the page says what to do next', async ({ page }) => {
	const file = 'https://github.com/Kono-o/tractatus/releases/download/v2.1.0/tractatus.apk';
	await page.route('**/api/release', (route) => route.fulfill({ json: { version: '2.1.0', url: file, size: 6_800_000, sha256: 'a'.repeat(64) } }));
	await page.route('https://github.com/**', (route) => route.fulfill({ status: 200, headers: { 'content-disposition': 'attachment; filename=tractatus.apk' }, body: 'apk' }));
	await page.goto('/about');
	await page.getByRole('link', { name: 'an app for Android' }).click();
	const download = page.waitForEvent('download');
	await page.getByRole('link', { name: 'Download', exact: true }).click();
	expect((await download).url()).toBe(file);
	await expect(page.getByRole('heading', { name: 'On its way' })).toBeVisible();
	const step = (name: string) => page.getByRole('button', { name: new RegExp(`^${name}`) });
	await expect(step('Download it')).toHaveAttribute('aria-current', 'step');
	// The one that is chosen is told in full, the others only by name.
	await step('Install, and sign in').click();
	await expect(step('Install, and sign in')).toContainText('name and password');
	await expect(step('Download it')).toHaveAttribute('aria-expanded', 'false');
	await expect(page.getByRole('link', { name: 'Download it again' })).toHaveAttribute('href', file);
});

test('the website does not ask to be installed itself', async ({ request }) => {
	expect((await (await request.get('/manifest.webmanifest')).json()).display).toBe('browser');
});

test('the website says which app may open its links', async ({ request }) => {
	const answer = await request.get('/.well-known/assetlinks.json');
	expect(answer.status()).toBe(200);
	expect(answer.headers()['content-type']).toContain('application/json');
	expect((await answer.json())[0].target.package_name).toBe('com.tractatus.app');
});

test.describe('on an Android phone', () => {
	test.use({ userAgent: ANDROID });
	const offer = 'Tractatus for Android';

	test('the app is offered on the first page, without an account, and not again for a while', async ({ page, isMobile }) => {
		test.skip(!isMobile, 'phones only');
		const card = page.getByRole('complementary', { name: offer });
		await page.goto('/');
		await expect(card).toBeVisible();
		await page.getByRole('button', { name: 'No, thanks' }).click();
		await expect(card).toHaveCount(0);

		await page.reload();
		await expect(page.getByRole('heading', { level: 2 }).first()).toBeVisible();
		await page.waitForTimeout(3000);
		await expect(card).toHaveCount(0);

		// The answer is kept for two weeks, not for good.
		await page.evaluate(() => localStorage.setItem('tractatus:app-offer', String(Date.now() - 1)));
		await page.reload();
		await card.getByRole('link').click();
		await expect(page.getByRole('heading', { name: 'Tractatus for Android' })).toBeVisible();
		await expect(card).toHaveCount(0);
	});
});

test.describe('on an Android phone that has the app', () => {
	test.use({ userAgent: ANDROID });

	test('the page can be opened in it', async ({ page, isMobile }) => {
		test.skip(!isMobile, 'phones only');
		await page.addInitScript(() => Object.assign(navigator, { getInstalledRelatedApps: async () => [{ platform: 'play', id: 'com.tractatus.app' }] }));
		await page.goto('/about?x=1');
		const link = page.getByRole('complementary', { name: 'Tractatus for Android' }).getByRole('link');
		await expect(link).toHaveAttribute('href', 'intent://about?x=1#Intent;scheme=com.tractatus.app;package=com.tractatus.app;end');
		await expect(link).toContainText('You have the app');
	});
});

test('on a computer nobody is told of it', async ({ page, isMobile }) => {
	test.skip(isMobile, 'computers only');
	await page.goto('/');
	await page.waitForTimeout(3000);
	await expect(page.getByRole('complementary', { name: 'Tractatus for Android' })).toHaveCount(0);
});

test('the page has the icon the app has', async ({ page, request }) => {
	await page.goto('/about');
	const icon = await page.locator('#favicon').getAttribute('href');
	for (const path of [icon!, '/favicon.ico', '/icon-192.png']) expect((await request.get(path)).status(), path).toBe(200);
});
