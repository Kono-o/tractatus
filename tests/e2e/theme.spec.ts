import { expect, test } from './support';

test('it starts out black with a white accent, and the sheets stay the same in the light', async ({ page }) => {
	// They move, so two pictures of one are only alike while it has been asked to keep still.
	await page.emulateMedia({ reducedMotion: 'reduce' });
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

test('faces move, and keep still for whoever wants that', async ({ page }) => {
	const face = page.locator('main .avatar canvas').filter({ visible: true }).first();
	const drawing = () => face.evaluate((canvas: HTMLCanvasElement) => canvas.toDataURL());
	await page.goto('/');
	await expect(face).toBeVisible();
	const first = await drawing();
	await expect.poll(async () => (await drawing()) === first).toBe(false);

	await page.emulateMedia({ reducedMotion: 'reduce' });
	await page.reload();
	await expect(page.locator('main .avatar .drawn').first()).toBeVisible();
	const still = await drawing();
	await page.waitForTimeout(600);
	expect(await drawing()).toBe(still);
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
