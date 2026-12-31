import { expect, newName, noSideways, signIn, signUp, test } from './support';

const books = [
	{ olid: 'OL1410380W', title: 'Philosophical Investigations', author: 'Ludwig Wittgenstein', coverI: null, year: 1953, editions: 1 },
	{ olid: 'OL77609W', title: 'Being and Time', author: 'Martin Heidegger', coverI: null, year: 1927, editions: 1 }
];

test.beforeEach(async ({ page }) => {
	await page.route('**/api/books/search?*', (route) => {
		const q = new URL(route.request().url()).searchParams.get('q') ?? '';
		const items = books.filter((b) => q.includes(b.title.toLowerCase().slice(0, 5)));
		return route.fulfill({ json: { total: items.length, page: 1, hasMore: false, items } });
	});
});

test('keep track of a book, page by page, and finish it', async ({ page }) => {
	await signUp(page, newName('pages'));
	await page.getByRole('button', { name: 'Not now' }).click();
	await page.goto('/');
	await page.getByRole('button', { name: 'Create' }).click();
	await page.getByRole('button', { name: /start/i }).click();
	await page.getByLabel('Title or author').fill('being and time');
	await page.getByRole('button', { name: /Being and Time/ }).click();
	const form = page.locator('dialog[open] [data-form="log-form"]');
	await form.getByLabel('On page').fill('40');
	await form.getByLabel('Pages in the book').fill('800');
	await page.getByRole('button', { name: 'Save', exact: true }).click();
	await expect(page.getByText('Saved to your diary')).toBeVisible();
	await page.goto('/diary');
	const track = page.getByRole('progressbar', { name: 'How far you are' }).first();
	await expect(track).toHaveAttribute('aria-valuenow', '5');
	await page.getByRole('button', { name: 'Update page' }).first().click();
	await page.getByLabel('Page', { exact: true }).fill('400');
	await page.getByRole('main').getByRole('button', { name: 'Save', exact: true }).click();
	await expect(track).toHaveAttribute('aria-valuenow', '50');
	await noSideways(page);
	await page.getByRole('button', { name: 'Update page' }).first().click();
	await page.getByLabel('Pages in the book').fill('810');
	await page.getByLabel('Page', { exact: true }).fill('810');
	await page.getByRole('main').getByRole('button', { name: 'Save', exact: true }).click();
	await page.locator('dialog[open] [data-form="log-form"]').getByText('Still reading', { exact: true }).click();
	await expect(page.locator('dialog[open] [data-form="log-form"]').getByLabel('Pages in the book')).toHaveValue('810');
	await page.getByRole('dialog').getByRole('button', { name: 'Close' }).first().click();
	await page.getByRole('button', { name: 'I finished it' }).first().click();
	await page.getByRole('button', { name: 'Save', exact: true }).click();
	await expect(page.getByRole('button', { name: 'I finished it' })).toHaveCount(0);
});

test('find a book from the books page', async ({ page }) => {
	await page.goto('/books');
	await page.waitForLoadState('networkidle');
	const form = page.getByRole('search', { name: 'Find a book' });
	const box = form.getByRole('searchbox');
	const found = form.getByRole('link', { name: /Being and Time/ });
	await box.fill('being');
	await expect(found).toBeVisible();
	await noSideways(page);
	await box.press('Escape');
	await expect(found).toHaveCount(0);
	await expect(box).toHaveValue('being');

	await box.fill('nothing like it');
	await expect(form.getByText('Nothing found.')).toBeVisible();
	await form.getByRole('button', { name: 'Clear' }).click();
	await expect(box).toBeFocused();

	// Logging from the list needs an account; Enter opens the first book.
	await box.fill('being');
	await form.getByRole('button', { name: 'Log Being and Time' }).click();
	await expect(page.getByRole('dialog')).toContainText('Sign in to log this book');
	await page.keyboard.press('Escape');
	await expect(page.getByRole('dialog')).toHaveCount(0);
	await box.fill('philos');
	await expect(form.getByRole('link', { name: /Philosophical Investigations/ })).toBeVisible();
	await box.press('Enter');
	await expect(page).toHaveURL('/book/OL1410380W');

	await page.goto('/books');
	await page.waitForLoadState('networkidle');
	await box.fill('being');
	await form.getByRole('link', { name: 'All results' }).click();
	await expect(page).toHaveURL('/search?q=being');
});

test('make a list, put it in order, share it', async ({ page }) => {
	const name = newName('lister');
	await signUp(page, name);
	await page.getByRole('button', { name: 'Not now' }).click();
	await page.goto('/lists/new');
	await page.getByLabel('Title', { exact: true }).fill('Long winters');
	await page.getByRole('button', { name: 'Add books' }).click();
	const sheet = page.getByRole('dialog', { name: 'Add books' });
	for (const { title } of books) {
		await sheet.getByLabel('Title or author').fill(title);
		await sheet.getByRole('button', { name: new RegExp(title) }).click();
	}
	await sheet.getByRole('button', { name: 'Done' }).click();
	await page.getByRole('button', { name: 'Move Being and Time up' }).click();
	await noSideways(page);
	let release!: () => void;
	const held = new Promise<void>(resolve => { release = resolve; });
	await page.route('**/rpc/save_list', async route => {
		await held;
		await route.continue();
	});
	try {
		await page.getByRole('button', { name: 'Save', exact: true }).click();
		await expect(page.locator('[data-form="list-form"]')).toHaveAttribute('inert', '');
		await expect(page.locator('main ol').first()).toHaveAttribute('inert', '');
	} finally { release(); }
	await expect(page.getByRole('button', { name: 'Save', exact: true })).toHaveCount(0);
	await page.goto(`/@${name}/list/long-winters`);
	await expect(page.getByRole('heading', { name: 'Long winters' })).toBeVisible();
	await expect(page.getByRole('main')).toContainText(/Being and Time[\s\S]*Philosophical Investigations/);
	await noSideways(page);
});

test('save an essay and find it again', async ({ page }) => {
	await signUp(page, newName('saver'));
	await page.getByRole('button', { name: 'Not now' }).click();
	await page.goto('/@ada/on-the-limits-of-language');
	await page.getByRole('main').getByRole('button', { name: 'More', exact: true }).click();
	const sheet = page.getByRole('dialog', { name: 'On the limits of language' });
	await sheet.getByRole('button', { name: 'Save for later' }).click();
	await expect(sheet.getByRole('button', { name: 'Saved' })).toHaveAttribute('aria-pressed', 'true');
	await sheet.getByRole('button', { name: 'Close' }).click();
	await expect(page.getByRole('link', { name: 'philosophy' })).toBeVisible();
	await page.goto('/saved');
	await expect(page.getByRole('link', { name: 'On the limits of language' })).toBeVisible();
	await noSideways(page);
});

test('quick search opens from the keyboard', async ({ page }) => {
	await page.goto('/');
	await page.waitForLoadState('networkidle');
	await page.keyboard.press('Control+k');
	await page.getByLabel('Search everything').fill('being and time');
	await expect(page.getByRole('button', { name: /Martin Heidegger/ })).toBeVisible();
	await page.keyboard.press('Escape');
	await expect(page.getByLabel('Search everything')).toBeHidden();
});

test('a review that gives the ending away is covered until asked', async ({ page }) => {
	await page.goto('/@gottlob/book/OL608737W');
	await expect(page.getByText('Russell writes him')).toBeHidden();
	await page.getByRole('main').getByRole('button', { name: /show|spoiler|read/i }).first().click();
	await expect(page.getByText('Russell writes him')).toBeVisible();
});

test('bring a library over from Goodreads', async ({ page }) => {
	await signUp(page, newName('mover'));
	await page.getByRole('button', { name: 'Not now' }).click();
	const csv = [
		'Title,Author,ISBN,ISBN13,My Rating,Date Read,Date Added,Exclusive Shelf,My Review,Read Count',
		'"Philosophical Investigations (Blackwell, #1)",Ludwig Wittgenstein,"=""""","=""""",5,2024/03/02,2024/01/01,read,"Perfect.<br/>Again.",1',
		'Being and Time,Martin Heidegger,"=""""","=""""",0,,2024/01/01,to-read,,0',
		'Nowhere to be found,Nobody,"=""""","=""""",0,,2024/01/01,to-read,,0'
	].join('\n');
	await page.getByLabel('Library file').setInputFiles({ name: 'goodreads.csv', mimeType: 'text/csv', buffer: Buffer.from(csv) });
	await expect(page.getByText('3 books from Goodreads')).toBeVisible();
	await page.getByRole('button', { name: 'Import', exact: true }).click();
	await expect(page.getByText('1 book added to your diary, 1 to your shelf.')).toBeVisible();
	await page.getByText('1 book could not be found').click();
	await expect(page.getByRole('link', { name: 'Nowhere to be found' })).toBeVisible();
	await noSideways(page);
	await page.getByRole('link', { name: 'Open your diary' }).click();
	await expect(page.getByRole('main').getByRole('button', { name: /Philosophical Investigations/ }).first()).toBeVisible();
});

test('the pages of somebody with books fit', async ({ page }) => {
	await signIn(page, 'ada');
	for (const path of ['/shelf', '/diary', '/lists', '/saved', '/lists/ladders-to-throw-away/edit', '/', '/@ada']) {
		await page.goto(path);
		await page.waitForLoadState('networkidle');
		await noSideways(page);
	}
});

test('stopping an import does not submit the partially prepared next batch', async ({ page }) => {
	await signUp(page, newName('stop'));
	await page.getByRole('button', { name: 'Not now' }).click();
	const csv = ['Title,Open Library ID', 'One,OL1W', 'Two,OL2W', 'Three,OL3W', 'Being and Time,'].join('\n');
	let calls = 0;
	let release!: () => void;
	const held = new Promise<void>(resolve => { release = resolve; });
	await page.route('**/rpc/import_library', route => {
		calls++;
		return route.fulfill({ json: { ok: true, logs: 0, shelf: 4, skipped: 0 } });
	});
	await page.route('**/api/books/search?*', async route => {
		await held;
		await route.fulfill({ json: { items: [books[1]], page: 1, hasMore: false } });
	});
	await page.getByLabel('Library file').setInputFiles({ name: 'shelf.csv', mimeType: 'text/csv', buffer: Buffer.from(csv) });
	const search = page.waitForRequest('**/api/books/search?*');
	await page.getByRole('button', { name: 'Import', exact: true }).click();
	await search;
	try {
		await page.getByRole('button', { name: 'Stop', exact: true }).click();
	} finally { release(); }
	await expect(page.getByText(/Import stopped/)).toBeVisible();
	expect(calls).toBe(0);
});
