import { createServer, request as forward } from 'node:http';
import type { AddressInfo } from 'node:net';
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
	for (const path of ['/api/og', '/api/og/ada', '/api/og/@ada', '/api/og/ada/on-the-limits-of-language', '/api/og/ada/book/OL468431W', '/api/og/ada/list/books-that-end-well', '/api/og/tag/logic', '/api/og/ada/on-the-limits-of-language?shape=square', '/api/og/ada/book/OL468431W?shape=square', '/api/og?of=about', '/api/og?of=developers']) {
		const response = await request.get(path);
		expect(response.headers()['content-type'], path).toBe('image/jpeg');
		// WhatsApp leaves out a picture much heavier than this.
		expect((await response.body()).length, path).toBeLessThan(300_000);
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

	// Playwright's offline switch does not reliably reach requests a service worker makes itself, so
	// the site is visited through a proxy, and closing that takes the server away for real.
	test('a page seen before opens, and others say why not', async ({ page, baseURL }) => {
		const { hostname, port } = new URL(baseURL!);
		const proxy = createServer((request, response) => {
			const upstream = forward({ hostname, port, path: request.url, method: request.method, headers: request.headers }, (answer) => {
				response.writeHead(answer.statusCode ?? 502, answer.headers);
				answer.pipe(response);
			});
			upstream.on('error', () => response.destroy());
			request.pipe(upstream);
		});
		await new Promise<void>((ready) => proxy.listen(0, '127.0.0.1', ready));
		const site = `http://127.0.0.1:${(proxy.address() as AddressInfo).port}`;
		const unplug = () => {
			proxy.close();
			proxy.closeAllConnections();
		};

		try {
			await page.goto(site);
			await page.evaluate(() => navigator.serviceWorker.ready.then(() => undefined));
			await page.waitForFunction(() => navigator.serviceWorker.controller);
			await page.goto(site + ESSAY);
			await page.waitForLoadState('networkidle');
			unplug();
			await page.goto(site + ESSAY);
			await expect(page.getByRole('heading', { name: 'On the limits of language' })).toBeVisible();
			await page.goto(`${site}/about`);
			await expect(page.getByRole('heading', { name: 'You are offline' })).toBeVisible();
		} finally {
			unplug();
		}
	});
});
