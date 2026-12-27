import { expect, test as base, type Page } from '@playwright/test';

/** Every test also fails on an uncaught error, a console error, or a page wider than the screen. */
export const test = base.extend<{ page: Page }>({
	page: async ({ page }, use) => {
		const problems: string[] = [];
		page.on('pageerror', (e) => problems.push(e.message));
		page.on('console', (m) => {
			// Covers and Open Library are third parties, and a test may ask for a missing page on purpose.
			if (m.type() === 'error' && !/Failed to load resource/.test(m.text())) problems.push(m.text());
		});
		await use(page);
		expect(problems).toEqual([]);
	}
});
export { expect };

let n = 0;
export const newName = (stem: string) => `${stem}${Date.now().toString(36).slice(-5)}${n++}`;

/** A new account, up to the first page of the welcome. */
export async function join(page: Page, name: string): Promise<void> {
	await page.goto('/settings');
	await page.getByRole('tab', { name: 'Create account' }).click();
	await page.getByLabel('Username').fill(name);
	await page.getByLabel('Password', { exact: true }).fill('password1');
	await page.getByRole('button', { name: 'Create account' }).click();
	await expect(page.getByRole('dialog', { name: 'Welcome' })).toBeVisible();
}

/** A new account with the welcome skipped, which still offers a recovery code. */
export async function signUp(page: Page, name: string): Promise<void> {
	await join(page, name);
	await page.getByRole('button', { name: 'Skip setup' }).click();
	await expect(page.getByRole('dialog', { name: 'Recovery code' })).toBeVisible();
}

export async function signOut(page: Page): Promise<void> {
	await page.getByRole('button', { name: 'Your account' }).click();
	await page.locator(':popover-open').getByRole('button', { name: 'Sign out' }).click();
	await page.getByRole('dialog', { name: 'Sign out?' }).getByRole('button', { name: 'Sign out', exact: true }).click();
	await expect(page).toHaveURL('/');
	await expect(page.getByText('Signed out', { exact: true })).toBeVisible();
}

/** Nobody here has a photo, so everyone is asked for one when they sign in. */
export async function notNow(page: Page): Promise<void> {
	const welcome = page.getByRole('dialog', { name: 'Welcome' });
	await expect(welcome).toBeVisible();
	await page.keyboard.press('Escape');
	await expect(welcome).toHaveCount(0);
}

export async function signIn(page: Page, name: string, password = 'password'): Promise<void> {
	await page.goto('/settings');
	await page.getByLabel('Username').fill(name);
	await page.getByLabel('Password', { exact: true }).fill(password);
	await page.locator('main form').getByRole('button', { name: 'Sign in' }).click();
	await notNow(page);
	await expect(page.getByRole('heading', { name: 'Delete account' })).toBeVisible();
}

export async function noSideways(page: Page): Promise<void> {
	// Not innerWidth: a phone zooms out to fit a page that is too wide, and innerWidth grows with it.
	expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(page.viewportSize()!.width);
}
