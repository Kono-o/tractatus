import { expect, test } from './support';

test('black theme uses white accents and preserves avatar geometry across themes', async ({ page }) => {
	await page.goto('/');
	await page.waitForLoadState('networkidle');
	const theme = page.locator('meta[name="theme-color"]');
	const tab = page.locator('main .tabs [aria-current]').first();
	const ornament = page.locator('main .avatar svg').first();
	await expect(page.locator('body')).toHaveCSS('background-color', 'rgb(0, 0, 0)');
	await expect(tab).toHaveCSS('border-bottom-color', 'rgb(255, 255, 255)');
	await expect(theme).toHaveAttribute('content', '#000000');
	await expect(ornament).toBeVisible();
	const shape = await ornament.innerHTML();
	await page.getByRole('button', { name: 'Switch to the light theme' }).click();
	await expect(theme).toHaveAttribute('content', '#f8f4eb');
	await expect(page.locator('body')).toHaveCSS('background-color', 'rgb(248, 244, 235)');
	expect(await ornament.innerHTML()).toBe(shape);
	await page.getByRole('button', { name: 'Switch to the dark theme' }).click();
	await expect(theme).toHaveAttribute('content', '#000000');
	await expect(page.locator('body')).toHaveCSS('background-color', 'rgb(0, 0, 0)');
});
