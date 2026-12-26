import { expect, test } from './support';

test('it starts out black with a white accent, and the sheets stay the same in the light', async ({ page }) => {
	await page.goto('/');
	await page.waitForLoadState('networkidle');
	const theme = page.locator('meta[name="theme-color"]');
	const button = page.locator('main .btn--primary, .tabbar button svg, header .btn--primary').filter({ visible: true }).first();
	const sheet = page.locator('main .avatar canvas').first();
	const drawing = () => sheet.evaluate((canvas: HTMLCanvasElement) => canvas.toDataURL());
	await expect(page.locator('html')).toHaveCSS('background-color', 'rgb(0, 0, 0)');
	await expect(button).toHaveCSS('background-color', 'rgb(255, 255, 255)');
	await expect(theme).toHaveAttribute('content', '#000000');
	await expect(sheet).toBeVisible();
	const before = await drawing();
	await page.getByRole('button', { name: 'Switch to the light theme' }).click();
	await expect(theme).toHaveAttribute('content', '#fbfaf7');
	await expect(page.locator('html')).toHaveCSS('background-color', 'rgb(251, 250, 247)');
	expect(await drawing()).toBe(before);
	await page.getByRole('button', { name: 'Switch to the dark theme' }).click();
	await expect(theme).toHaveAttribute('content', '#000000');
	await expect(page.locator('html')).toHaveCSS('background-color', 'rgb(0, 0, 0)');
});

test('the light goes on behind the bar at the top until the page moves', async ({ page }) => {
	await page.goto('/');
	const pane = () => page.locator('header').first().evaluate((bar) => Number(getComputedStyle(bar.querySelector('.pane')!).opacity));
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
