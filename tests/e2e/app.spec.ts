import { calls, native, phone } from './android';
import { expect, signIn, test } from './support';

test.use({ bypassCSP: true });
// Nothing to update to, so that nothing is offered.
const NEWEST = { latest: '0.1.0' };

test('the app wakes up on its page, and tells the phone when', async ({ page }) => {
	await phone(page, NEWEST);
	await page.goto('/');
	await expect.poll(() => calls(page)).toContain('awake');
	await expect(page.locator('.boot')).toHaveCount(0);
	await expect(page.locator('html')).not.toHaveClass(/booting|landing/);
	await expect(page.locator('main article').first()).toBeVisible();
	await expect(page.locator('.logo button')).toHaveCSS('opacity', '1');
});

test('it opens on the page that was chosen', async ({ page }) => {
	await phone(page, NEWEST);
	await page.goto('/settings');
	await page.getByRole('radiogroup', { name: 'Open on' }).getByRole('radio', { name: 'Books' }).click();
	await page.goto('/');
	await expect(page).toHaveURL('/books');
	await expect(page.getByRole('heading', { name: 'Books', level: 1 })).toBeVisible();
});

test('an essay is saved as a file through the phone', async ({ page }) => {
	await phone(page, NEWEST);
	await signIn(page, 'ada');
	await page.goto('/write/new');
	await page.getByLabel('Title').fill('On files');
	await page.locator('.ProseMirror').click();
	await page.keyboard.type('Straßen und Städte');
	await page.getByRole('button', { name: 'More', exact: true }).click();
	await page.locator(':popover-open').getByRole('button', { name: /Save as a file|Download/ }).click();
	await expect.poll(() => native(page, (p) => p.saved?.name)).toBe('on-files.md');
	const text = Buffer.from((await native(page, (p) => p.saved?.data)) ?? '', 'base64').toString('utf8');
	expect(text).toContain('Straßen und Städte');
	await expect(page.getByText('Saved', { exact: true }).last()).toBeVisible();
});

test('the icon changes without the app being told to close', async ({ page }) => {
	await phone(page, NEWEST);
	await page.goto('/settings');
	const icons = page.getByRole('radiogroup', { name: 'App icon' });
	await expect(icons.getByRole('radio', { name: 'Dark' })).toBeChecked();
	await icons.getByRole('radio', { name: 'Light', exact: true }).click();
	await expect.poll(() => calls(page)).toContain('setIcon');
	// Changing the theme leaves it alone, unless it was asked to follow.
	const before = (await calls(page)).filter((c) => c === 'setIcon').length;
	await page.getByRole('radiogroup', { name: 'Theme' }).getByRole('radio', { name: 'Light' }).click();
	await expect(page.locator('html')).not.toHaveClass(/dark/);
	expect((await calls(page)).filter((c) => c === 'setIcon')).toHaveLength(before);
});
