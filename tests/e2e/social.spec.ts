import { expect, newName, noSideways, signIn, signUp, test } from './support';

const ESSAY = '/@ada/on-the-limits-of-language';

test('follow, like, comment, reply, and hear about it', async ({ page, browser }) => {
	const name = newName('fan');
	await signUp(page, name);
	await page.getByRole('button', { name: 'Not now' }).click();

	await page.goto('/?feed=following');
	await expect(page.getByText('Quiet in here')).toBeVisible();
	await page.goto(ESSAY);
	await page.getByRole('button', { name: 'Follow @ada' }).click();
	await expect(page.getByRole('button', { name: 'Following @ada' })).toBeVisible();

	const talk = page.getByRole('region', { name: 'Likes and comments' });
	const like = talk.getByRole('button', { name: 'Like', exact: true });
	const before = Number(await like.innerText());
	await like.click();
	await expect(like).toHaveAttribute('aria-pressed', 'true');
	await expect(like).toHaveText(String(before + 1));
	const words = `Climbed it twice, ${name}.`;
	await talk.getByLabel('What did you think?').fill(words);
	await talk.getByRole('button', { name: 'Comment', exact: true }).click();
	await expect(talk.getByText(words)).toBeVisible();
	await noSideways(page);
	await page.reload();
	await expect(like).toHaveAttribute('aria-pressed', 'true');
	await expect(talk.getByText(words)).toBeVisible();

	await page.goto('/?feed=following');
	await expect(page.getByRole('link', { name: 'On the limits of language' })).toBeVisible();

	const context = await browser.newContext({ serviceWorkers: 'block' });
	const ada = await context.newPage();
	await signIn(ada, 'ada');
	await ada.getByRole('link', { name: /Notifications, \d+ new/ }).click();
	await expect(ada.getByRole('link', { name: `@${name} started following you` })).toBeVisible();
	await ada.getByRole('link', { name: `@${name} commented on On the limits of language` }).click();
	await expect(ada).toHaveURL(new RegExp(`${ESSAY}#comment-`));
	await expect(ada.getByRole('link', { name: 'Notifications', exact: true })).toBeVisible();
	const theirs = ada.locator('.comment', { hasText: words });
	await theirs.getByRole('button', { name: 'Like this comment' }).click();
	await expect(theirs.getByRole('img', { name: 'Liked by @ada' })).toBeVisible();
	await theirs.getByRole('button', { name: 'More about this comment' }).click();
	await ada.getByRole('button', { name: 'Pin to the top' }).click();
	await expect(theirs.getByText('Pinned')).toBeVisible();
	await theirs.getByRole('button', { name: 'Reply' }).click();
	// What is pinned stands first, so there are other buttons after this one.
	const box = ada.getByLabel(`Reply to @${name}`);
	await box.fill(`And down again, ${name}?`);
	await ada.locator('form', { has: box }).getByRole('button', { name: 'Reply', exact: true }).click();
	await expect(ada.getByText(`And down again, ${name}?`)).toBeVisible();

	await page.goto('/notifications');
	await expect(page.getByRole('link', { name: '@ada replied to you on On the limits of language' })).toBeVisible();
	await expect(page.getByRole('link', { name: '@ada pinned your comment on On the limits of language' })).toBeVisible();
	await expect(page.getByRole('link', { name: '@ada liked your comment on On the limits of language' })).toBeVisible();
	await noSideways(page);

	// Deleting the parent leaves a place for the answer.
	await page.goto(ESSAY);
	const mine = page.locator('.comment', { hasText: words });
	await expect(mine.getByText('Pinned')).toBeVisible();
	await expect(mine.getByRole('img', { name: 'Liked by @ada' })).toBeVisible();
	await mine.getByRole('button', { name: 'More about this comment' }).click();
	await page.getByRole('button', { name: 'Delete', exact: true }).click();
	await page.getByRole('dialog').getByRole('button', { name: 'Delete' }).click();
	await expect(page.locator('.thread', { hasText: `And down again, ${name}?` }).getByText('This comment was deleted.')).toBeVisible();
	await expect(page.getByText(`And down again, ${name}?`)).toBeVisible();
	await context.close();
});

test('report and block', async ({ page }) => {
	await signUp(page, newName('quiet'));
	await page.getByRole('button', { name: 'Not now' }).click();
	await page.goto('/@bertrand');
	await page.getByRole('button', { name: 'More about @bertrand' }).click();
	await page.getByRole('button', { name: 'Report' }).click();
	await page.getByLabel('Spam or advertising').check();
	await page.getByRole('button', { name: 'Send report' }).click();
	await expect(page.getByText('Someone will look at it')).toBeVisible();

	await page.getByRole('button', { name: 'More about @bertrand' }).click();
	await page.getByRole('button', { name: 'Block @bertrand' }).click();
	await page.getByRole('dialog').getByRole('button', { name: 'Block' }).click();
	await expect(page.getByText('You blocked @bertrand')).toBeVisible();
	await page.goto('/');
	await expect(page.locator('main article').first()).toBeVisible();
	await expect(page.locator('main .rows').first().getByRole('link', { name: '@bertrand' })).toHaveCount(0);

	await page.goto('/settings');
	await page.getByRole('button', { name: 'Unblock' }).click();
	await expect(page.getByRole('button', { name: 'Unblock' })).toHaveCount(0);
});

test('a slow reply leaves the next draft in the box', async ({ page }) => {
	const name = newName('reply');
	await signUp(page, name);
	await page.getByRole('button', { name: 'Not now' }).click();
	await page.goto(ESSAY);
	const talk = page.getByRole('region', { name: 'Likes and comments' });
	const parent = 'Question from ' + name;
	await talk.getByLabel('What did you think?').fill(parent);
	await talk.getByRole('button', { name: 'Comment', exact: true }).click();
	const reply = talk.locator('.comment', { hasText: parent }).getByRole('button', { name: 'Reply' });
	await reply.click();
	const box = page.getByLabel('Reply to @' + name);
	await box.fill('First response');
	let release!: () => void;
	const held = new Promise<void>(resolve => { release = resolve; });
	await page.route('**/rpc/add_comment', async route => {
		await held;
		await route.continue();
	});
	try {
		await talk.locator('form', { has: box }).getByRole('button', { name: 'Reply' }).click();
		await box.fill('Second response');
	} finally { release(); }
	await expect(talk.getByText('First response', { exact: true })).toBeVisible();
	await expect(box).toHaveValue('Second response');
	await reply.click();
	await expect(box).toHaveValue('Second response');
});
