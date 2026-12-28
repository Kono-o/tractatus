import type { Page } from '@playwright/test';
import { expect, noSideways, test } from './support';

/** What the light behind the page is made of, as the page itself says it. */
const behind = (page: Page) => page.locator('.light.page').evaluate((el: HTMLElement) => el.style.getPropertyValue('--b'));
const kept = (page: Page) => page.evaluate(() => JSON.parse(localStorage.getItem('tractatus:prefs') ?? '{}'));

test('one light for all of the app, or each page its own', async ({ page }) => {
	await page.goto('/settings');
	const picker = page.locator('#light');
	const lights = picker.getByRole('radiogroup', { name: 'Light' });
	await expect(lights.getByRole('radio', { name: 'Automatic' })).toBeChecked();
	await expect(lights.getByRole('radio')).toHaveCount(12);
	await expect(picker.getByRole('slider')).toHaveCount(0);
	await lights.getByRole('radio', { name: 'Tide' }).click();
	await expect(picker.getByText('Tide', { exact: true })).toBeVisible();
	await expect.poll(() => behind(page)).toBe('#5fd6dc');
	await noSideways(page);

	// Everywhere, also after coming back, and on a page that would have the colours of a book.
	for (const path of ['/', '/books', '/@ada/book/OL608737W', '/@ada']) {
		await page.goto(path);
		await expect.poll(() => behind(page), path).toBe('#5fd6dc');
	}
	await page.goto('/settings');
	await picker.getByRole('switch', { name: 'Books and readers keep theirs' }).check();
	await page.goto('/@ada');
	await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
	expect(await behind(page)).not.toBe('#5fd6dc');
	await page.goto('/books');
	await expect.poll(() => behind(page)).toBe('#5fd6dc');

	await page.goto('/settings');
	await lights.getByRole('radio', { name: 'Automatic' }).click();
	await expect.poll(() => behind(page)).not.toBe('#5fd6dc');
	await expect(picker.getByRole('slider')).toHaveCount(0);
});

test('a ramp is mixed by hand', async ({ page }) => {
	await page.goto('/settings');
	const picker = page.locator('#light');
	const points = picker.getByRole('slider', { name: /^Colour \d of/ });
	const hex = picker.getByRole('textbox', { name: 'Colour as a hex code' });
	await picker.getByRole('radio', { name: 'Cobalt' }).click();
	await expect(points).toHaveCount(5);
	await expect(hex).toHaveValue('#a8dcff');

	// The first change makes it theirs.
	await picker.getByRole('slider', { name: 'Hue' }).fill('200');
	await expect(picker.getByRole('radio', { name: 'Yours' })).toBeChecked();
	await expect(hex).not.toHaveValue('#a8dcff');
	// A grey keeps in mind which colour it was.
	const before = await hex.inputValue();
	await picker.getByRole('slider', { name: 'Saturation' }).fill('0');
	await expect(hex).toHaveValue(/^#(..)\1\1$/);
	await picker.getByRole('slider', { name: 'Saturation' }).fill('1');
	expect(await picker.getByRole('slider', { name: 'Hue' }).inputValue()).toBe('200');
	expect(before).toMatch(/^#/);

	// By keyboard: along the bar, and away.
	await points.nth(1).focus();
	await page.keyboard.press('ArrowRight');
	await expect(points.nth(1)).toHaveAttribute('aria-valuenow', '27');
	await page.keyboard.press('Delete');
	await expect(points).toHaveCount(4);
	await expect(points.nth(0)).toBeFocused();

	// By hand: another one where there is room, and off to the side with it.
	const bar = picker.locator('.bar');
	const { x, y, width, height } = (await bar.boundingBox())!;
	const reach = (at: number) => x + height / 2 + (width - height) * at;
	await page.mouse.move(reach(0.25), y + height / 2);
	await page.mouse.down();
	await expect(points).toHaveCount(5);
	await page.mouse.move(reach(0.32), y + height / 2, { steps: 4 });
	await page.mouse.up();
	await expect(points.nth(1)).toHaveAttribute('aria-valuenow', /^3[123]$/);
	await hex.fill('#00ff88');
	await expect(points.nth(1)).toHaveAttribute('aria-valuetext', /^#00ff88/);
	const mine = (await kept(page)).ramp;
	expect(mine).toHaveLength(5);
	await page.reload();
	await expect(points.nth(1)).toHaveAttribute('aria-valuetext', /^#00ff88/);

	// Another one can be looked at without losing it, and even changed.
	await picker.getByRole('radio', { name: 'Moss' }).click();
	expect((await kept(page)).ramp).toEqual(mine);
	await picker.getByRole('button', { name: 'Surprise me' }).click();
	await expect(page.getByText('This is now your light')).toBeVisible();
	expect((await kept(page)).ramp).not.toEqual(mine);
	await page.getByRole('button', { name: 'Undo' }).click();
	expect((await kept(page)).ramp).toEqual(mine);
});

test('about: seven sentences, and the eye shuts at the last', async ({ page }) => {
	await page.goto('/about');
	await expect(page.getByRole('heading', { level: 1 })).toHaveText('A quiet place for books, and for what you make of them');
	await expect(page.getByRole('main').getByRole('heading', { level: 2 })).toHaveCount(7);
	for (const name of ['diary', 'shelf', 'Open Library', 'an app for Android', 'feed of everything', 'The API page', 'Settings']) await expect(page.getByRole('main').getByRole('link', { name, exact: true })).toBeVisible();
	await noSideways(page);
	// Every one of them can be pointed at.
	await page.goto('/about#5.2');
	await expect(page.getByText('Every author has an RSS feed.')).toBeInViewport();
	await page.getByRole('heading', { name: 'What you keep to yourself, nobody sees.' }).scrollIntoViewIfNeeded();
	await page.getByRole('main').getByRole('button', { name: 'Create an account' }).click();
	await expect(page.getByRole('dialog', { name: 'Tractatus' }).getByRole('tab', { name: 'Create account' })).toHaveAttribute('aria-selected', 'true');
});
