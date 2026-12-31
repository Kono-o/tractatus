import { expect, newName, notNow, signIn, test, signUp } from './support';
import type { Page } from '@playwright/test';

/** The database cannot be reached, while the app itself is there: as on a phone, or from what the browser has kept. */
const unplug = (page: Page) => page.route(/:54321\//, (route) => route.abort('internetdisconnected'));
const plug = (page: Page) => page.unroute(/:54321\//);
const pill = (page: Page) => page.getByRole('button', { name: /^Offline/ });

test('what is done offline is kept, survives a reload, and is sent when the connection is back', async ({ page }) => {
	await signUp(page, newName('traveller'));
	await page.getByRole('button', { name: 'Not now' }).click();
	await page.goto('/diary');
	await notNow(page).catch(() => {});
	await page.goto('/book/OL608737W');
	await expect(page.getByRole('button', { name: 'Want to read' }).first()).toBeEnabled();
	const title = await page.getByRole('heading', { level: 1 }).innerText();

	await unplug(page);
	await page.getByRole('button', { name: 'Want to read' }).first().click();
	await expect(pill(page)).toBeVisible();
	await expect(page.getByRole('button', { name: /1 change waiting/ })).toBeVisible();

	// They are still signed in, and the book is still on the shelf.
	await page.goto('/shelf');
	await expect(page.getByRole('link', { name: title }).first()).toBeVisible();
	await pill(page).click();
	const sheet = page.getByRole('dialog', { name: 'You are offline' });
	await expect(sheet.getByText(`${title} on your shelf`)).toBeVisible();
	await sheet.getByRole('button', { name: 'Try again' }).click();
	await expect(sheet.getByText('Still no connection')).toBeVisible();

	await plug(page);
	await sheet.getByRole('button', { name: 'Try again' }).click();
	await expect(page.getByText('Back online. 1 change saved')).toBeVisible();
	await expect(pill(page)).toHaveCount(0);
	await page.goto('/shelf');
	await expect(page.getByRole('link', { name: title }).first()).toBeVisible();
});

test('a page that is not on this device says so, and loads when there is a connection', async ({ page }) => {
	await page.goto('/');
	await page.waitForLoadState('networkidle');
	await unplug(page);
	await page.evaluate(() => document.querySelector<HTMLAnchorElement>('main a[href^="/@"]')?.click());
	await expect(page.getByRole('heading', { name: 'You are offline' })).toBeVisible();
	await plug(page);
	await page.getByRole('button', { name: 'Try again' }).click();
	await expect(page.getByRole('heading', { name: 'You are offline' })).toHaveCount(0);
	await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
});

test('a message written offline goes by itself later', async ({ page }) => {
	await signIn(page, 'ada');
	await page.goto('/messages');
	await page.locator('main a[href^="/messages/"]', { hasText: 'bertrand' }).first().click();
	const box = page.getByRole('textbox', { name: /message/i });
	await expect(box).toBeEnabled();
	await unplug(page);
	const said = `From the train ${Date.now()}`;
	await box.fill(said);
	await page.keyboard.press('Control+Enter');
	if (await box.inputValue()) await page.getByRole('button', { name: 'Send' }).click();
	await expect(page.getByText('Sent when you are back online')).toBeVisible();
	await plug(page);
	await page.reload();
	await expect(page.getByText('Sent when you are back online')).toHaveCount(0);
	await expect(page.locator('main .message').getByText(said)).toBeVisible();
});

test('a device-only essay can be reopened when the server list is unavailable', async ({ page }) => {
	await signUp(page, newName('draft'));
	await page.getByRole('button', { name: 'Not now' }).click();
	await page.evaluate(() => {
		const { userId } = JSON.parse(localStorage.getItem('tractatus:me')!);
		const id = crypto.randomUUID();
		localStorage.setItem(`tractatus:draft:v2:${userId}:${id}`, JSON.stringify({ id, title: 'Offline draft', content: 'Local words', rev: null }));
	});
	await page.route('**/rpc/list_essays', (route) => route.fulfill({ status: 500, json: { message: 'Unavailable' } }));
	await page.goto('/write');
	await page.getByRole('link', { name: 'Offline draft' }).click();
	await expect(page.locator('.title')).toHaveValue('Offline draft');
	await expect(page.locator('.ProseMirror')).toHaveText('Local words');
	await expect(page.locator('.status')).toHaveText('Saved');
	await expect(page).not.toHaveURL(/\?new/);
	// No online read of this draft has happened yet. Its first save must be sufficient.
	await unplug(page);
	const failedRead = page.waitForEvent('requestfailed', request => request.url().includes('/rpc/get_own_essay'));
	await page.reload();
	await failedRead;
	await expect(page.locator('.ProseMirror')).toHaveText('Local words');
	await plug(page);
	await page.reload();
	await expect(page.locator('.ProseMirror')).toHaveText('Local words');
});
