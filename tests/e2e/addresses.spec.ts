import { expect, newName, noSideways, signIn, signUp, test } from './support';

const TITLE = 'Everything there is to say about the sea, the weather and the many people who live by them';

test('an essay gets a short address, another when asked, and the first keeps working', async ({ page }) => {
	const name = newName('mover');
	await signUp(page, name);
	await page.getByRole('button', { name: 'Not now' }).click();
	await page.goto('/write/new');
	await page.getByLabel('Title').fill(TITLE);
	await page.locator('.ProseMirror').click();
	await page.keyboard.type('It is wide.');
	await expect(page.locator('.status')).toHaveText('Saved');
	await page.getByRole('button', { name: 'Publish', exact: true }).click();
	const first = 'everything-there-is-to-say-about-the-sea-the-weather';
	const sheet = page.getByRole('dialog', { name: 'Ready to publish?' });
	await expect(sheet.getByLabel('Address')).toHaveAttribute('placeholder', first);
	await noSideways(page);
	await sheet.getByRole('button', { name: 'Publish now' }).click();
	await page.getByRole('button', { name: 'View', exact: true }).click();
	await expect(page).toHaveURL(`/@${name}/${first}`);

	await page.getByRole('main').getByRole('button', { name: 'More', exact: true }).click();
	await page.getByRole('dialog').getByRole('button', { name: 'Edit' }).click();
	await page.getByRole('button', { name: 'More', exact: true }).click();
	await page.getByRole('button', { name: 'How it is shown' }).click();
	const shown = page.getByRole('dialog', { name: 'How it is shown' });
	await expect(shown.getByLabel('Address')).toHaveValue(first);
	await shown.getByLabel('Address').fill('By the Sea!');
	await expect(shown.getByLabel('Address')).toHaveValue('by-the-sea-');
	await shown.getByRole('button', { name: 'Save' }).click();
	await expect(shown).toBeHidden();

	// As a page that is asked for, and as a link that is pressed.
	await page.goto(`/@${name}/${first}`);
	await expect(page).toHaveURL(`/@${name}/by-the-sea`);
	await page.goto(`/@${name}/By-the-Sea.`);
	await expect(page).toHaveURL(`/@${name}/by-the-sea`);
	await page.goto('/about');
	// Wait for hydration before inserting a link that isn't in the server HTML.
	await expect(page.getByRole('button', { name: 'Your account' })).toBeVisible();
	await page.evaluate((href) => document.querySelector('main')!.insertAdjacentHTML('afterbegin', `<a href="${href}">old link</a>`), `/@${name}/${first}`);
	await page.getByRole('link', { name: 'old link' }).click();
	await expect(page).toHaveURL(`/@${name}/by-the-sea`);
	await expect(page.getByRole('heading', { name: TITLE })).toBeVisible();
});

test('links with an old name lead to the new one', async ({ page }) => {
	const [name, next] = [newName('once'), newName('later')];
	await signUp(page, name);
	await page.getByRole('button', { name: 'Not now' }).click();
	await page.goto('/settings');
	await page.getByLabel('Username').fill(next);
	await page.getByRole('button', { name: 'Rename' }).click();
	await expect(page.getByText(`You are now @${next}`)).toBeVisible();
	await page.goto(`/@${name}`);
	await expect(page).toHaveURL(`/@${next}`);
	await expect(page.getByRole('heading', { name: next, level: 1 })).toBeVisible();
	expect((await page.request.get(`/@${name}/feed.xml`)).url()).toContain(`/@${next}/feed.xml`);
});

test('a long link in an essay is shown short', async ({ page }) => {
	await signIn(page, 'ada');
	await page.goto('/write/new');
	await page.getByLabel('Title').fill('Where to look');
	await page.locator('.ProseMirror').click();
	const link = `https://example.com/${'a-very-long-folder/'.repeat(6)}page?with=things`;
	await page.getByRole('button', { name: 'More', exact: true }).click();
	await page.getByRole('button', { name: 'Edit as markdown' }).click();
	await page.locator('textarea').last().fill(`Look at ${link} for more.`);
	await expect(page.locator('.status')).toHaveText('Saved');
	await page.getByRole('button', { name: 'Publish', exact: true }).click();
	await page.getByRole('dialog').getByRole('button', { name: 'Publish now' }).click();
	await page.getByRole('button', { name: 'View', exact: true }).click();
	await expect(page.locator('.prose a').first()).toHaveAttribute('href', link);
	await expect(page.locator('.prose a').first()).toHaveText(/^example\.com\/.{10,24}…/);
	await noSideways(page);
});
