import type { Browser, Page } from '@playwright/test';
import { expect, newName, noSideways, signIn, signUp, test } from './support';

const sheet = (page: Page) => page.getByRole('dialog', { name: 'Sign out?' });
const SESSION = /^sb-.*-auth-token$/;
const sessions = (page: Page) => page.evaluate((name) => Object.keys(localStorage).filter((key) => new RegExp(name).test(key)).length, SESSION.source);

/** The button of the device in hand. The others name themselves. */
const out = (page: Page) => page.locator('#devices').getByRole('button', { name: 'Sign out', exact: true });

/** The same account on another device. */
async function elsewhere(browser: Browser, name: string, userAgent: string): Promise<Page> {
	const page = await (await browser.newContext({ userAgent })).newPage();
	await signIn(page, name, 'password1');
	return page;
}
const FIREFOX = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64; rv:140.0) Gecko/20100101 Firefox/140.0';
const IPHONE = 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_5 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.5 Mobile/15E148 Safari/604.1';

/** Somebody new, so that no other test is signed out along with them. */
async function someone(page: Page): Promise<string> {
	const name = newName('roamer');
	await signUp(page, name);
	await page.getByRole('button', { name: 'Not now' }).click();
	await expect(page.getByRole('dialog')).toHaveCount(0);
	return name;
}

/** An hour later: the token has run out, and a new one has to be asked for. */
const anHourLater = (page: Page) =>
	page.evaluate((name) => {
		const key = Object.keys(localStorage).find((k) => new RegExp(name).test(k))!;
		localStorage.setItem(key, JSON.stringify({ ...JSON.parse(localStorage.getItem(key)!), expires_at: 1 }));
	}, SESSION.source);

/** Which sessions the server was asked to end. */
async function ended(page: Page): Promise<string[]> {
	const scopes: string[] = [];
	page.on('request', (request) => {
		const url = new URL(request.url());
		if (url.pathname.endsWith('/auth/v1/logout') && request.method() === 'POST') scopes.push(url.searchParams.get('scope') ?? '');
	});
	return scopes;
}

test('signing out is asked about first, and can be called off', async ({ page }) => {
	const scopes = await ended(page);
	await signIn(page, 'ada');
	const unsent = await page.evaluate((pattern) => {
		const session = Object.keys(localStorage).find((key) => new RegExp(pattern).test(key))!;
		const key = `tractatus:unsent:${JSON.parse(localStorage.getItem(session)!).user.id}:pending`;
		localStorage.setItem(key, '[]');
		return key;
	}, SESSION.source);
	await page.getByRole('button', { name: 'Your account' }).click();
	await page.locator(':popover-open').getByRole('button', { name: 'Sign out' }).click();
	await expect(sheet(page).getByText('@ada')).toBeVisible();
	await noSideways(page);
	await sheet(page).getByRole('button', { name: 'Cancel' }).click();
	await expect(sheet(page)).toHaveCount(0);
	expect(await sessions(page)).toBe(1);
	expect(await page.evaluate((key) => localStorage.getItem(key), unsent)).toBe('[]');

	await out(page).click();
	await sheet(page).getByRole('button', { name: 'Sign out', exact: true }).click();
	await expect(page.getByText('Signed out', { exact: true })).toBeVisible();
	await expect(page).toHaveURL('/');
	expect(await sessions(page)).toBe(0);
	expect(await page.evaluate((key) => localStorage.getItem(key), unsent)).toBeNull();
	expect(scopes).toEqual(['local']);
	// It was a mistake.
	await page.getByRole('button', { name: 'Sign in', exact: true }).filter({ hasText: 'Sign in' }).click();
	await expect(page.getByRole('dialog', { name: 'Tractatus' })).toBeVisible();
});

test('every device is listed, and each can be signed out', async ({ page, browser }) => {
	const name = await someone(page);
	const rows = page.locator('#devices li');
	await expect(rows).toHaveCount(1);
	await expect(rows.first()).toContainText(/This (device|phone)/);
	// With nowhere else to sign out of, there is nothing to choose.
	await out(page).click();
	await expect(sheet(page).getByText('Come back any time')).toBeVisible();
	await expect(sheet(page).getByRole('radio')).toHaveCount(0);
	await sheet(page).getByRole('button', { name: 'Cancel' }).click();

	const [firefox, iphone] = [await elsewhere(browser, name, FIREFOX), await elsewhere(browser, name, IPHONE)];
	await page.reload();
	await expect(rows).toHaveCount(3);
	await expect(rows.first()).toContainText(/This (device|phone)/);
	await noSideways(page);
	await page.getByRole('button', { name: 'Sign out Firefox on Windows' }).click();
	const question = page.getByRole('dialog', { name: 'Sign out Firefox on Windows?' });
	await question.getByRole('button', { name: 'Sign out' }).click();
	await expect(question).toHaveCount(0);
	await expect(rows).toHaveCount(2);
	await expect(page.getByRole('button', { name: 'Sign out Safari on iPhone' })).toBeVisible();

	// Over there, it is over.
	await anHourLater(firefox);
	await firefox.goto('/about');
	await expect(firefox.getByText('You were signed out')).toBeVisible();
	await firefox.getByText('You were signed out').locator('..').getByRole('button', { name: 'Sign in' }).click();
	await expect(firefox.getByRole('dialog', { name: 'Tractatus' }).getByText('Sign in again to go on where you were.')).toBeVisible();
	// Once is enough.
	await firefox.reload();
	await expect(firefox.getByRole('button', { name: 'Sign in' })).toBeVisible();
	await expect(firefox.getByText('You were signed out')).toHaveCount(0);
	// And only there.
	await anHourLater(iphone);
	await iphone.goto('/settings');
	await expect(iphone.locator('#devices li')).toHaveCount(2);
	await firefox.context().close();
	await iphone.context().close();
});

test('the other devices, and all of them', async ({ page, browser }) => {
	const name = await someone(page);
	const other = await elsewhere(browser, name, FIREFOX);
	const scopes = await ended(page);
	await out(page).click();
	await sheet(page).locator('label').filter({ hasText: /^\s*Everywhere else/ }).click();
	await expect(sheet(page).getByText('Firefox on Windows')).toBeVisible();
	await sheet(page).getByRole('button', { name: 'Sign out the others' }).click();
	await expect(page.getByText('Signed out everywhere else')).toBeVisible();
	// Still here.
	await expect(page).toHaveURL('/settings');
	await expect(sheet(page)).toHaveCount(0);
	await expect(page.locator('#devices li')).toHaveCount(1);
	expect(await sessions(page)).toBe(1);

	await other.context().close();
	const again = await elsewhere(browser, name, IPHONE);
	await out(page).click();
	await sheet(page).locator('label').filter({ hasText: 'the rest within the hour' }).click();
	await page.route('**/auth/v1/logout*', (route) => route.abort('internetdisconnected'));
	await sheet(page).getByRole('button', { name: 'Sign out everywhere' }).click();
	await expect(sheet(page).getByRole('alert')).toContainText('offline');
	expect(await sessions(page)).toBe(1);
	await page.unroute('**/auth/v1/logout*');
	await sheet(page).getByRole('button', { name: 'Sign out everywhere' }).click();
	await expect(page.getByText('Signed out everywhere', { exact: true })).toBeVisible();
	expect(await sessions(page)).toBe(0);
	expect(scopes).toEqual(['others', 'global', 'global']);
	await again.context().close();
});

test('without a connection this device is still signed out', async ({ page }) => {
	await signIn(page, 'ada');
	await out(page).click();
	await page.route('**/auth/v1/**', (route) => route.abort('internetdisconnected'));
	await sheet(page).getByRole('button', { name: 'Sign out', exact: true }).click();
	await expect(page.getByText('Signed out', { exact: true })).toBeVisible();
	expect(await sessions(page)).toBe(0);
});

test('whoever has no recovery code is told, and can get one there', async ({ page }) => {
	await signUp(page, newName('leaver'));
	await page.getByRole('button', { name: 'Not now' }).click();
	await expect(page.getByRole('dialog')).toHaveCount(0);
	await out(page).click();
	await expect(sheet(page).getByText('no way back in')).toBeVisible();
	await sheet(page).getByRole('button', { name: 'Get a code first' }).click();
	const code = page.getByRole('dialog', { name: 'Recovery code' });
	await code.getByRole('button', { name: 'Show my code' }).click();
	await code.getByRole('button', { name: 'I have saved it' }).click();
	await expect(code).toHaveCount(0);
	await expect(sheet(page).getByText('no way back in')).toHaveCount(0);
	await expect(sheet(page).getByRole('button', { name: 'Sign out', exact: true })).toBeEnabled();
});

test('a page with something unsaved on it asks before it goes', async ({ page }) => {
	await signIn(page, 'ada');
	await page.goto('/lists/new');
	await page.getByLabel('Title').fill('Philosophy with a hammer');
	await page.getByRole('button', { name: 'Your account' }).click();
	await page.locator(':popover-open').getByRole('button', { name: 'Sign out' }).click();
	const go = sheet(page).getByRole('button', { name: 'Sign out', exact: true });
	await go.click();
	const question = page.getByRole('dialog', { name: 'Leave without saving?' });
	await question.getByRole('button', { name: 'Cancel' }).click();
	await expect(question).toHaveCount(0);
	expect(await sessions(page)).toBe(1);
	await expect(page.getByLabel('Title')).toHaveValue('Philosophy with a hammer');
	await go.click();
	await question.getByRole('button', { name: 'Leave' }).click();
	await expect(page).toHaveURL('/');
	await expect(question).toHaveCount(0);
	await expect(go).toBeEnabled();
	expect(await sessions(page)).toBe(1);
	await go.click();
	await expect(page.getByText('Signed out', { exact: true })).toBeVisible();
});

test('writing that has not been sent stays, and searches do not', async ({ page }) => {
	await signIn(page, 'ada');
	await page.goto('/search');
	await page.getByRole('main').getByRole('searchbox').fill('schopenhauer');
	await expect(page).toHaveURL(/schopenhauer/);
	// Remembered on the way out of the page.
	await page.getByRole('link', { name: 'Tractatus' }).first().click();
	await expect.poll(() => page.evaluate(() => localStorage.getItem('tractatus:searches'))).toContain('schopenhauer');
	await page.evaluate(() => {
		const { userId } = JSON.parse(localStorage.getItem('tractatus:me')!);
		localStorage.setItem(`tractatus:draft:v2:${userId}:00000000-0000-4000-8000-000000000001`, JSON.stringify({ id: '00000000-0000-4000-8000-000000000001', title: 'Not sent', content: 'Yet', rev: null, at: Date.now() }));
	});
	await page.getByRole('button', { name: 'Your account' }).click();
	await page.locator(':popover-open').getByRole('button', { name: 'Sign out' }).click();
	await expect(sheet(page).getByText('is not in your account yet')).toBeVisible();
	await sheet(page).getByRole('button', { name: 'Sign out', exact: true }).click();
	await expect(page.getByText('Signed out', { exact: true })).toBeVisible();
	const left = await page.evaluate(() => ({ searches: localStorage.getItem('tractatus:searches'), drafts: Object.keys(localStorage).filter((key) => key.startsWith('tractatus:draft:')).length }));
	expect(left).toEqual({ searches: '[]', drafts: 1 });
});

test('deleting an account on another device signs out the open app before token expiry', async ({ page, browser }) => {
	const name = await someone(page);
	const other = await elsewhere(browser, name, FIREFOX);
	try {
		await page.getByRole('button', { name: 'Delete account' }).click();
		const confirm = page.getByRole('dialog', { name: 'Delete your account?' });
		await confirm.getByRole('textbox').fill(name);
		await confirm.getByRole('button', { name: 'Delete everything' }).click();
		await expect(page).toHaveURL('/');
		await other.evaluate(() => document.dispatchEvent(new Event('visibilitychange')));
		await expect(other.getByText('You were signed out')).toBeVisible();
		expect(await sessions(other)).toBe(0);
		expect(await other.evaluate(() => localStorage.getItem('tractatus:me'))).toBeNull();
		await other.reload();
		await expect(other.getByRole('button', { name: 'Your account' })).toHaveCount(0);
		expect(await sessions(other)).toBe(0);
	} finally {
		await other.context().close();
	}
});

test('active sessions survive an outage and detect admin deletion on the next check', async ({ page }) => {
	await page.clock.install();
	await someone(page);
	let deleted = false;
	await page.route('**/auth/v1/user', route => route.fulfill({
		status: deleted ? 403 : 503,
		json: deleted ? { code: 'user_not_found', msg: 'User not found' } : { msg: 'Unavailable' }
	}));
	const failed = page.waitForResponse(r => r.url().endsWith('/auth/v1/user') && r.status() === 503);
	await page.evaluate(() => window.dispatchEvent(new Event('online')));
	await failed;
	expect(await sessions(page)).toBe(1);
	deleted = true;
	await page.clock.fastForward(61_000);
	await expect(page.getByText('You were signed out')).toBeVisible();
	expect(await sessions(page)).toBe(0);
});
