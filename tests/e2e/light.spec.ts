import type { Page } from '@playwright/test';
import { expect, noSideways, test } from './support';

/** What the light behind the page is made of, as the page itself says it. */
const behind = (page: Page) => page.locator('.light.page').evaluate((el: HTMLElement) => el.style.getPropertyValue('--b'));
const kept = (page: Page) => page.evaluate(() => JSON.parse(localStorage.getItem('tractatus:prefs') ?? '{}'));

async function themes(page: Page) {
	await page.goto('/settings');
	await page.getByRole('button', { name: /^Theme/ }).click();
	const sheet = page.getByRole('dialog', { name: 'Theme', exact: true });
	await expect(sheet).toBeVisible();
	return sheet;
}

test('one theme for all of the app, or each page its own', async ({ page }) => {
	let sheet = await themes(page);
	await expect(sheet.getByRole('radio', { name: 'Automatic' })).toBeChecked();
	await expect(sheet.getByRole('radio', { name: 'Automatic' }).locator('svg')).toHaveCount(0);
	await expect(sheet.getByRole('radio')).toHaveCount(17);
	await sheet.getByRole('radio', { name: 'Tide' }).click();
	await expect.poll(() => behind(page)).toBe('#5fd6c0');
	await noSideways(page);

	// Everywhere, also after coming back, and on a page that would have the colours of a book.
	for (const path of ['/', '/books', '/@ada/book/OL608737W', '/@ada']) {
		await page.goto(path);
		await expect.poll(() => behind(page), path).toBe('#5fd6c0');
	}
	sheet = await themes(page);
	await sheet.getByRole('switch', { name: /^Use cover and profile colours/ }).check();
	await page.goto('/@ada');
	await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
	expect(await behind(page)).not.toBe('#5fd6c0');
	await page.goto('/books');
	await expect.poll(() => behind(page)).toBe('#5fd6c0');

	sheet = await themes(page);
	await sheet.getByRole('radio', { name: 'Automatic' }).click();
	await expect.poll(() => behind(page)).not.toBe('#5fd6c0');
});

test('themes are made by hand, as many as they like', async ({ page }) => {
	const sheet = await themes(page);
	const editor = page.getByRole('dialog', { name: 'Edit theme' });
	const points = editor.getByRole('slider', { name: /^Colour \d of/ });
	const hex = editor.getByRole('textbox', { name: 'Colour as a hex code' });
	const name = editor.getByRole('textbox', { name: 'Name of the theme' });

	// The first begins as the one that is on.
	await sheet.getByRole('radio', { name: 'Cobalt' }).click();
	await sheet.getByRole('button', { name: 'New theme' }).click();
	await expect(points).toHaveCount(5);
	await expect(hex).toHaveValue('#a8dcff');
	await name.fill('Harbour');
	await hex.fill('#00ff88');
	await expect(points.nth(4)).toHaveAttribute('aria-valuetext', /^#00ff88/);
	// A grey keeps in mind which colour it was.
	await editor.getByRole('slider', { name: 'Hue' }).fill('200');
	const square = editor.getByRole('slider', { name: 'Strength and brightness' });
	await square.focus();
	for (let i = 0; i < 60 && !/^#(..)\1\1$/.test(await hex.inputValue()); i++) await page.keyboard.press('ArrowLeft');
	await expect(hex).toHaveValue(/^#(..)\1\1$/);
	expect(await editor.getByRole('slider', { name: 'Hue' }).inputValue()).toBe('200');
	await hex.fill('#00ff88');

	// By keyboard: along the bar, and away.
	await points.nth(1).focus();
	await page.keyboard.press('ArrowRight');
	await expect(points.nth(1)).toHaveAttribute('aria-valuenow', '27');
	await page.keyboard.press('Delete');
	await expect(points).toHaveCount(4);
	await expect(points.nth(0)).toBeFocused();

	// By hand: another one where there is room, and off to the side with it.
	const bar = editor.locator('.bar');
	const { x, y, width, height } = (await bar.boundingBox())!;
	const reach = (at: number) => x + height / 2 + (width - height) * at;
	await page.mouse.move(reach(0.25), y + height / 2);
	await page.mouse.down();
	await expect(points).toHaveCount(5);
	await page.mouse.move(reach(0.32), y + height / 2, { steps: 4 });
	await page.mouse.up();
	await expect(points.nth(1)).toHaveAttribute('aria-valuenow', /^3[123]$/);
	await editor.getByRole('button', { name: 'Remove colour' }).click();
	await expect(points).toHaveCount(4);
	await noSideways(page);

	// A second one leaves the first as it is.
	const [first] = (await kept(page)).themes;
	expect(first).toMatchObject({ name: 'Harbour' });
	await editor.getByRole('button', { name: 'All themes' }).click();
	await sheet.getByRole('button', { name: 'New theme' }).click();
	await editor.getByRole('button', { name: 'Surprise me' }).click();
	expect((await kept(page)).themes).toHaveLength(2);
	expect((await kept(page)).themes[0]).toEqual(first);
	await page.reload();
	await page.getByRole('button', { name: /^Theme/ }).click();
	await expect(sheet.getByRole('radio')).toHaveCount(19);

	// What is deleted can be had back.
	await sheet.getByRole('radio', { name: 'Harbour' }).click();
	await sheet.getByRole('button', { name: 'Edit Harbour' }).click();
	await editor.getByRole('button', { name: 'Delete theme' }).click();
	await expect(sheet.getByRole('radio', { name: 'Harbour' })).toHaveCount(0);
	await expect(sheet.getByRole('radio', { name: 'Automatic' })).toBeChecked();
	await page.getByRole('button', { name: 'Undo' }).click();
	await expect(sheet.getByRole('radio', { name: 'Harbour' })).toBeChecked();
	expect((await kept(page)).themes[0]).toEqual(first);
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
