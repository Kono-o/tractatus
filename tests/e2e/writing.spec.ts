import { expect, newName, noSideways, signUp, test } from './support';

// With the service worker, which must never show an author an old copy of their own page.
test.use({ serviceWorkers: 'allow' });

test('write, publish, revise and take back an essay', async ({ page }) => {
	const name = newName('author');
	await signUp(page, name);
	await page.getByRole('button', { name: 'Not now' }).click();

	await page.goto('/write/new');
	await page.locator('.title').fill('First light');
	const body = page.locator('.ProseMirror');
	await body.click();
	await page.keyboard.type('Morning, and **nothing** is the case.');
	await expect(page.locator('.status')).toHaveText('Saved');
	await noSideways(page);
	await page.getByRole('button', { name: 'Publish', exact: true }).click();
	const sheet = page.getByRole('dialog', { name: 'Ready to publish?' });
	await sheet.getByLabel('Add a tag').fill('Morning Pages, light');
	await sheet.getByLabel('Summary').fill('What the first hour is for.');
	await sheet.getByRole('button', { name: 'Publish now' }).click();
	await expect(page.locator('.status')).toHaveText('Published');

	await page.goto(`/@${name}/first-light`);
	await expect(page.locator('.prose strong')).toHaveText('nothing');
	await expect(page.locator('meta[name=description]')).toHaveAttribute('content', 'What the first hour is for.');
	await expect(page.getByRole('link', { name: 'morning-pages' })).toBeVisible();
	await page.getByRole('main').getByRole('button', { name: 'More', exact: true }).click();
	await page.getByRole('dialog', { name: 'First light' }).getByRole('button', { name: 'Edit' }).click();
	await body.click();
	await page.keyboard.press('Control+End');
	await page.keyboard.type(' Still.');
	await expect(page.locator('.status')).toHaveText('Not updated yet');
	await page.getByRole('button', { name: 'Update' }).click();
	await expect(page.locator('.status')).toHaveText('Published');

	await page.goto('/write');
	await page.getByRole('button', { name: 'Actions for First light' }).click();
	await page.getByRole('button', { name: 'Unpublish' }).click();
	await expect(page.getByText('Back in your drafts')).toBeVisible();
	expect((await page.goto(`/@${name}/first-light`))!.status()).toBe(404);
});

test('log a book', async ({ page }) => {
	await signUp(page, newName('diarist'));
	await page.getByRole('button', { name: 'Not now' }).click();
	await page.goto('/book/OL608737W');
	await page.getByRole('button', { name: 'Log this book' }).click();
	await page.locator('dialog[open] [data-form="log-form"] textarea').fill('All that jazz.');
	await page.getByRole('button', { name: 'Save' }).click();
	await expect(page.getByText('Saved to your diary')).toBeVisible();
	await page.goto('/diary');
	await noSideways(page);
	await page.getByRole('main').getByRole('button', { name: /Foundations of Arithmetic/ }).click();
	await expect(page.locator('dialog[open] [data-form="log-form"] textarea')).toHaveValue('All that jazz.');
});

const PIXEL = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==', 'base64');

test('the editor inserts, formats, uploads and reads markdown', async ({ page }) => {
	await page.route('**/api/image', (route) => route.fulfill({ json: { ok: true, url: 'https://pictures.test/one.webp' } }));
	await page.route('https://pictures.test/**', (route) => route.fulfill({ contentType: 'image/png', body: PIXEL }));
	await signUp(page, newName('editor'));
	await page.getByRole('button', { name: 'Not now' }).click();
	await page.goto('/write/new');
	const body = page.locator('.ProseMirror');
	await body.click();

	const blocks = page.getByRole('listbox', { name: 'Insert' });
	await page.keyboard.type('/head');
	await expect(blocks.getByRole('option').first()).toContainText('Heading');
	await noSideways(page);
	await page.keyboard.press('Enter');
	await page.keyboard.type('Part one');
	await expect(body.locator('h2')).toHaveText('Part one');
	await page.keyboard.press('Enter');
	await page.keyboard.type('Either/or stays as it is.');
	await expect(blocks).toBeHidden();
	await page.keyboard.press('Enter');

	await page.getByRole('button', { name: 'Insert', exact: true }).click();
	await blocks.getByRole('option', { name: /Table/ }).click();
	await page.keyboard.type('Name');
	await page.keyboard.press('Tab');
	await page.keyboard.type('Age');
	const table = page.getByRole('toolbar', { name: 'Table' });
	await table.getByRole('button', { name: 'Delete column' }).click();
	await table.getByRole('button', { name: 'Row below' }).click();
	await expect(body.locator('tr')).toHaveCount(4);
	await expect(body.locator('tr').first().locator('th')).toHaveCount(2);
	await noSideways(page);

	await page.keyboard.press('Control+End');
	await page.getByRole('button', { name: 'Insert', exact: true }).click();
	await blocks.getByRole('option', { name: /Picture/ }).click();
	const choosing = page.waitForEvent('filechooser');
	await page.getByRole('button', { name: 'Choose from this device' }).click();
	await (await choosing).setFiles({ name: 'one.png', mimeType: 'image/png', buffer: PIXEL });
	await expect(body.locator('figure:not(.uploading) img')).toHaveAttribute('src', 'https://pictures.test/one.webp');
	await body.locator('figure input').fill('A pixel');

	const menu = async (name: string) => {
		await page.getByRole('button', { name: 'More', exact: true }).click();
		await page.locator('#writer-menu').getByRole('button', { name }).click();
	};
	await expect(page.locator('.status')).toHaveText('Saved');
	await menu('Edit as markdown');
	const raw = page.getByLabel('Markdown', { exact: true });
	await expect(raw).toHaveValue(/## Part one\n\nEither\/or stays as it is\.\n\n\| Name/);
	await expect(raw).toHaveValue(/!\[\]\(https:\/\/pictures\.test\/one\.webp "A pixel"\)/);
	await raw.fill('Plain **words** here.\n\n- one');
	await noSideways(page);
	await menu('Back to the page');
	await expect(body.locator('strong')).toHaveText('words');
	await expect(body.locator('li')).toHaveText('one');
	await expect(page.locator('.status')).toHaveText('Saved');

	await menu('Earlier versions');
	const versions = page.getByRole('dialog');
	await versions.locator('li button').first().click();
	await expect(versions.locator('h2, .prose').first()).toBeVisible();
	await versions.getByRole('button', { name: 'Bring this back' }).click();
	await expect(body.locator('strong')).toHaveCount(0);
	await page.getByRole('button', { name: 'Undo', exact: true }).last().click();
	await expect(body.locator('strong')).toHaveText('words');

	await page.locator('input[type=file][accept*=".md"]').setInputFiles({ name: 'notes.md', mimeType: 'text/markdown', buffer: Buffer.from('## From a file\n\nMore.') });
	await expect(body.locator('h2')).toHaveText('From a file');
	await expect(body.locator('strong')).toHaveText('words');
	await noSideways(page);
});

test('a selection offers formatting, and a link says where it goes', async ({ page }, info) => {
	test.skip(info.project.name === 'phone', 'phones have the toolbar at hand');
	await signUp(page, newName('selector'));
	await page.getByRole('button', { name: 'Not now' }).click();
	await page.goto('/write/new');
	await page.locator('.ProseMirror').click();
	await page.keyboard.type('Some words');
	await page.keyboard.press('Control+Shift+ArrowLeft');
	const bar = page.getByRole('toolbar', { name: 'Format the selection' });
	await expect(bar).toBeVisible();
	await expect(page.locator('.words')).toHaveText('1 of 2 words');
	await bar.getByRole('button', { name: 'Link' }).click();
	await page.getByRole('dialog').getByRole('textbox').first().fill('example.com');
	await page.getByRole('dialog').getByRole('textbox').first().press('Enter');
	await expect(page.locator('.ProseMirror a')).toHaveText('words');
	// The words are still selected once the sheet has gone.
	await expect.poll(() => page.evaluate(() => document.activeElement?.className.includes('ProseMirror') && getSelection()?.toString())).toBe('words');
	await page.locator('.ProseMirror').press('ArrowRight');
	await page.locator('.ProseMirror').press('ArrowLeft');
	await expect(page.getByRole('link', { name: /example\.com/ }).last()).toBeVisible();
});
