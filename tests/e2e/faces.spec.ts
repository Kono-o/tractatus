import jpeg from 'jpeg-js';
import type { Locator, Page } from '@playwright/test';
import { expect, newName, signUp, test } from './support';

const RED = 'b01c1c4a0505ff7a6be0402cffa07a';
const GREEN = '0f8a3c053d187be08f35c46ab6f0a0';
const picture = (n: number, colours = '') => `https://pictures.test/avatars/11111111-1111-4111-8111-11111111111${n}.jpg${colours && `?c=${colours}`}`;

/** What a piece of the page is coloured on the whole. */
async function mean(what: Locator): Promise<number[]> {
	const { data } = jpeg.decode(await what.screenshot({ type: 'jpeg', quality: 90 }));
	const sum = [0, 0, 0];
	for (let i = 0; i < data.length; i++) if (i % 4 < 3) sum[i % 4] += data[i];
	return sum.map((v) => Math.round((v * 4) / data.length));
}
const most = async (what: Locator) => ['red', 'green', 'blue'][(await mean(what).then((rgb) => rgb.indexOf(Math.max(...rgb))))];

const face = Buffer.from(jpeg.encode({ width: 64, height: 64, data: Uint8Array.from({ length: 64 * 64 * 4 }, (_, i) => [180, 30, 30, 255][i % 4]) }, 90).data);
const pictures = (page: Page) => page.route('https://pictures.test/**', (route) => route.fulfill({ contentType: 'image/jpeg', body: face }));

test('the paper behind a face takes the colours of the picture that is put there', async ({ page }) => {
	const name = newName('dyer');
	await pictures(page);
	const answers = [picture(1, RED), picture(2, GREEN), null];
	await page.route('**/api/avatar', (route) => route.fulfill({ json: { ok: true, avatarUrl: answers.shift() } }));
	await signUp(page, name);
	await page.getByRole('button', { name: 'Not now' }).click();
	await page.goto('/settings');

	const paper = page.locator('main .banner');
	const upload = () => page.locator('main input[type=file][accept="image/*"]').setInputFiles({ name: 'me.jpg', mimeType: 'image/jpeg', buffer: face });
	await upload();
	await expect(page.getByRole('button', { name: 'Change photo' })).toBeVisible();
	await expect.poll(() => most(paper)).toBe('red');
	await upload();
	await expect.poll(() => most(paper)).toBe('green');
	// One at a time, once the new one has run out over the old.
	await expect(paper.locator('.sheet')).toHaveCount(1);

	await page.getByRole('button', { name: 'Your account' }).click();
	await expect.poll(() => most(page.locator(':popover-open .banner'))).toBe('green');
	await page.keyboard.press('Escape');

	await page.getByRole('button', { name: 'Remove photo' }).click();
	await expect(page.getByRole('button', { name: 'Use a photo' })).toBeVisible();
	await expect(paper.locator('.sheet')).toHaveCount(1);
});

test('the colours of an older picture are asked for, once', async ({ page }) => {
	let asked = 0;
	await pictures(page);
	await page.route('**/rest/v1/rpc/public_profile', async (route) => {
		const response = await route.fetch();
		await route.fulfill({ response, json: { ...(await response.json()), avatarUrl: picture(3) } });
	});
	await page.route('**/api/avatar?of=**', (route) => (asked++, route.fulfill({ json: { c: GREEN } })));
	await page.goto('/books');
	await page.getByRole('link', { name: 'Feed' }).filter({ visible: true }).first().click();
	await page.locator('main a[href^="/@ada"]').filter({ visible: true }).first().click();
	await page.locator('main dl').waitFor();
	await expect.poll(() => most(page.locator('main .banner'))).toBe('green');
	expect(asked).toBe(1);
});
