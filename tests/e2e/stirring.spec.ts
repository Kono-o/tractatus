import type { Page } from '@playwright/test';
import { expect, join, newName, signUp, test } from './support';

/** What can be seen of a paper: a few of its dots. */
const dots = (page: Page, where: string) =>
	page.locator(`${where} .sheet`).first().evaluate((sheet) => {
		const top = [...sheet.querySelectorAll('canvas')].reduce((a, b) => (Number(getComputedStyle(b).opacity) >= 0.5 ? b : a));
		const { width, height } = top;
		return [0.3, 0.5, 0.7].flatMap((at) => [...top.getContext('2d')!.getImageData(width * at, height * 0.4, 1, 1).data.slice(0, 3)]);
	});
const apart = (a: number[], b: number[]) => Math.max(...a.map((v, i) => Math.abs(v - b[i])));

test('a new pattern is stirred into the old one, wherever it can be seen', async ({ page }) => {
	await signUp(page, newName('stir'));
	await page.goto('/settings');
	const face = page.locator('main .avatar').first();
	await expect(face.locator('canvas')).toHaveCount(2);
	const sheet = await face.locator('.sheet').elementHandle();
	const before = await face.getAttribute('data-seed');

	// It does not wait for the server, and however often it is pressed only the last one is kept.
	const saved: string[] = [];
	let answer = () => {};
	const pressed = new Promise<void>((done) => (answer = done));
	await page.route('**/rpc/save_avatar_seed', async (route) => {
		saved.push(route.request().postDataJSON().p_seed);
		await pressed;
		await route.continue();
	});
	const shuffle = page.getByRole('button', { name: 'New pattern' });
	for (let i = 0; i < 4; i++) await shuffle.click();
	answer();
	const after = await face.getAttribute('data-seed');
	expect(after).not.toBe(before);
	await expect(page.getByRole('button', { name: 'Your account' }).locator('.avatar')).toHaveAttribute('data-seed', after!);
	await expect.poll(() => saved.at(-1)).toBe(after);
	expect(saved).toHaveLength(2);

	// The same paper turned into it. Nothing was taken down and put up again.
	expect(await sheet!.evaluate((node) => node.isConnected)).toBe(true);
	await expect(face.locator('canvas')).toHaveCount(2);
	await page.waitForTimeout(2500);
	const shown = await dots(page, 'main .avatar');
	await page.reload();
	await expect(face).toHaveAttribute('data-seed', after!);
	await page.waitForTimeout(1500);
	expect(apart(await dots(page, 'main .avatar'), shown)).toBeLessThan(90);
});

test('without movement it still changes', async ({ page }) => {
	await page.emulateMedia({ reducedMotion: 'reduce' });
	await join(page, newName('calm'));
	const disc = page.locator('.disc');
	await expect(disc.locator('canvas')).toHaveCount(2);
	await page.waitForTimeout(600);
	const before = await dots(page, '.disc');
	// Two in a row could be of the same colours.
	for (let i = 0; i < 3; i++) await page.getByRole('button', { name: 'Another pattern' }).click();
	await expect.poll(async () => apart(await dots(page, '.disc'), before)).toBeGreaterThan(12);
	await expect(page.getByRole('button', { name: /earlier pattern/ })).toHaveCount(3);
});
