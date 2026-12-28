import { expect, noSideways, signIn, test } from './support';

test('account, create and shelf actions stay on screen', async ({ page }, info) => {
	if (info.project.name === 'phone') await page.setViewportSize({ width: 320, height: 640 });
	await signIn(page, 'ada');
	await page.goto('/shelf');
	await noSideways(page);
	const menu = page.locator(':popover-open');
	for (const name of ['Your account', 'Create', 'More actions for The World as Will and Representation']) {
		await page.getByRole('button', { name, exact: true }).click();
		await expect(menu).toBeInViewport({ ratio: 1 });
		await page.keyboard.press('Escape');
		await expect(menu).toHaveCount(0);
	}
	await page.getByRole('button', { name: 'More actions for The World as Will and Representation' }).click();
	await menu.getByRole('button', { name: 'Add to list' }).click();
	await expect(page.getByRole('dialog', { name: 'Add to a list' })).toBeVisible();
	await page.keyboard.press('Escape');
	await page.getByRole('main').getByRole('link', { name: 'Your lists' }).click();
	await expect(page).toHaveURL('/lists');
	await expect(page.getByRole('navigation', { name: 'Main' }).getByRole('link', { name: 'Library' })).toHaveAttribute('aria-current', 'page');
});

test('saved essays and reviews are a step away', async ({ page }) => {
	await signIn(page, 'ada');
	await page.goto('/');
	await page.getByRole('button', { name: 'Your account' }).click();
	await page.locator(':popover-open').getByRole('link', { name: 'Saved essays' }).click();
	await expect(page).toHaveURL('/saved');
	await expect(page.getByRole('heading', { name: 'Saved', level: 1 })).toBeVisible();
	await page.goto('/search?in=reviews');
	await page.getByRole('link', { name: 'Latest reviews' }).click();
	await expect(page.locator('#reviews')).toBeInViewport();
});

test('jump from recent activity to a filtered diary', async ({ page }, info) => {
	if (info.project.name === 'phone') await page.setViewportSize({ width: 320, height: 700 });
	await signIn(page, 'ada');
	await page.goto('/@ada');
	const recent = page.getByRole('list', { name: 'Recent activity' });
	await expect(recent.getByRole('link')).toHaveCount(4);
	await expect(recent.getByRole('link', { name: /Philosophical Investigations/ })).toHaveAttribute('href', '/@ada/book/OL1410380W');
	await noSideways(page);
	await page.getByRole('navigation', { name: 'Your library' }).getByRole('link', { name: 'Diary' }).click();
	await page.getByRole('button', { name: 'Filter entries' }).click();
	await page.getByRole('button', { name: 'Loved', exact: true }).click();
	await page.getByLabel('Filter your diary').fill('Wittgenstein');
	await expect(page.locator('.month')).toHaveCount(1);
	await expect(page.locator('.month')).toContainText('Philosophical Investigations');
	await noSideways(page);
	await page.getByRole('button', { name: 'Filter entries' }).click();
	await page.getByRole('button', { name: 'Clear filters' }).click();
	await expect(page.locator('.month')).toHaveCount(4);
});

test('the library keeps its place from room to room', async ({ page }, info) => {
	await signIn(page, 'ada');
	const rooms = page.getByRole('navigation', { name: 'Your library' });
	const main = page.getByRole('navigation', { name: 'Main' });
	await page.goto('/@ada');
	const start = await rooms.boundingBox();
	for (const [name, url] of [['Diary', '/diary'], ['Your lists', '/lists'], ['Shelf', '/shelf'], ['Essays', '/write'], ['Stats', '/stats'], ['Profile', '/@ada']]) {
		await rooms.getByRole('link', { name }).click();
		await expect(page).toHaveURL(url);
		await expect(rooms.locator('[aria-current]')).toHaveCount(1);
		await expect(main.getByRole('link', { name: 'Library' })).toHaveAttribute('aria-current', 'page');
		expect(await rooms.boundingBox()).toEqual(start);
	}
	// One row of tabs on your own profile; a visitor's view has its own.
	await expect(page.getByRole('navigation', { name: "@ada's work" })).toHaveCount(0);
	await page.goto('/@bertrand');
	await expect(rooms).toHaveCount(0);
	await expect(page.getByRole('navigation', { name: "bertrand's work" })).toBeVisible();
	await expect(page.getByRole('group', { name: 'Ratings from half a star to five' })).toBeVisible();
	if (info.project.name === 'phone') {
		await page.goto('/diary');
		expect((await page.locator('.month').first().boundingBox())!.y).toBeLessThan(400);
	}
});

test('books by readers you follow, and something to pick before searching', async ({ page }, info) => {
	if (info.project.name === 'phone') await page.setViewportSize({ width: 320, height: 700 });
	await page.goto('/books');
	await expect(page.getByRole('heading', { name: 'From readers you follow' })).toHaveCount(0);
	await signIn(page, 'ada');
	await page.goto('/books');
	await expect(page.getByRole('heading', { name: 'From readers you follow' })).toBeVisible();
	await expect(page.locator('a[href^="/@bertrand/book/"]').first()).toBeVisible();
	await noSideways(page);
	await page.goto('/search');
	await page.getByRole('main').getByRole('link', { name: 'Philosophical Investigations' }).click();
	await expect(page).toHaveURL('/book/OL1410380W');
});
