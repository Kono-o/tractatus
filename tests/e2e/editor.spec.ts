import type { Page } from '@playwright/test';
import { expect, newName, noSideways, signUp, test } from './support';

const PIXEL = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==', 'base64');
const VIDEO = 'https://www.youtube.com/watch?v=aqz-KE-bpKQ';

/** Nothing here may ask another site for anything. */
async function start(page: Page, who: string) {
	await page.route(/^https:\/\/(?!127\.0\.0\.1)/, (route) =>
		route.request().resourceType() === 'image' ? route.fulfill({ contentType: 'image/png', body: PIXEL }) : route.fulfill({ contentType: 'text/html', body: '<p>player' })
	);
	const name = newName(who);
	await signUp(page, name);
	await page.getByRole('button', { name: 'Not now' }).click();
	await page.goto('/write/new');
	const body = page.locator('.ProseMirror');
	await body.click();
	return { name, body };
}
const paste = (page: Page, text: string) =>
	page.locator('.ProseMirror').evaluate((node, value) => {
		const data = new DataTransfer();
		data.setData('text/plain', value);
		node.dispatchEvent(new ClipboardEvent('paste', { clipboardData: data, bubbles: true, cancelable: true }));
	}, text);
const markdown = async (page: Page) => {
	await expect(page.locator('.status')).toHaveText('Saved');
	await page.getByRole('button', { name: 'More', exact: true }).click();
	await page.locator('#writer-menu').getByRole('button', { name: 'Edit as markdown' }).click();
	return page.getByLabel('Markdown', { exact: true });
};

test('addresses become players and cards', async ({ page }) => {
	await page.route('**/api/link', (route) => route.fulfill({ json: { ok: true, href: 'https://example.com/a', title: 'A fine page', description: 'All about it.', image: 'https://example.com/a.png' } }));
	const { body } = await start(page, 'embedder');

	await page.keyboard.type(VIDEO);
	await page.keyboard.press('Enter');
	await expect(body.locator('.embed--video')).toHaveCount(1);
	await page.keyboard.type('Between.');
	await page.keyboard.press('Enter');

	await paste(page, 'https://open.spotify.com/track/4uLU6hMCjMI75M1A2tKUQC');
	await expect(body.locator('.embed--player')).toHaveCount(1);
	await page.keyboard.press('Control+z');
	await expect(body.locator('.embed--player')).toHaveCount(0);
	await expect(body.locator('a[href*="spotify"]')).toHaveCount(1);
	await page.keyboard.press('Control+Shift+z');
	await expect(body.locator('.embed--player')).toHaveCount(1);
	await noSideways(page);

	// One press chooses a player, the next one is for the player itself.
	const video = body.locator('.embed--video');
	await video.click();
	await expect(page.getByRole('toolbar', { name: 'YouTube' })).toBeVisible();
	await expect(video.locator('iframe')).toHaveCount(0);
	await video.click();
	await expect(video.locator('iframe')).toHaveCount(1);
	await body.locator('.embed--player').click();
	await expect(page.getByRole('toolbar', { name: 'Spotify' })).toBeVisible();
	await body.locator('> p').last().click();

	await page.keyboard.type('/link card');
	await page.keyboard.press('Enter');
	const dialog = page.getByRole('dialog');
	await dialog.getByLabel('Address').fill('example.com/a');
	await expect(dialog).toContainText('A card with the title');
	await dialog.getByRole('button', { name: 'Insert' }).click();
	const card = body.locator('.link-card');
	await expect(card.locator('b')).toHaveText('A fine page');
	await expect(body.locator('.is-waiting')).toHaveCount(0);

	await card.click();
	const bar = page.getByRole('toolbar', { name: 'Card' });
	await bar.getByRole('button', { name: 'Edit' }).click();
	await dialog.getByLabel('Title').fill('Another name');
	await dialog.getByRole('button', { name: 'Save' }).click();
	await expect(card.locator('b')).toHaveText('Another name');

	const raw = await markdown(page);
	await expect(raw).toHaveValue(new RegExp(`^${VIDEO.replace(/[.?]/g, '\\$&')}\n\nBetween\\.\n\nhttps://open\\.spotify\\.com/track/4uLU6hMCjMI75M1A2tKUQC\n\n::: card\n`));
	await expect(raw).toHaveValue(/\[Another name\]\(https:\/\/example\.com\/a "All about it\."\)/);
});

test('callouts, spoilers and names, from the keyboard alone', async ({ page }) => {
	const { name, body } = await start(page, 'typist');
	await page.keyboard.type('> [!tip] Bring a coat');
	await page.keyboard.press('Enter');
	await page.keyboard.type('It is cold.');
	const box = body.locator('.callout--tip');
	await expect(box.locator('.callout-title')).toHaveText('Bring a coat');
	await expect(box.locator('p').last()).toHaveText('It is cold.');
	const bar = page.getByRole('toolbar', { name: 'Callout' });
	await bar.getByRole('button', { name: 'Warning' }).click();
	await expect(body.locator('.callout--warning')).toContainText('It is cold.');

	// An empty line at the end is the way out.
	await page.keyboard.press('Enter');
	await page.keyboard.press('Enter');
	await page.keyboard.type('Out again, and ||it ends well||.');
	await expect(body.locator('> p').first()).toContainText('Out again');
	await expect(body.locator('.spoiler-text')).toHaveText('it ends well');

	await page.keyboard.press('Enter');
	await page.keyboard.type(`@${name.slice(0, 9)}`);
	await expect(page.getByRole('listbox', { name: 'Readers' }).getByRole('option').first()).toBeVisible();
	await page.keyboard.type(name.slice(9));
	await expect(page.getByRole('option', { name })).toBeVisible();
	await page.keyboard.press('Enter');
	await expect(body.locator(`a[href="/@${name}"]`)).toHaveText(`@${name}`);
	await noSideways(page);
});

test('a cover is cut, saved and shown', async ({ page }) => {
	let sent = 0;
	const { name, body } = await start(page, 'coverer');
	await page.route('**/api/image', async (route) => {
		sent = route.request().postDataBuffer()?.length ?? 0;
		await route.fulfill({ json: { ok: true, url: 'https://pictures.test/images/a/b-1600x900s.jpg' } });
	});
	await page.locator('.title').fill('With a face');
	await body.click();
	await page.keyboard.type('Something to read.');

	await page.getByRole('button', { name: 'Add a cover' }).click();
	const sheet = page.getByRole('dialog', { name: 'Cover' });
	const choosing = page.waitForEvent('filechooser');
	await sheet.getByRole('button', { name: 'Choose a picture' }).click();
	await (await choosing).setFiles({ name: 'big.png', mimeType: 'image/png', buffer: await drawn(page) });
	const frame = sheet.getByRole('application');
	await expect(frame).toBeVisible();
	await sheet.getByRole('slider').fill('1.5');
	const left = () => frame.locator('img').evaluate((i: HTMLElement) => parseFloat(i.style.left));
	const before = await left();
	await frame.press('ArrowRight');
	expect(await left()).toBeLessThan(before);
	await noSideways(page);
	await sheet.getByRole('button', { name: 'Use as cover' }).click();
	await expect(sheet).toBeHidden();
	expect(sent).toBeGreaterThan(1000);
	expect(sent).toBeLessThan(600_000);
	await expect(page.locator('.writer .essay-cover img')).toHaveAttribute('src', /-640\.jpg$/);

	await expect(page.locator('.status')).toHaveText('Saved');
	await page.getByRole('button', { name: 'Publish', exact: true }).click();
	const ready = page.getByRole('dialog', { name: 'Ready to publish?' });
	await expect(ready.getByRole('button', { name: 'Change the cover' })).toBeVisible();
	await ready.getByRole('button', { name: 'Publish now' }).click();
	await expect(page.locator('.status')).toHaveText('Published');

	await page.goto('/write');
	await expect(page.locator('li .essay-cover')).toHaveCount(1);
	await page.goto('/');
	await expect(page.locator('article').first().locator('.essay-cover')).toBeVisible();
	await page.goto(`/@${name}/with-a-face`);
	await expect(page.locator('.hero .essay-cover img')).toHaveAttribute('srcset', /640w.*1600w/);
	await noSideways(page);
});

test('markdown by hand goes on with lists and marks', async ({ page }) => {
	const { body } = await start(page, 'raw');
	await page.keyboard.type('Start');
	const raw = await markdown(page);
	await raw.fill('');
	await page.keyboard.type('- one');
	await page.keyboard.press('Enter');
	await page.keyboard.type('two');
	await page.keyboard.press('Tab');
	await page.keyboard.press('Enter');
	await page.keyboard.press('Shift+Tab');
	await page.keyboard.type('three');
	await page.keyboard.press('Shift+Home');
	await page.keyboard.press('Control+b');
	await expect(raw).toHaveValue(/^- one\n {2}- two\n/);
	await page.keyboard.press('Control+z');
	await expect(raw).toHaveValue('- one\n  - two\n- three');
	await page.getByRole('button', { name: 'More', exact: true }).click();
	await page.locator('#writer-menu').getByRole('button', { name: 'Back to the page' }).click();
	await expect(body.locator('li li')).toHaveText('two');
});

test('blocks change and move', async ({ page, isMobile }) => {
	const { body } = await start(page, 'mover');
	await page.keyboard.type('First');
	await page.keyboard.press('Enter');
	await page.keyboard.type('Second');
	if (isMobile) {
		await page.getByRole('button', { name: 'Styles' }).click();
		const panel = page.getByRole('toolbar', { name: 'Styles' });
		await panel.getByRole('button', { name: 'Heading', exact: true }).click();
		await expect(body.locator('h2')).toHaveText('Second');
		await panel.getByRole('button', { name: 'Move up' }).click();
		await expect(body.locator('> *').first()).toHaveText('Second');
		await panel.getByRole('button', { name: 'Duplicate' }).click();
		await expect(body.locator('h2')).toHaveCount(2);
		await noSideways(page);
		return;
	}
	await body.locator('p').first().hover();
	await page.getByRole('button', { name: 'Change or move' }).click();
	await page.getByRole('listbox', { name: 'Change' }).getByRole('option', { name: 'Heading', exact: true }).click();
	await expect(body.locator('h2')).toHaveText('First');

	await body.locator('h2').hover();
	const target = (await body.locator('p').first().boundingBox())!;
	await page.getByRole('button', { name: 'Change or move' }).dragTo(body, { targetPosition: { x: 60, y: target.y + target.height + 4 - (await body.boundingBox())!.y } });
	await expect(body.locator('> *').first()).toHaveText('Second');
	await expect(body.locator('> *').nth(1)).toHaveText('First');

	await body.locator('p').first().hover();
	await page.getByRole('button', { name: 'Add below' }).click();
	await page.keyboard.press('Escape');
	await page.keyboard.type('Between');
	await expect(body.locator('> *').nth(1)).toHaveText('Between');
});

/** A picture large enough to be cut. */
async function drawn(page: Page): Promise<Buffer> {
	const url = await page.evaluate(() => {
		const canvas = document.createElement('canvas');
		[canvas.width, canvas.height] = [2400, 1800];
		const paint = canvas.getContext('2d')!;
		for (let i = 0; i < 60; i++) {
			paint.fillStyle = `hsl(${i * 6} 70% 55%)`;
			paint.fillRect((i % 10) * 240, Math.floor(i / 10) * 300, 240, 300);
		}
		return canvas.toDataURL('image/png');
	});
	return Buffer.from(url.split(',')[1], 'base64');
}
