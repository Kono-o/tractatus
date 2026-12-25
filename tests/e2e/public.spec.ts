import { expect, noSideways, test } from './support';

const ESSAY = '/@ada/on-the-limits-of-language';

for (const path of ['/', '/books', '/search', '/@ada', '/@ada?tab=books', '/@ada?tab=followers', ESSAY, '/@ada/book/OL468431W', '/about', '/privacy', '/terms', '/notifications', '/@ada?tab=lists', '/@ada/list/books-that-end-well', '/tag/logic', '/lists', '/saved', '/diary', '/shelf']) {
	test(`${path} renders and fits`, async ({ page }) => {
		expect((await page.goto(path))!.status()).toBe(200);
		await expect(page.locator('main h1').first()).toBeAttached();
		await page.waitForLoadState('networkidle');
		await noSideways(page);
	});
}

test('the essay is complete without JavaScript', async ({ request }) => {
	const html = await (await request.get(ESSAY)).text();
	expect(html).toContain('Whereof one cannot speak');
	expect(html).toContain('application/ld+json');
	expect(html).toMatch(/<link rel="alternate" type="application\/rss\+xml"[^>]*\/@ada\/feed\.xml/);
});

test('feeds, sitemap and health answer', async ({ request }) => {
	const own = await request.get('/@ada/feed.xml');
	expect(own.headers()['content-type']).toContain('application/rss+xml');
	expect(await own.text()).toContain('On the limits of language');
	expect(await own.text()).not.toContain('An unfinished thought');
	expect(await (await request.get('/feed.xml')).text()).toContain('<item>');
	expect(await (await request.get('/sitemap.xml')).text()).toContain('/@ada/book/');
	expect(await (await request.get('/sitemap.xml')).text()).toContain('/@ada/list/books-that-end-well');
	expect((await request.get('/api/health')).status()).toBe(200);
});

test('preview images are images', async ({ request }) => {
	for (const path of ['/api/og', '/api/og/ada', '/api/og/ada/on-the-limits-of-language', '/api/og/ada/book/OL468431W', '/api/og/ada/list/books-that-end-well']) {
		const response = await request.get(path);
		expect(response.headers()['content-type'], path).toBe('image/png');
	}
});

test('a wrong address is a 404 with a way back', async ({ page }) => {
	expect((await page.goto('/@nobody-here'))!.status()).toBe(404);
	await page.getByRole('link', { name: 'Back to the feed' }).click();
	await expect(page).toHaveURL('/');
});

test('likes and comments can be read signed out, and ask for an account', async ({ page }) => {
	await page.goto(ESSAY);
	const talk = page.getByRole('region', { name: 'Likes and comments' });
	await expect(talk.getByText('throw the ladder away')).toBeVisible();
	await talk.getByRole('button', { name: 'Like', exact: true }).click();
	await expect(page.getByRole('dialog', { name: 'Tractatus' })).toBeVisible();
});

test.describe('offline', () => {
	test.use({ serviceWorkers: 'allow' });
	test('a page seen before opens, and others say why not', async ({ page, context }) => {
		await page.goto('/');
		await page.evaluate(() => navigator.serviceWorker.ready.then(() => undefined));
		await page.waitForFunction(() => navigator.serviceWorker.controller);
		await page.goto(ESSAY);
		await page.waitForLoadState('networkidle');
		await context.setOffline(true);
		await page.goto(ESSAY);
		await expect(page.getByRole('heading', { name: 'On the limits of language' })).toBeVisible();
		await page.goto('/about');
		await expect(page.getByRole('heading', { name: 'You are offline' })).toBeVisible();
		await context.setOffline(false);
	});
});
