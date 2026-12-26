import type { Page } from '@playwright/test';
import { expect, newName, noSideways, signIn, signUp, test } from './support';

const sheet = (page: Page) => page.getByRole('dialog', { name: 'Sign out?' });
const SESSION = /^sb-.*-auth-token$/;
const sessions = (page: Page) => page.evaluate((name) => Object.keys(localStorage).filter((key) => new RegExp(name).test(key)).length, SESSION.source);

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
	await page.getByRole('button', { name: 'Your account' }).click();
	await page.locator(':popover-open').getByRole('button', { name: 'Sign out' }).click();
	await expect(sheet(page).getByText('@ada')).toBeVisible();
	await noSideways(page);
	await sheet(page).getByRole('button', { name: 'Cancel' }).click();
	await expect(sheet(page)).toHaveCount(0);
	expect(await sessions(page)).toBe(1);

	await page.locator('#sign-out').getByRole('button', { name: 'Sign out' }).click();
	await sheet(page).getByRole('button', { name: 'Sign out', exact: true }).click();
	await expect(page.getByText('Signed out', { exact: true })).toBeVisible();
	await expect(page).toHaveURL('/');
	expect(await sessions(page)).toBe(0);
	expect(scopes).toEqual(['local']);
	// It was a mistake.
	await page.getByRole('button', { name: 'Sign in', exact: true }).filter({ hasText: 'Sign in' }).click();
	await expect(page.getByRole('dialog', { name: 'Tractatus' })).toBeVisible();
});

test('the other devices, and all of them', async ({ page }) => {
	const scopes = await ended(page);
	await signIn(page, 'ada');
	const open = () => page.locator('#sign-out').getByRole('button', { name: 'Sign out' }).click();
	await open();
	await sheet(page).getByText('Everywhere else', { exact: false }).last().click();
	await sheet(page).getByRole('button', { name: 'Sign out the others' }).click();
	await expect(page.getByText('Signed out everywhere else')).toBeVisible();
	// Still here.
	await expect(page).toHaveURL('/settings');
	await expect(sheet(page)).toHaveCount(0);
	expect(await sessions(page)).toBe(1);

	await open();
	await sheet(page).getByText('the rest within the hour').click();
	await page.route('**/auth/v1/logout*', (route) => route.abort('internetdisconnected'));
	await sheet(page).getByRole('button', { name: 'Sign out everywhere' }).click();
	await expect(sheet(page).getByRole('alert')).toContainText('offline');
	expect(await sessions(page)).toBe(1);
	await page.unroute('**/auth/v1/logout*');
	await sheet(page).getByRole('button', { name: 'Sign out everywhere' }).click();
	await expect(page.getByText('Signed out everywhere', { exact: true })).toBeVisible();
	expect(await sessions(page)).toBe(0);
	expect(scopes).toEqual(['others', 'global', 'global']);
});

test('without a connection this device is still signed out', async ({ page }) => {
	await signIn(page, 'ada');
	await page.locator('#sign-out').getByRole('button', { name: 'Sign out' }).click();
	await page.route('**/auth/v1/**', (route) => route.abort('internetdisconnected'));
	await sheet(page).getByRole('button', { name: 'Sign out', exact: true }).click();
	await expect(page.getByText('Signed out', { exact: true })).toBeVisible();
	expect(await sessions(page)).toBe(0);
});

test('whoever has no recovery code is told, and can get one there', async ({ page }) => {
	await signUp(page, newName('leaver'));
	await page.getByRole('button', { name: 'Not now' }).click();
	await expect(page.getByRole('dialog')).toHaveCount(0);
	await page.locator('#sign-out').getByRole('button', { name: 'Sign out' }).click();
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

test('a session that was ended somewhere else says so', async ({ page }) => {
	await signIn(page, 'ada');
	// As it is after an hour, when the other device has signed this one out.
	await page.route('**/auth/v1/token?grant_type=refresh_token', (route) => route.fulfill({ status: 400, json: { code: 'refresh_token_not_found', msg: 'Invalid Refresh Token: Refresh Token Not Found' } }));
	await page.evaluate((name) => {
		const key = Object.keys(localStorage).find((k) => new RegExp(name).test(k))!;
		localStorage.setItem(key, JSON.stringify({ ...JSON.parse(localStorage.getItem(key)!), expires_at: 1 }));
	}, SESSION.source);
	await page.goto('/about');
	await expect(page.getByText('You were signed out')).toBeVisible();
	await page.getByText('You were signed out').locator('..').getByRole('button', { name: 'Sign in' }).click();
	await expect(page.getByRole('dialog', { name: 'Tractatus' }).getByText('Sign in again to go on where you were.')).toBeVisible();
	// Once is enough.
	await page.reload();
	await expect(page.getByRole('button', { name: 'Sign in' })).toBeVisible();
	await expect(page.getByText('You were signed out')).toHaveCount(0);
});
