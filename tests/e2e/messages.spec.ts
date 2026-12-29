import type { Browser, Page } from '@playwright/test';
import { expect, newName, signIn, signUp, test } from './support';

/** Somebody else, in a browser of their own. */
async function other(browser: Browser, name: string): Promise<Page> {
	const page = await (await browser.newContext()).newPage();
	await signUp(page, name);
	await page.keyboard.press('Escape');
	return page;
}
const field = (page: Page) => page.getByRole('textbox', { name: 'Message', exact: true });
/** With the button, since on a phone Enter begins a new line. */
async function say(page: Page, words: string): Promise<void> {
	await field(page).fill(words);
	await page.getByRole('button', { name: 'Send', exact: true }).click();
}

test('a reader writes to another, who accepts and answers with an essay', async ({ page, browser }) => {
	const [me, them] = [newName('moore'), newName('ramsey')];
	const theirs = await other(browser, them);
	await signUp(page, me);
	await page.keyboard.press('Escape');

	await page.goto(`/@${them}`);
	await page.getByRole('button', { name: `Message @${them}` }).click();
	await say(page, 'Have you read the whole of it?');
	const said = page.locator('.message', { hasText: 'Have you read the whole of it?' });
	await expect(said).toBeVisible();

	// They do not know each other, so it is a request first.
	await theirs.goto('/messages');
	await theirs.getByRole('link', { name: new RegExp(`@${me}`) }).click();
	await expect(theirs.locator('.message', { hasText: 'Have you read' })).toBeVisible();
	await expect(field(theirs)).toHaveCount(0);
	await theirs.getByRole('button', { name: 'Accept' }).click();
	await theirs.getByRole('button', { name: 'Attach a book, essay, review or list' }).click();
	await theirs.getByRole('tab', { name: 'Essays' }).click();
	await theirs.getByRole('searchbox', { name: 'Search essays' }).fill('limits');
	await theirs.getByRole('dialog').getByRole('button', { name: /^On the limits of language/ }).click();
	// What was chosen is there, and one can go on typing.
	await expect(theirs.getByRole('dialog')).toHaveCount(0);
	await expect(theirs.getByRole('list', { name: 'Attached' })).toContainText('On the limits of language');
	if (!test.info().project.use.isMobile) await expect(field(theirs)).toBeFocused();
	await say(theirs, 'Start with this one.');

	// It comes by itself, and leads to the essay.
	const answer = page.locator('.message', { hasText: 'Start with this one.' });
	await expect(answer).toBeVisible({ timeout: 15_000 });
	await answer.getByRole('link', { name: /On the limits of language/ }).click();
	await expect(page).toHaveURL('/@ada/on-the-limits-of-language');
	await theirs.context().close();
});

test('a card stays inside the conversation, and so do the words with it', async ({ page, browser }) => {
	const [me, them] = [newName('carnap'), newName('neurath')];
	const theirs = await other(browser, them);
	await signUp(page, me);
	await page.keyboard.press('Escape');
	await page.goto(`/@${them}`);
	await page.getByRole('button', { name: `Message @${them}` }).click();
	await say(page, `Nice essay ${new URL('/@ada/on-the-limits-of-language', page.url())}`);
	const message = page.locator('.message', { hasText: 'Nice essay' });
	await expect(message.locator('.thing')).toContainText('On the limits of language');
	const row = (await message.boundingBox())!;
	for (const part of ['.thing', '.bubble']) {
		const box = (await message.locator(part).boundingBox())!;
		expect(Math.abs(box.x + box.width - row.x - row.width), part).toBeLessThan(1);
		expect(box.x, part).toBeGreaterThan(row.x);
	}

	// What was unsent leaves nothing behind, on either side.
	await theirs.goto('/messages');
	await theirs.getByRole('link', { name: new RegExp(`@${me}`) }).click();
	await theirs.getByRole('button', { name: 'Accept' }).click();
	await expect(page.locator('.state')).toHaveText(/Sent|Seen/, { timeout: 15_000 });
	await say(page, 'Never mind');
	const second = page.locator('.message', { hasText: 'Never mind' });
	await expect(page.locator('.state')).toHaveText(/Sent|Seen/);
	if (test.info().project.use.isMobile) await second.locator('.stack').dispatchEvent('pointerdown', { pointerType: 'touch' });
	else {
		await second.hover();
		await second.getByRole('button', { name: 'More' }).click();
	}
	await page.getByRole('button', { name: 'Unsend', exact: true }).click();
	await page.getByRole('dialog').getByRole('button', { name: 'Unsend' }).click();
	await expect(second).toHaveCount(0);
	await expect(theirs.locator('.message', { hasText: 'Never mind' })).toHaveCount(0, { timeout: 15_000 });
	await expect(theirs.locator('.message', { hasText: 'Nice essay' })).toBeVisible();

	// Tapped twice on a phone, and a heart beside it elsewhere.
	const liked = theirs.locator('.message', { hasText: 'Nice essay' });
	if (test.info().project.use.isMobile) {
		await liked.locator('.bubble').tap();
		await liked.locator('.bubble').tap();
	} else {
		await liked.hover();
		await liked.getByRole('button', { name: 'Like', exact: true }).click();
	}
	await expect(liked.getByRole('button', { name: 'Liked by you' })).toBeVisible();
	await expect(message.getByRole('button', { name: `Liked by @${them}` })).toBeVisible({ timeout: 15_000 });
	await theirs.context().close();
});

test('what is sent lies on its own paper, and several things stand side by side', async ({ page }) => {
	await signIn(page, 'ada');
	await page.goto('/messages');
	await page.getByRole('link', { name: /Reading group/ }).click();
	const books = page.locator('.message', { hasText: 'Pick one of these.' }).locator('.thing');
	await expect(books).toHaveCount(4);
	await books.first().scrollIntoViewIfNeeded();
	const [first, second, third] = await Promise.all([0, 1, 2].map(async (i) => (await books.nth(i).boundingBox())!));
	expect(second.y).toBe(first.y);
	expect(second.x).toBeGreaterThan(first.x + first.width - 1);
	expect(third.y).toBeGreaterThan(first.y + first.height - 1);
	const list = page.locator('.sent.list').first();
	await expect(list.locator('.cover')).toHaveCount(4);
	await expect(list).toContainText('4 books');
	await list.getByRole('link').click();
	await expect(page).toHaveURL('/@ada/list/ladders-to-throw-away');
});

test('a group, a reply in it, and leaving', async ({ page, browser }) => {
	const [me, them] = [newName('schlick'), newName('waismann')];
	const theirs = await other(browser, them);
	await signUp(page, me);
	await page.keyboard.press('Escape');
	await page.goto('/messages');
	await page.getByRole('button', { name: 'New message' }).click();
	const dialog = page.getByRole('dialog', { name: 'New message' });
	for (const name of [them, 'gottlob']) {
		await dialog.getByRole('searchbox', { name: 'Find a reader' }).fill(name);
		await dialog.locator('button.person', { hasText: `@${name}` }).click();
	}
	await dialog.getByLabel('Name of the group').fill('The circle');
	await dialog.getByRole('button', { name: 'Start a group of 3' }).click();
	await expect(page.getByRole('region', { name: 'Conversation with The circle' })).toBeVisible();
	await say(page, 'Thursday, as ever');
	const first = page.locator('.message', { hasText: 'Thursday, as ever' });
	// Held for a moment on a phone, where there is nothing to hover with.
	if (test.info().project.use.isMobile) await first.locator('.stack').dispatchEvent('pointerdown', { pointerType: 'touch' });
	else await first.hover();
	await page.getByRole('button', { name: 'Reply', exact: true }).last().click();
	await say(page, 'Six o’clock');
	await expect(page.locator('.message', { hasText: 'Six o’clock' }).getByRole('button', { name: /You Thursday, as ever/ })).toBeVisible();

	await page.getByRole('button', { name: 'About this conversation' }).click();
	await page.getByRole('button', { name: /Leave the group/ }).click();
	await page.getByRole('dialog', { name: 'Leave this group?' }).getByRole('button', { name: 'Leave' }).click();
	await expect(page.getByText('No messages yet')).toBeVisible();
	await theirs.context().close();
});

test('who can write is up to the reader', async ({ page, browser }) => {
	const [me, them] = [newName('tarski'), newName('lesniewski')];
	const theirs = await other(browser, them);
	await theirs.goto('/settings#privacy');
	const saved = theirs.waitForResponse('**/rpc/set_message_policy');
	await theirs.getByRole('radiogroup', { name: 'Who can write to you' }).getByRole('radio', { name: 'Nobody' }).click();
	await saved;
	await signUp(page, me);
	await page.keyboard.press('Escape');
	await page.goto('/messages');
	await page.getByRole('button', { name: 'New message' }).click();
	const dialog = page.getByRole('dialog', { name: 'New message' });
	await dialog.getByRole('searchbox', { name: 'Find a reader' }).fill(them);
	await dialog.locator('button.person', { hasText: `@${them}` }).click();
	await dialog.getByRole('button', { name: 'Write' }).click();
	await expect(dialog.getByRole('alert')).toBeVisible();
	await theirs.context().close();
});

test('an essay names a reader and refers to another essay', async ({ page, browser }) => {
	await signIn(page, 'bertrand');
	await page.goto('/write/new');
	const essay = page.getByRole('textbox', { name: 'Essay', exact: true });
	const title = newName('On denoting ');
	await page.getByRole('textbox', { name: 'Title' }).fill(title);
	await essay.click();
	await page.keyboard.type('I owe this to @ad');
	await page.getByRole('option', { name: /@ada/ }).click();
	await page.keyboard.press('Enter');
	await page.keyboard.type('/ref');
	await page.getByRole('option', { name: /Reference/ }).click();
	await page.getByRole('tab', { name: 'Essays' }).click();
	await page.getByRole('dialog').getByRole('searchbox').fill('limits');
	await page.getByRole('dialog').getByRole('button', { name: /^On the limits of language/ }).click();
	await expect(page.getByRole('dialog')).toHaveCount(0);
	await expect(essay.locator('.link-card')).toContainText('On the limits of language');
	await page.getByRole('button', { name: 'Publish' }).first().click();
	const publish = page.getByRole('dialog').getByRole('button', { name: /^Publish/ });
	if (await publish.count()) await publish.last().click();

	// She is told, once for the name.
	const ada = await (await browser.newContext()).newPage();
	await signIn(ada, 'ada');
	await expect.poll(async () => {
		await ada.goto('/notifications');
		await ada.getByRole('heading', { level: 1 }).waitFor();
		return ada.getByRole('main').getByText(title).count();
	}, { timeout: 20_000 }).toBeGreaterThan(0);
	await ada.context().close();
});
