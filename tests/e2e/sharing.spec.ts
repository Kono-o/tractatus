import { calls, native, phone } from './android';
import { expect, noSideways, signIn, test } from './support';

const TITLE = 'On the limits of language';
const PATH = '/@ada/on-the-limits-of-language';

test('a card has two buttons, and the rest is in a panel', async ({ page }) => {
	await page.goto('/');
	const card = page.locator('main article', { hasText: TITLE }).first();
	await expect(card.getByRole('button')).toHaveCount(2);
	await card.getByRole('button', { name: `More about ${TITLE}` }).click();
	const more = page.getByRole('dialog', { name: TITLE });
	const file = page.waitForEvent('download');
	await more.getByRole('button', { name: /^Download/ }).click();
	expect((await file).suggestedFilename()).toBe('on-the-limits-of-language.md');
	await expect(more).toBeHidden();

	// Saving is for those with an account.
	await card.getByRole('button', { name: `More about ${TITLE}` }).click();
	await more.getByRole('button', { name: 'Save for later' }).click();
	await expect(page.getByRole('dialog', { name: 'Tractatus' })).toBeVisible();
});

test('a panel asked for again while it goes comes back', async ({ page }) => {
	await signIn(page, 'ada');
	await page.goto('/');
	const more = page.locator('main article', { hasText: TITLE }).getByRole('button', { name: /^More about/ });
	await more.click();
	const save = page.getByRole('dialog').getByRole('button', { name: /^Save/ });
	await expect(save).toBeVisible();
	// The same task, so that it has not left when it is called back.
	await page.evaluate(async () => {
		const press = (label: RegExp, among: string) => [...document.querySelectorAll<HTMLElement>(among)].find((b) => label.test(b.ariaLabel ?? ''))!.click();
		press(/^Close$/, 'dialog button');
		await new Promise((done) => setTimeout(done, 60));
		press(/^More about On the limits/, 'main article button');
	});
	await page.waitForTimeout(500);
	await expect(page.locator('dialog')).toHaveCount(1);
	await page.getByRole('dialog').getByRole('button', { name: 'Edit' }).click();
	await expect(page).toHaveURL(/\/write\//);
});

test('a review can go on a shelf or into a list from its card', async ({ page }) => {
	await signIn(page, 'ada');
	await page.goto('/books');
	await page.locator('main article').getByRole('button', { name: 'More about The Foundations of Arithmetic' }).first().click();
	const more = page.getByRole('dialog');
	await expect(more.getByRole('button', { name: 'Log this book' })).toBeVisible();
	await more.getByRole('button', { name: 'Add to a list' }).click();
	await expect(page.getByRole('dialog', { name: /list/i })).toBeVisible();
});

test('sharing opens a panel with a picture, apps and a link', async ({ page, context, isMobile }) => {
	await context.grantPermissions(['clipboard-read', 'clipboard-write']);
	await page.goto(PATH);
	const open = page.getByRole('main').getByRole('button', { name: /^Share/ }).first();
	await open.click();
	const sheet = page.getByRole('dialog', { name: 'Share' });
	await expect(sheet.getByRole('img', { name: `A picture of “${TITLE}”` })).toBeVisible();
	const whatsapp = new URL((await sheet.getByRole('link', { name: 'WhatsApp' }).getAttribute('href'))!);
	expect(whatsapp.searchParams.get('text')).toBe(`${TITLE}\n${new URL(PATH, page.url()).href}`);
	// Messages are sent from phones, and some apps cannot be reached from a website.
	await expect(sheet.getByRole('link', { name: 'SMS' })).toHaveCount(isMobile ? 1 : 0);
	await expect(sheet.getByText('Discord')).toHaveCount(0);
	await noSideways(page);

	const file = page.waitForEvent('download');
	await sheet.getByRole('button', { name: 'Save image' }).click();
	expect((await file).suggestedFilename()).toBe('on-the-limits-of-language.jpg');
	await expect(sheet).toBeHidden();

	await open.click();
	await sheet.getByRole('button', { name: 'Copy link' }).click();
	await expect(page.getByText('Link copied')).toBeVisible();
	expect(await page.evaluate(() => navigator.clipboard.readText())).toMatch(new RegExp(`${PATH}$`));
	await expect(sheet).toBeHidden();

	await open.click();
	await sheet.getByRole('button', { name: 'Copy image' }).click();
	await expect(page.getByText('Picture copied')).toBeVisible();
	expect(await page.evaluate(async () => (await navigator.clipboard.read())[0].types)).toContain('image/png');
});

test.describe('in the app', () => {
	test.use({ bypassCSP: true });

	test('only what is on the phone is shown', async ({ page, context }) => {
		await context.grantPermissions(['clipboard-read', 'clipboard-write']);
		await phone(page, { latest: '0.1.0', apps: { words: ['com.whatsapp', 'com.discord'], pictures: ['com.whatsapp', 'com.instagram.android'] } });
		// The app asks the website for the picture.
		await page.route('https://*.vercel.app/api/og/**', async (route) => {
			const { pathname, search } = new URL(route.request().url());
			const { status, headers, body } = await page.request.get(pathname + search).then(async (r) => ({ status: r.status(), headers: r.headers(), body: await r.body() }));
			await route.fulfill({ status, headers, body });
		});
		await page.goto(PATH);
		const open = page.getByRole('main').getByRole('button', { name: /^Share/ }).first();
		await open.click();
		const sheet = page.getByRole('dialog', { name: 'Share' });
		await expect(sheet.getByRole('list', { name: 'Send with' }).getByRole('button')).toHaveText(['WhatsApp', 'Instagram', 'Discord']);
		await sheet.getByRole('button', { name: 'Discord' }).click();
		await expect.poll(() => native(page, (p) => p.sent?.app)).toBe('com.discord');
		expect(await native(page, (p) => p.sent?.text)).toContain(PATH);
		await expect(sheet).toBeHidden();

		// Instagram takes pictures, so it gets one, and the link is copied to go with it.
		await open.click();
		await expect(sheet.getByRole('img', { name: /^A picture of/ })).toBeVisible();
		await sheet.getByRole('button', { name: 'Instagram' }).click();
		await expect.poll(() => native(page, (p) => p.sent?.picture?.slice(0, 4))).toBe('/9j/');
		await expect(page.getByText('The link is copied')).toBeVisible();
		await expect(sheet).toBeHidden();

		await open.click();
		await sheet.getByRole('button', { name: 'Share via…' }).click();
		await expect.poll(() => native(page, (p) => p.sent?.app ?? 'any')).toBe('any');
		await expect(sheet).toBeHidden();
		await open.click();
		await sheet.getByRole('button', { name: 'Copy image' }).click();
		await expect.poll(() => calls(page)).toContain('copy');
	});
});
