import { expect, noSideways, signIn, test } from './support';

test('the reading calendar filters the diary and clears with the year', async ({ page }, info) => {
	if (info.project.name === 'phone') await page.setViewportSize({ width: 320, height: 700 });
	await signIn(page, 'ada');
	await page.goto('/diary');
	await page.getByRole('button', { name: 'Stats', exact: true }).click();
	const calendar = page.getByRole('group', { name: 'Filter finished books by month' });
	const august = calendar.getByRole('button', { name: 'August, 1 book' });
	await august.click();
	await expect(august).toHaveAttribute('aria-pressed', 'true');
	await expect(page.locator('.month')).toHaveCount(1);
	await expect(page.locator('.month')).toContainText('Philosophical Investigations');
	await page.getByRole('button', { name: 'All months' }).click();
	await expect(page.locator('.month')).toHaveCount(4);
	await august.click();
	await page.getByRole('button', { name: '2025', exact: true }).click();
	await expect(august).toHaveCount(0);
	await expect(page.locator('.month')).toContainText('Beyond Good and Evil');
	await noSideways(page);
	if (info.project.name === 'phone') {
		const nav = page.getByRole('navigation', { name: 'Main' });
		for (const control of await nav.locator('a,button').all()) {
			const bounds = (await control.boundingBox())!;
			expect(bounds.width).toBeGreaterThanOrEqual(44);
			expect(bounds.height).toBeGreaterThanOrEqual(44);
			expect(bounds.y).toBeGreaterThan(600);
		}
	}
});

test('explore half-star ratings and log a book within reach', async ({ page }, info) => {
	await page.goto('/book/OL608737W');
	await page.waitForLoadState('networkidle');
	const ratings = page.locator('.ratings');
	await expect(ratings).toContainText('3 ratings');
	await ratings.getByRole('button', { name: /2 ratings, 67%/ }).click();
	await expect(ratings).toContainText('2 ratings, 67%');
	await ratings.getByRole('button', { name: /1 rating, 33%/ }).click();
	await expect(ratings).toContainText('1 rating, 33%');
	const log = page.getByRole('button', { name: 'Log this book' });
	if (info.project.name === 'phone') {
		const bounds = (await log.boundingBox())!;
		expect(bounds.y).toBeGreaterThan(page.viewportSize()!.height - 145);
		await expect(log).toBeInViewport({ ratio: 1 });
	}
	await noSideways(page);
});

test('rating and finish date shortcuts fit the narrow log sheet', async ({ page }) => {
	await page.setViewportSize({ width: 320, height: 740 });
	await signIn(page, 'ada');
	await page.goto('/diary');
	await page.getByRole('button', { name: 'Philosophical Investigations', exact: true }).click();
	const sheet = page.getByRole('dialog', { name: 'Edit your log' });
	await expect(sheet).toBeVisible();
	await sheet.getByRole('button', { name: 'Today' }).click();
	await expect(sheet.getByRole('button', { name: 'Today' })).toHaveAttribute('aria-pressed', 'true');
	expect(await sheet.locator('.body').evaluate((body) => body.scrollWidth - body.clientWidth)).toBe(0);
	await sheet.getByRole('button', { name: 'Close' }).click();
});
