import { calls, phone } from './android';
import { expect, noSideways, signIn, test } from './support';

test('a key opens the API', async ({ page, request }) => {
	await signIn(page, 'ada');
	// Where they were before they had a page, from there and from elsewhere.
	for (const from of ['/settings', '/']) {
		await page.goto(from);
		await page.goto('/settings#keys');
		await expect(page).toHaveURL('/keys');
	}
	await page.getByRole('button', { name: 'New key' }).click();
	const sheet = page.getByRole('dialog');
	await sheet.getByRole('button', { name: 'Create key' }).click();
	await expect(sheet.getByRole('alert')).toContainText('Name it first');
	await sheet.getByLabel('Name').fill('My script');
	await sheet.getByRole('radio', { name: 'Read and change' }).click();
	await sheet.getByRole('radio', { name: '30 days' }).click();
	await expect(sheet).toContainText(/Until \d+ \w+ \d{4}\./);
	await sheet.getByRole('button', { name: 'Create key' }).click();
	const key = (await sheet.locator('pre').first().textContent())!;
	expect(key).toMatch(/^trt_[0-9a-f]{48}$/);

	// It cannot be shown again, so leaving without it takes two tries.
	await sheet.getByRole('button', { name: 'Done' }).click();
	await expect(sheet).toContainText('You have not copied it yet');
	await sheet.getByRole('button', { name: 'Close without it' }).click();
	await expect(sheet).toHaveCount(0);
	const mine = page.locator('main li').filter({ hasText: `trt_…${key.slice(-4)}` });
	await expect(mine).toContainText('Reads and changes');
	await expect(mine).toContainText('Works until');

	const headers = { authorization: `Bearer ${key}` };
	expect(await (await request.get('/api/v1/me', { headers })).json()).toMatchObject({ username: 'ada' });
	// As curl -d sends it, with no word about what it is.
	const saved = await request.fetch('/api/v1/me/goals/2025', { method: 'PUT', headers: { ...headers, 'content-type': 'application/x-www-form-urlencoded' }, data: '{"goal": 30}' });
	expect(await saved.json()).toMatchObject({ 2025: 30 });

	// The key goes along to the examples, but is not on show there.
	await page.getByRole('link', { name: 'Read the documentation' }).click();
	await expect(page.getByRole('heading', { level: 1, name: 'Take it with you' })).toBeVisible();
	await expect(page.getByLabel('Your key')).toHaveValue(key);
	await page.locator('main').getByRole('link', { name: /^Account/ }).last().click();
	const call = page.locator('#me');
	await expect(call.locator('pre').first()).toContainText(`trt_…${key.slice(-4)}`);
	await expect(page.locator('main')).not.toContainText(key);
	await call.getByRole('button', { name: 'Try it' }).click();
	await expect(call.getByRole('status')).toContainText('200');
	await expect(call.locator('pre').last()).toContainText('"username": "ada"');
	await call.getByRole('button', { name: 'Example' }).click();
	await expect(call.getByRole('status')).toContainText('What comes back');

	await page.goto('/keys');
	await mine.getByRole('button', { name: 'Delete My script' }).click();
	await page.getByRole('dialog').getByRole('button', { name: 'Delete key' }).click();
	await expect(page.getByRole('dialog')).toHaveCount(0);
	await expect(mine).toHaveCount(0);
	expect((await request.get('/api/v1/me', { headers })).status()).toBe(401);
});

test('the documentation can be read, searched and tried without an account', async ({ page, isMobile }) => {
	await page.goto('/developers');
	/** Beside the page where there is room, and behind a button where there is not. */
	const contents = async () => {
		if (!isMobile) return page.locator('aside');
		await page.locator('.contents').click();
		return page.getByRole('dialog', { name: 'API documentation' });
	};
	await page.getByRole('group', { name: 'What to do' }).getByRole('button', { name: 'Your year' }).click();
	await expect(page.locator('.demo')).toContainText('/me/stats?year=2026');

	// A language is chosen once, for every page.
	await page.locator('.demo').getByRole('button', { name: 'Python' }).click();
	await (await contents()).getByRole('link', { name: 'Public' }).click();
	await expect(page.getByRole('heading', { level: 1, name: 'Public' })).toBeVisible();
	const reader = page.locator('#user');
	await expect(reader.locator('pre').first()).toContainText('import requests');

	// The address to try is of somebody who is really here.
	await expect(reader.getByLabel('Address to try')).not.toHaveValue(/undefined|null/);
	await reader.getByLabel('Address to try').fill('/api/v1/users/ada');
	await reader.getByRole('button', { name: 'Try it' }).click();
	await expect(reader.locator('pre').last()).toContainText('"username": "ada"');
	await reader.getByLabel('Address to try').fill('/api/v1/users/nobody-here');
	await reader.getByRole('button', { name: 'Try it' }).click();
	await expect(reader.getByRole('status')).toContainText('404');

	const nav = await contents();
	await nav.getByLabel('Find a call').fill('log book');
	await nav.getByRole('link', { name: /^Log a book/ }).click();
	await expect(page).toHaveURL('/developers/diary#logBook');
	await expect(page.locator('#logBook')).toBeInViewport();
	await expect(page.getByRole('dialog')).toHaveCount(0);

	// What needs a key asks for one, there and then.
	const entries = page.locator('#diary');
	await entries.getByText('Try it').click();
	await expect(entries.getByLabel('Your key')).toBeVisible();
});

test('every page of the documentation renders and fits', async ({ page, request }) => {
	await page.goto('/developers');
	const pages = await page.locator('aside a[href^="/developers"]').evaluateAll((links) => links.map((a) => a.getAttribute('href')!));
	expect(pages.length).toBeGreaterThan(10);
	for (const href of pages) {
		expect((await page.goto(href))!.status(), href).toBe(200);
		await expect(page.locator('main h1')).toBeVisible();
		await noSideways(page);
	}
	expect((await request.get('/developers/nothing')).status()).toBe(404);
	const all = await request.get('/developers.md');
	expect(all.headers()['content-type']).toContain('text/markdown');
	expect(await all.text()).toContain('/me/diary');
});

test.describe('in the app', () => {
	// Which has a policy of its own, that lets it ask GitHub for updates.
	test.use({ bypassCSP: true });
	test('the documentation is on the website', async ({ page }) => {
		await phone(page, { latest: '0.0.1' });
		await signIn(page, 'ada');
		await page.goto('/keys');
		const link = page.getByRole('link', { name: 'Read the documentation' });
		await expect(link).toHaveAttribute('href', /^https:\/\/.+\/developers$/);
		await expect(link).toHaveAttribute('target', '_blank');
		await page.goto('/about');
		for (const a of await page.locator('a[href*="/developers"]').all()) await expect(a).toHaveAttribute('href', /^https:/);
		// An old link into it leads to the keys.
		await page.goto('/developers/diary');
		await expect(page).toHaveURL('/keys');
		expect(await calls(page)).not.toContain('minimizeApp');
	});
});
