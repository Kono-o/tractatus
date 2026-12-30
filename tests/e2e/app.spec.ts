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

test('each theme has an icon of its own, put together by the reader', async ({ page }) => {
	await phone(page, NEWEST);
	const worn = () => native(page, (p) => p.icon);
	const theme = page.getByRole('radiogroup', { name: 'Mode', exact: true });
	const sheet = page.getByRole('dialog', { name: 'App icon' });
	const background = sheet.getByRole('radiogroup', { name: 'Colour of the background' });
	const pick = (name: string) => sheet.getByRole('radio', { name, exact: true }).click();
	await page.addInitScript(() => localStorage.getItem('tractatus:prefs') ?? localStorage.setItem('tractatus:prefs', JSON.stringify({ icon: 'jade', holidays: false })));
	await page.goto('/settings');
	// The one they had when there were only ready made ones.
	await expect.poll(worn).toBe('shut_white_none_marble_green');

	await page.getByRole('button', { name: /App icon/ }).click();
	await expect(sheet.getByRole('radio', { name: 'Dark mode' })).toBeChecked();
	await expect(sheet.getByRole('heading', { level: 3 })).toHaveText(['Eye', 'Background']);
	await pick('Open');
	await expect(sheet.locator('.screens circle')).toHaveCount(1);
	for (const group of ['Eye', 'Mode of the icon']) {
		const curves = sheet.getByRole('radiogroup', { name: group, exact: true }).locator('[data-lid="lower"]');
		await expect(curves).toHaveCount(2);
		const [shut, open] = await curves.evaluateAll(paths => paths.map(path => {
			const box = path.getBoundingClientRect();
			const tile = path.closest('button')!.getBoundingClientRect();
			return [box.x + box.width / 2 - (tile.x + tile.width / 2), box.y - tile.y, box.width, box.height].map(n => Math.round(n * 10));
		}));
		expect(shut).toEqual(open);
	}
	const ink = sheet.getByRole('radiogroup', { name: 'Colour of the eye' });
	await expect(sheet.getByRole('combobox')).toHaveCount(0);
	await ink.getByRole('radio', { name: 'Gold' }).click();
	await pick('Rays');
	expect(await worn()).toBe('open_gold_rays_marble_green');
	// A white eye would be lost on paper.
	await ink.getByRole('radio', { name: 'White' }).click();
	await background.getByRole('radio', { name: 'Paper', exact: true }).click();
	await expect(ink.getByRole('radio', { name: 'White', exact: true })).toHaveCount(0);
	expect(await worn()).toBe('open_black_rays_marble_day');
	await noSideways(page);

	// The other one is not worn yet.
	await pick('Light mode');
	await expect(background.getByRole('radio', { name: 'Green', exact: true })).toBeChecked();
	await pick('Cloth');
	expect(await worn()).toBe('open_black_rays_marble_day');
	await sheet.getByRole('button', { name: 'Close' }).click();
	await expect(sheet).toHaveCount(0);
	await theme.getByRole('radio', { name: 'Light' }).click();
	await expect.poll(worn).toBe('shut_white_none_cloth_green');

	// The phone turns dark while the app is closed.
	await theme.getByRole('radio', { name: 'Auto' }).click();
	await page.emulateMedia({ colorScheme: 'dark' });
	await expect.poll(worn).toBe('open_black_rays_marble_day');
	await page.emulateMedia({ colorScheme: 'light' });
	await page.reload();
	await expect.poll(worn).toBe('shut_white_none_cloth_green');
	await page.getByRole('button', { name: /App icon/ }).click();
	await sheet.getByRole('button', { name: 'Use for both' }).click();
	await expect(sheet.getByRole('button', { name: 'Use for both' })).toBeDisabled();
	await sheet.getByRole('button', { name: 'Close' }).click();
	await expect(sheet).toHaveCount(0);
	await theme.getByRole('radio', { name: 'Dark' }).click();
	await expect(page.locator('html')).toHaveClass(/dark/);
	expect(await worn()).toBe('shut_white_none_cloth_green');
});

test('the icon is dressed for a holiday, and the phone knows when that ends', async ({ page }) => {
	await phone(page, NEWEST);
	await page.clock.install({ time: new Date('2027-10-30T10:00:00') });
	await page.clock.resume();
	await page.goto('/settings');
	await expect.poll(() => native(page, (p) => p.icon)).toBe('shut_white_diwali_fete_diwali');
	await page.getByRole('button', { name: /App icon/ }).click();
	const sheet = page.getByRole('dialog', { name: 'App icon' });
	await expect(sheet.getByText('Today is Diwali')).toBeVisible();
	await sheet.getByRole('switch', { name: /Dress up for holidays/ }).click();
	await expect.poll(() => native(page, (p) => p.icon)).toBe('shut_white_none_glow_night');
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

test('the home wordmark follows the holiday setting and leaves the lower lid in place', async ({ page }) => {
	await page.clock.setFixedTime(new Date('2027-10-29T12:00:00'));
	await page.emulateMedia({ reducedMotion: 'reduce' });
	await page.goto('/');
	const ornament = page.locator('.logo [data-event]');
	await expect(ornament).toHaveAttribute('data-event', 'diwali');
	expect(await ornament.evaluate((el) => el.getAnimations({ subtree: true }).length)).toBe(0);
	const eye = page.locator('.logo button');
	const lid = () => eye.locator('[data-lid="lower"]').evaluate((p) => {
		const { x, y, width, height } = p.getBoundingClientRect();
		return [p.getAttribute('d'), x, y, width, height];
	});
	const night = await lid();
	await eye.click();
	await expect(eye).toHaveAccessibleName('Switch to the dark theme');
	expect(await lid()).toEqual(night);
	await page.goto('/settings');
	await expect(ornament).toHaveCount(0);
	await page.getByRole('button', { name: /App icon/ }).click();
	await page.getByRole('switch', { name: /Dress up for holidays/ }).uncheck();
	await page.goto('/');
	await expect(eye).toHaveAccessibleName('Switch to the dark theme');
	await expect(ornament).toHaveCount(0);
});

test('custom ink, solid colour and a local picture survive a restart', async ({ page }) => {
	await phone(page, NEWEST);
	const open = async () => {
		await page.goto('/settings');
		await page.getByRole('button', { name: /App icon/ }).click();
	};
	await open();
	const sheet = page.getByRole('dialog', { name: 'App icon' });
	const saved = () => page.evaluate(() => JSON.parse(localStorage.getItem('tractatus:prefs')!).icons.dark);
	await sheet.getByRole('button', { name: 'Custom background colour' }).click();
	await sheet.getByRole('textbox', { name: 'Colour as a hex code' }).fill('#153e39');
	await sheet.getByRole('button', { name: 'Custom foreground colour' }).click();
	await expect(sheet.getByText('Eye and ornament')).toHaveCount(0);
	await sheet.getByRole('textbox', { name: 'Colour as a hex code' }).fill('#fff2d7');
	expect(await saved()).toMatchObject({ foreground: '#fff2d7', background: '#153e39' });
	await sheet.getByRole('textbox', { name: 'Colour as a hex code' }).fill('#fce3bb');
	expect(await saved()).toMatchObject({ foreground: '#fce3bb', background: '#153e39' });
	await sheet.getByRole('button', { name: 'Pin this icon to Home' }).click();
	await expect.poll(() => calls(page)).toContain('pinIcon');
	await sheet.locator('input[type=file]').setInputFiles('static/icon-192.png');
	await expect(sheet.getByRole('button', { name: 'Change image' })).toBeVisible();
	await open();
	await expect(sheet.locator('.screen img')).toHaveAttribute('src', /^data:image\/jpeg;base64,/);
	await sheet.getByRole('button', { name: 'Remove', exact: true }).click();
	expect(await saved()).toMatchObject({ foreground: '#fce3bb', background: '#153e39' });
	await noSideways(page);
});
