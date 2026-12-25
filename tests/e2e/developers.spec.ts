import { expect, signIn, test } from './support';

test('a key made in Settings opens the API', async ({ page, request }) => {
	await signIn(page, 'ada');
	await page.goto('/settings#keys');
	const keys = page.locator('#keys');
	await keys.getByLabel('New key').fill('My script');
	await keys.getByRole('button', { name: 'Create key' }).click();
	const key = (await keys.locator('pre').textContent())!;
	expect(key).toMatch(/^trt_[0-9a-f]{48}$/);
	await expect(keys.getByRole('listitem')).toContainText(['Reads and writes.']);

	const headers = { authorization: `Bearer ${key}` };
	expect(await (await request.get('/api/v1/me', { headers })).json()).toMatchObject({ username: 'ada' });
	// As curl -d sends it, with no word about what it is.
	const saved = await request.fetch('/api/v1/me/goals/2025', { method: 'PUT', headers: { ...headers, 'content-type': 'application/x-www-form-urlencoded' }, data: '{"goal": 30}' });
	expect(await saved.json()).toMatchObject({ 2025: 30 });

	// The key goes along to the examples, but is not on show there.
	await keys.getByRole('link', { name: 'See what it can do' }).click();
	await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
	await expect(page.locator('main')).not.toContainText(key);
	await page.getByRole('button', { name: /Who you are/ }).click();
	const row = page.locator('#me');
	await row.getByRole('button', { name: 'Try it' }).click();
	await expect(row.getByRole('status')).toContainText('"username": "ada"');

	await page.goto('/settings#keys');
	await keys.getByRole('button', { name: 'Delete My script' }).first().click();
	await page.getByRole('dialog').getByRole('button', { name: 'Delete key' }).click();
	await expect(page.getByRole('dialog')).toHaveCount(0);
	expect((await request.get('/api/v1/me', { headers })).status()).toBe(401);
});

test('the API page explains itself without an account', async ({ page }) => {
	await page.goto('/developers');
	await page.getByRole('button', { name: 'Python' }).click();
	await expect(page.locator('.start pre')).toContainText('import requests');
	await page.getByRole('button', { name: /A reader \/users/ }).click();
	const row = page.locator('#user');
	await row.getByRole('button', { name: 'Try it' }).click();
	await expect(row.getByRole('status')).toContainText('"username": "ada"');
	await page.getByRole('button', { name: /Read your diary/ }).click();
	await expect(page.locator('#diary').getByRole('button', { name: 'Try it' })).toBeDisabled();
});
