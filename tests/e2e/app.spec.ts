import { calls, native, phone } from './android';
import { expect, noSideways, signIn, test } from './support';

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

test('each theme has an icon of its own, and the app is not told to close for it', async ({ page }) => {
	await phone(page, NEWEST);
	const worn = () => native(page, (p) => p.icon);
	await page.goto('/settings');
	const screens = page.getByRole('radiogroup', { name: 'Theme of the icon' });
	const icons = page.getByRole('radiogroup', { name: /^Icon for the/ });
	await expect(screens.getByRole('radio', { name: 'Dark theme, Dusk' })).toBeChecked();
	await expect(icons.getByRole('radio', { name: 'Dusk' })).toBeChecked();
	await expect(icons.getByRole('radio')).toHaveCount(20);
	await noSideways(page);
	// All of them are there to be seen.
	expect(await icons.locator('img').evaluateAll((all: HTMLImageElement[]) => Promise.all(all.map((img) => img.decode().then(() => img.naturalWidth))))).not.toContain(0);
	// With the same for both there is nothing to change.
	const theme = page.getByRole('radiogroup', { name: 'Theme', exact: true });
	await theme.getByRole('radio', { name: 'Light' }).click();
	await expect(page.locator('html')).not.toHaveClass(/dark/);
	expect(await worn()).toBeNull();
	await expect(screens.getByRole('radio', { name: 'Light theme, Dusk' })).toBeChecked();
	await theme.getByRole('radio', { name: 'Dark' }).click();
	await expect(page.locator('html')).toHaveClass(/dark/);

	await icons.getByRole('radio', { name: 'Jade' }).click();
	await expect(screens.getByRole('radio', { name: 'Dark theme, Jade' })).toBeChecked();
	await expect.poll(worn).toBe('jade');
	// The other one is not worn yet.
	await screens.getByRole('radio', { name: 'Light theme, Dusk' }).click();
	await expect(icons.getByRole('radio', { name: 'Dusk' })).toBeChecked();
	await icons.getByRole('radio', { name: 'Vellum' }).click();
	await expect(screens.getByRole('radio', { name: 'Light theme, Vellum' })).toBeChecked();
	await expect(screens.getByRole('radio', { name: 'Dark theme, Jade' })).toBeVisible();
	await expect(icons.getByRole('radio', { checked: true })).toHaveCount(1);
	expect(await worn()).toBe('jade');
	await theme.getByRole('radio', { name: 'Light' }).click();
	await expect.poll(worn).toBe('vellum');

	// The phone turns dark while the app is closed.
	await theme.getByRole('radio', { name: 'Auto' }).click();
	await page.emulateMedia({ colorScheme: 'dark' });
	await expect.poll(worn).toBe('jade');
	await page.emulateMedia({ colorScheme: 'light' });
	await page.reload();
	await expect.poll(worn).toBe('vellum');
	await expect(screens.getByRole('radio', { name: 'Light theme, Vellum' })).toBeChecked();
});

test('opened for the first time, it says what it is for, once', async ({ page }) => {
	await phone(page, { ...NEWEST, first: true });
	await page.goto('/');
	const intro = page.getByRole('dialog', { name: 'Tractatus' });
	await expect(intro.getByRole('heading', { name: 'A quiet place for books' })).toBeInViewport();
	// Pressed or swiped, the picture behind the words turns with them.
	const picture = intro.locator('.layer').nth(2);
	await expect(picture).toBeHidden();
	await intro.getByRole('button', { name: 'In good company' }).click();
	await expect(intro.getByRole('heading', { name: 'In good company' })).toBeInViewport();
	await expect(picture).toBeVisible();
	await expect(intro.locator('.layer').first()).toBeHidden();
	// Each way in leads to the right half of the form.
	await intro.getByRole('button', { name: 'Create an account' }).click();
	await expect(page.getByRole('tab', { name: 'Create account' })).toHaveAttribute('aria-selected', 'true');
	await expect(page.getByRole('heading', { name: 'In good company' })).toHaveCount(0);
	await page.reload();
	await expect(page.locator('main article').first()).toBeVisible();
	await expect(page.locator('.boot')).toHaveCount(0);
	await expect(page.getByRole('dialog')).toHaveCount(0);
});

test('it can be looked at without an account', async ({ page }) => {
	await phone(page, { ...NEWEST, first: true });
	await page.goto('/');
	await page.getByRole('button', { name: 'Look around' }).click();
	await expect(page.getByRole('dialog')).toHaveCount(0);
	await expect(page.locator('main article').first()).toBeVisible();
});
