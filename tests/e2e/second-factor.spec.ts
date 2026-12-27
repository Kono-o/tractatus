import type { Page } from '@playwright/test';
import { totp } from '../support/totp';
import { expect, newName, noSideways, notNow, signOut, signUp, test } from './support';

const sheet = (page: Page) => page.getByRole('dialog', { name: 'Two-factor authentication' });

/** A new account with an authenticator app, and what it knows. */
async function secured(page: Page): Promise<{ name: string; recovery: string; secret: string }> {
	const name = newName('safe');
	await signUp(page, name);
	await page.getByRole('button', { name: 'Not now' }).click();
	await expect(page.getByRole('dialog')).toHaveCount(0);
	await page.locator('#two-factor').getByRole('button', { name: 'Turn on' }).click();
	// There is no way back in without one, so it comes first.
	const first = page.getByRole('dialog', { name: 'First, a recovery code' });
	await expect(first.getByRole('button', { name: 'I have saved it' })).toBeDisabled();
	await first.getByRole('button', { name: 'Show my code' }).click();
	const recovery = (await first.locator('output').innerText()).trim();
	await first.getByRole('button', { name: 'I have saved it' }).click();
	await expect(sheet(page).getByRole('img', { name: /^QR code/ })).toBeVisible();
	const secret = await sheet(page).locator('code').innerText();
	await noSideways(page);
	await sheet(page).getByLabel('The code it shows now').fill('000000');
	await expect(sheet(page).getByRole('alert')).toContainText('not right');
	await sheet(page).getByLabel('The code it shows now').fill(totp(secret));
	await expect(sheet(page)).toHaveCount(0);
	await expect(page.locator('#two-factor').getByRole('button', { name: 'Turn off' })).toBeVisible();
	return { name, recovery, secret };
}
async function halfIn(page: Page, name: string) {
	await page.goto('/settings');
	await page.getByLabel('Username').fill(name);
	await page.getByLabel('Password', { exact: true }).fill('password1');
	await page.locator('main form').getByRole('button', { name: 'Sign in' }).click();
	await expect(page.getByRole('heading', { name: 'Your code' })).toBeVisible();
}

test('a password alone does not get in, and turning it off asks for a code too', async ({ page }) => {
	const { name, secret } = await secured(page);
	await signOut(page);
	await halfIn(page, name);
	await noSideways(page);
	// Nor does coming back later, or what the browser has kept.
	await page.reload();
	await expect(page.getByRole('heading', { name: 'Your code' })).toBeVisible();
	const refused = await page.evaluate(async () => {
		const kept = JSON.parse(localStorage.getItem(Object.keys(localStorage).find((key) => /^sb-.*-auth-token$/.test(key))!)!);
		return (await fetch('http://127.0.0.1:54321/rest/v1/rpc/my_profile', { method: 'POST', headers: { authorization: `Bearer ${kept.access_token}` }, body: '{}' })).status;
	});
	expect(refused).toBe(403);
	await page.getByLabel('Code', { exact: true }).fill('123');
	await expect(page.locator('main form').getByRole('button', { name: 'Sign in' })).toBeDisabled();
	await page.getByLabel('Code', { exact: true }).fill(totp(secret));
	await notNow(page);
	await page.locator('#two-factor').getByRole('button', { name: 'Turn off' }).click();
	const off = page.getByRole('dialog', { name: 'Turn off two-factor' });
	await off.getByLabel('Code from your authenticator app').fill(totp(secret));
	await off.getByRole('button', { name: 'Turn off' }).click();
	await expect(off).toHaveCount(0);
	await expect(page.locator('#two-factor').getByRole('button', { name: 'Turn on' })).toBeVisible();
	await signOut(page);
});

test('a lost phone is not a lost account', async ({ page }) => {
	const { name, recovery } = await secured(page);
	await signOut(page);
	await halfIn(page, name);
	await page.getByRole('button', { name: 'Lost your authenticator?' }).click();
	await expect(page.getByLabel('Username')).toHaveValue(name);
	await page.getByLabel('Recovery code').fill(recovery);
	await page.getByLabel('New password').fill('a new password');
	await page.getByRole('button', { name: 'Set new password' }).click();
	await expect(page.getByRole('dialog', { name: 'Recovery code' })).toBeVisible();
	await page.getByRole('button', { name: 'Not now' }).click();
	await expect(page.locator('#two-factor').getByRole('button', { name: 'Turn on' })).toBeVisible();
});

test('somebody else can sign in instead', async ({ page }) => {
	const { name } = await secured(page);
	await signOut(page);
	await halfIn(page, name);
	await page.getByRole('button', { name: 'Use another account' }).click();
	await expect(page.getByLabel('Password', { exact: true })).toBeVisible();
	await expect(page.getByLabel('Username')).toHaveValue('');
});
