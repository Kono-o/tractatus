import { expect, test } from './support';

test('black theme uses white accents and preserves avatar geometry across themes', async ({ page }) => {
	await page.goto('/');
	await page.waitForLoadState('networkidle');
	const theme = page.locator('meta[name="theme-color"]');
	const underline = page.locator('main .tabs').first();
	const ornament = page.locator('main .avatar svg').first();
	await expect(page.locator('body')).toHaveCSS('background-color', 'rgb(0, 0, 0)');
	await expect(underline).toHaveCSS('background-color', 'rgb(255, 255, 255)', { pseudo: 'after' });
	await expect(theme).toHaveAttribute('content', '#000000');
	await expect(ornament).toBeVisible();
	const shape = await ornament.innerHTML();
	await page.getByRole('button', { name: 'Switch to the light theme' }).click();
	await expect(theme).toHaveAttribute('content', '#fbfaf7');
	await expect(page.locator('body')).toHaveCSS('background-color', 'rgb(251, 250, 247)');
	expect(await ornament.innerHTML()).toBe(shape);
	await page.getByRole('button', { name: 'Switch to the dark theme' }).click();
	await expect(theme).toHaveAttribute('content', '#000000');
	await expect(page.locator('body')).toHaveCSS('background-color', 'rgb(0, 0, 0)');
});
