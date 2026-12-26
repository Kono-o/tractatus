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

test('the website does not ask to be installed itself', async ({ request }) => {
	expect((await (await request.get('/manifest.webmanifest')).json()).display).toBe('browser');
});

test.describe('on an Android phone', () => {
	test.use({ userAgent: ANDROID });
	const offer = 'Tractatus for Android';

	test('the app is offered after a look around, once', async ({ page, isMobile }) => {
		test.skip(!isMobile, 'phones only');
		await page.goto('/');
		const bar = (name: string) => page.locator('nav').getByRole('link', { name, exact: true }).last().click();
		await expect(page.getByRole('heading', { level: 2 }).first()).toBeVisible();
		await expect(page.getByRole('complementary', { name: offer })).toHaveCount(0);
		await bar('Books');
		await expect(page).toHaveURL(/\/books$/);
		await bar('Search');
		await expect(page.getByRole('complementary', { name: offer })).toBeVisible();
		await page.getByRole('button', { name: 'No, thanks' }).click();
		await expect(page.getByRole('complementary', { name: offer })).toHaveCount(0);

		await page.reload();
		await bar('Feed');
		await bar('Books');
		await expect(page).toHaveURL(/\/books$/);
		await page.waitForTimeout(1800);
		await expect(page.getByRole('complementary', { name: offer })).toHaveCount(0);
	});
});
