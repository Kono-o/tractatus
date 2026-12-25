import { expect, test } from './support';

test('black theme uses white accents and preserves avatar geometry across themes', async ({ page }) => {
	await page.goto('/');
	await page.waitForLoadState('networkidle');
	const theme = page.locator('meta[name="theme-color"]');
	const underline = page.locator('main .tabs').first();
	const ornament = page.locator('main .avatar svg').first();
	await expect(page.locator('html')).toHaveCSS('background-color', 'rgb(0, 0, 0)');
	await expect(underline).toHaveCSS('background-color', 'rgb(255, 255, 255)', { pseudo: 'after' });
	await expect(theme).toHaveAttribute('content', '#000000');
	await expect(ornament).toBeVisible();
	const shape = await ornament.innerHTML();
	await page.getByRole('button', { name: 'Switch to the light theme' }).click();
	await expect(theme).toHaveAttribute('content', '#fbfaf7');
	await expect(page.locator('html')).toHaveCSS('background-color', 'rgb(251, 250, 247)');
	expect(await ornament.innerHTML()).toBe(shape);
	await page.getByRole('button', { name: 'Switch to the dark theme' }).click();
	await expect(theme).toHaveAttribute('content', '#000000');
	await expect(page.locator('html')).toHaveCSS('background-color', 'rgb(0, 0, 0)');
});

test('the light goes on behind the bar at the top until the page moves', async ({ page }) => {
	await page.goto('/');
	const pane = () => page.locator('header').first().evaluate((bar) => Number(getComputedStyle(bar, '::before').opacity));
	expect(await pane()).toBe(0);
	await expect(page.locator('header').first()).toHaveCSS('background-color', 'rgba(0, 0, 0, 0)');
	await page.locator('main article, main li').nth(5).waitFor();
	await page.evaluate(() => scrollTo(0, 200));
	await expect.poll(pane).toBe(1);
});

test('the eye on a password is shut until it can be read', async ({ page }) => {
	await page.goto('/settings');
	const eye = page.getByRole('button', { name: 'Show password' });
	await expect(eye.locator('circle')).toHaveCount(0);
	await eye.click();
	await expect(eye.locator('circle')).toHaveCount(1);
	await expect(page.getByLabel('Password', { exact: true })).toHaveAttribute('type', 'text');
});
