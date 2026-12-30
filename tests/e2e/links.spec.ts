import { calls, native, phone } from './android';
import { expect, test } from './support';

test.use({ bypassCSP: true });

const SITE = 'https://tractatus-opal.vercel.app';

test('a link that opens the app is the first page, and Back leads out again', async ({ page }) => {
	await phone(page, { launch: `${SITE}/about`, latest: '0.0.1' });
	await page.goto('/');
	await expect(page).toHaveURL(/\/about$/);
	await expect(page.locator('.boot')).toHaveCount(0);
	// Android would otherwise go to the link again when it starts the window over.
	await expect.poll(() => calls(page)).toContain('followed');
	await native(page, (p) => p.emit('backButton', { canGoBack: history.length > 2 }));
	await expect.poll(() => calls(page)).toContain('minimizeApp');
	await expect(page).toHaveURL(/\/about$/);
});

test('whoever comes with a link is not kept from it by an introduction', async ({ page }) => {
	await phone(page, { launch: `${SITE}/about`, latest: '0.0.1', first: true });
	await page.goto('/');
	await expect(page).toHaveURL(/\/about$/);
	await expect(page.locator('.boot')).toHaveCount(0);
	await expect(page.locator('dialog[open]')).toHaveCount(0);
});

test('a phone whose browser is years old follows links as well', async ({ page }) => {
	await page.addInitScript(() => {
		delete (URL as { canParse?: unknown }).canParse;
		delete (Map as { groupBy?: unknown }).groupBy;
	});
	await phone(page, { launch: `${SITE}/about`, latest: '0.0.1' });
	await page.goto('/');
	await expect(page).toHaveURL(/\/about$/);
});

test('a link that comes while the app is open closes what is in its way', async ({ page }) => {
	await phone(page, { latest: '0.0.1' });
	await page.goto('/books');
	await expect(page.locator('.boot')).toHaveCount(0);
	await expect.poll(() => calls(page)).toContain('awake');
	await page.keyboard.press('Control+k');
	await expect(page.locator('dialog[open]')).toHaveCount(1);
	await native(page, (p) => p.emit('appUrlOpen', { url: 'https://tractatus-opal.vercel.app/about' }));
	await expect(page).toHaveURL(/\/about$/);
	await expect(page.locator('dialog[open]')).toHaveCount(0);
	// The phone does not count the page before, as nobody has tapped on this one.
	await native(page, (p) => p.emit('backButton', { canGoBack: false }));
	await expect(page).toHaveURL(/\/books$/);
	expect(await calls(page)).not.toContain('minimizeApp');
});

test('the settings say so when links open in the browser instead', async ({ page }) => {
	await phone(page, { linksHere: false, latest: '0.0.1' });
	await page.goto('/settings');
	await page.getByRole('button', { name: 'Open them here' }).click();
	await expect.poll(() => calls(page)).toContain('openSettings');
});

test('and say nothing when they open here', async ({ page }) => {
	await phone(page, { latest: '0.0.1' });
	await page.goto('/settings');
	await expect(page.getByRole('radiogroup', { name: 'Open on' })).toBeVisible();
	await expect(page.getByText('Links to Tractatus')).toHaveCount(0);
});
