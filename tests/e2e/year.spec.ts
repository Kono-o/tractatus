import { expect, noSideways, signIn, test } from './support';

const year = new Date().getFullYear();

test('a year is played, sent as a picture and opened to anyone with the link', async ({ page, browser }) => {
	// Every picture there is gets drawn.
	test.slow();
	await signIn(page, 'ada');
	await page.goto('/@ada');
	await page.getByRole('navigation', { name: 'Your library' }).getByRole('link', { name: 'Stats' }).click();
	await expect(page.getByRole('heading', { name: 'Stats', level: 1 })).toBeVisible();
	// Also in the middle of it.
	await page.locator('main').getByRole('link', { name: `Your ${year}` }).click();
	await expect(page).toHaveURL(`/year/${year}`);
	const slide = page.locator('.slide').last();
	await expect(slide).toHaveClass(/open/);
	await page.keyboard.press('Space');
	await page.keyboard.press('ArrowRight');
	await expect(slide).not.toHaveClass(/open/);
	await page.keyboard.press('ArrowLeft');
	await expect(slide).toHaveClass(/open/);

	await page.getByRole('button', { name: 'Share', exact: true }).click();
	const sheet = page.getByRole('dialog', { name: `Share your ${year}` });
	await expect(sheet.getByRole('img', { name: /as a picture/ })).toBeVisible({ timeout: 20_000 });
	const [picture] = await Promise.all([page.waitForEvent('download'), sheet.getByRole('button', { name: 'Save image' }).click()]);
	expect(picture.suggestedFilename()).toBe(`tractatus-${year}-the-year-${year}.jpg`);

	// The card in other colours, and then every slide in one file.
	await sheet.getByRole('button', { name: 'All of it' }).click();
	await sheet.getByRole('button', { name: 'Sea' }).click();
	await expect(sheet.getByRole('button', { name: 'Sea' })).toHaveAttribute('aria-pressed', 'true');
	await expect(sheet.getByRole('img', { name: /as a picture/ })).toBeVisible({ timeout: 20_000 });
	const [all] = await Promise.all([page.waitForEvent('download', { timeout: 60_000 }), sheet.getByRole('button', { name: /^Save all/ }).click()]);
	expect(all.suggestedFilename()).toBe(`tractatus-${year}-ada.zip`);

	const stranger = await (await browser.newContext()).newPage();
	expect((await stranger.goto(`/@ada/year/${year}`))!.status()).toBe(404);
	await sheet.getByRole('switch').click();
	await expect(sheet.getByRole('button', { name: 'Copy link' })).toBeEnabled();
	expect((await stranger.goto(`/@ada/year/${year}`))!.status()).toBe(200);
	await expect(stranger.locator('.story')).toBeVisible();
	await sheet.getByRole('switch').click();
	await expect(sheet.getByRole('button', { name: 'Copy link' })).toHaveCount(0);
	expect((await stranger.goto(`/@ada/year/${year}`))!.status()).toBe(404);
	await stranger.context().close();

	// Escape shuts the sheet first, and then the slides.
	await page.keyboard.press('Escape');
	await expect(sheet).toHaveCount(0);
	await page.keyboard.press('Escape');
	await page.goto('/stats');
	await noSideways(page);
	await page.getByRole('button', { name: 'All time' }).click();
	await expect(page).toHaveURL('/stats?year=all');
});

test('the year comes to the feed on the first of January and leaves a week later', async ({ page }) => {
	await signIn(page, 'ada');
	const card = page.getByRole('region', { name: `The year ${year}` });
	await page.clock.setFixedTime(new Date(year, 11, 31, 20));
	await page.goto('/');
	await expect(page.locator('main article:visible').first()).toBeVisible();
	await expect(card).toHaveCount(0);

	await page.clock.setFixedTime(new Date(year + 1, 0, 1, 9));
	await page.evaluate(() => document.dispatchEvent(new Event('visibilitychange')));
	await expect(card.getByText('Watch', { exact: true })).toBeVisible();
	await noSideways(page);
	await card.getByRole('button', { name: 'Make it smaller' }).click();
	await expect(card.getByText('Watch', { exact: true })).toHaveCount(0);
	await page.reload();
	await expect(card.getByRole('link', { name: `Your ${year}` })).toHaveAttribute('href', `/year/${year}`);

	await page.clock.setFixedTime(new Date(year + 1, 0, 8, 9));
	await page.evaluate(() => document.dispatchEvent(new Event('visibilitychange')));
	await expect(page.locator('main article:visible').first()).toBeVisible();
	await expect(card).toHaveCount(0);
});

test('time is counted while somebody reads, and not once they turn it off', async ({ page }) => {
	await signIn(page, 'ada');
	const count = page.locator('#counting').getByRole('switch');
	await page.goto('/stats');
	await expect(count).toBeEnabled();
	// A run that broke off may have left it off.
	if (!(await count.isChecked())) await count.click();
	await page.clock.install();
	const read = async () => {
		// Whether it is to be counted comes with this.
		await Promise.all([page.waitForResponse(/rpc\/my_social/), page.goto('/@bertrand/notes-on-denoting-part-17')]);
		await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
		await page.mouse.move(100, 300);
		// Not runFor, which would draw every frame of it.
		for (let i = 0; i < 5; i++) await page.clock.fastForward(6000);
	};
	await read();
	const [sent] = await Promise.all([page.waitForRequest(/rpc\/note_time/), page.goto('/stats')]);
	const [entry] = sent.postDataJSON().p_entries;
	expect(entry).toMatchObject({ kind: 'reading', essay: expect.stringMatching(/^[0-9a-f-]{36}$/) });
	expect(entry.seconds).toBeGreaterThanOrEqual(20);

	await expect(count).toBeChecked();
	await count.click();
	await expect(count).not.toBeChecked();
	let asked = 0;
	page.on('request', (r) => void (/rpc\/note_time/.test(r.url()) && asked++));
	await read();
	await page.goto('/stats');
	await expect(count).not.toBeChecked();
	expect(asked).toBe(0);
	await count.click();
	await expect(count).toBeChecked();
});
