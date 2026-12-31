import { readFile } from 'node:fs/promises';
import { unzipSync, strFromU8 } from 'fflate';
import { expect, join, newName, noSideways, notNow, signIn, signOut, signUp, test } from './support';

test('join, keep a recovery code, lose the password, get back in', async ({ page }) => {
	const name = newName('reader');
	await signUp(page, name);
	await page.getByRole('button', { name: 'Show my code' }).click();
	const code = (await page.locator('dialog output').innerText()).trim();
	expect(code).toMatch(/^T[0-9A-F]{3}(-[0-9A-F]{4}){7}$/);
	await page.getByRole('button', { name: 'I have saved it' }).click();
	await signOut(page);

	await page.goto('/settings');
	await page.getByRole('button', { name: 'Forgot your password?' }).click();
	await page.getByLabel('Username').fill(name);
	await page.getByLabel('Recovery code').fill('T000-0000');
	await page.getByLabel('New password').fill('a new password');
	await page.getByRole('button', { name: 'Set new password' }).click();
	await expect(page.getByRole('alert')).toContainText('do not match');
	await page.getByLabel('Recovery code').fill(code.toLowerCase());
	await page.getByRole('button', { name: 'Set new password' }).click();
	// The old code is spent, so a new one is offered.
	await expect(page.getByRole('dialog', { name: 'Recovery code' })).toBeVisible();
	await page.getByRole('button', { name: 'Not now' }).click();
	await signOut(page);
	await signIn(page, name, 'a new password');
});

test('the welcome sets up a profile, a goal, company and a way back in', async ({ page }) => {
	// In December the goal is left out: a goal for a year that is over is no goal.
	const year = new Date().getFullYear();
	await page.clock.setFixedTime(new Date(`${year}-01-10T10:00:00Z`));
	const name = newName('guest');
	await join(page, name);
	const welcome = page.getByRole('dialog', { name: 'Welcome' });
	const next = welcome.getByRole('button', { name: 'Continue' });
	await expect(welcome.getByRole('heading', { name: `Welcome, @${name}` })).toBeFocused();
	await welcome.getByRole('button', { name: 'Another pattern' }).click();
	// The one before is not lost: it can be had back, and then the new one is.
	await welcome.getByRole('button', { name: 'Go back to earlier pattern 1' }).click();
	await expect(welcome.getByRole('button', { name: /^Go back to earlier pattern/ })).toHaveCount(1);
	await welcome.getByLabel('A line about you').fill('Reads on trains.');
	await noSideways(page);
	await next.click();
	await expect(welcome.getByRole('heading', { name: 'Four books you love' })).toBeVisible();
	const chosen = welcome.getByRole('button', { name: /^Remove / });
	await welcome.getByRole('button', { name: /^Choose / }).first().click();
	await expect(chosen).toHaveCount(1);
	const title = (await chosen.getAttribute('aria-label'))!.replace('Remove ', '');
	await welcome.getByRole('button', { name: /^Choose / }).first().click();
	await expect(chosen).toHaveCount(2);
	await chosen.last().click();
	await expect(chosen).toHaveCount(1);
	await next.click();
	await welcome.getByRole('button', { name: 'One more' }).click();
	await next.click();
	await welcome.getByRole('button', { name: /^Follow/ }).first().click();
	await expect(welcome.getByRole('button', { name: /^(Following|Unfollow)/ })).toHaveCount(1);
	await next.click();
	await welcome.getByRole('button', { name: 'Show my code' }).click();
	await expect(welcome.locator('output')).toHaveText(/^T[0-9A-F]{3}(-[0-9A-F]{4}){7}$/);
	await welcome.getByRole('button', { name: 'Start reading' }).click();
	await expect(welcome).toHaveCount(0);
	await expect(page).toHaveURL('/');

	await page.goto(`/@${name}`);
	await expect(page.getByText('Reads on trains.')).toBeVisible();
	await expect(page.locator(`.cover[data-title="${title}"]`).first()).toBeVisible();
	await expect(page.getByRole('progressbar', { name: 'Reading goal' })).toHaveAttribute('aria-valuemax', '13');
	await expect(page.getByRole('main').getByText(/^\s*1\s*following/)).toBeVisible();
});

test('signing in goes on with what was left out, and loses nothing over it', async ({ page }) => {
	await page.clock.setFixedTime(new Date(`${new Date().getFullYear()}-01-10T10:00:00Z`));
	const name = newName('later');
	await signUp(page, name);
	await page.getByRole('button', { name: 'Show my code' }).click();
	await page.getByRole('button', { name: 'I have saved it' }).click();
	await expect(page.getByRole('dialog')).toHaveCount(0);
	await page.getByLabel('Bio').fill('Mostly footnotes.');
	await page.getByLabel('Link', { exact: true }).fill('example.com/me');
	await page.getByRole('button', { name: 'Save profile' }).click();
	await expect(page.getByText('Profile saved', { exact: true })).toBeVisible();
	await signOut(page);

	await page.goto('/settings');
	await page.getByLabel('Username').fill(name);
	await page.getByLabel('Password', { exact: true }).fill('password1');
	await page.locator('main form').getByRole('button', { name: 'Sign in' }).click();
	const welcome = page.getByRole('dialog', { name: 'Welcome' });
	const next = welcome.getByRole('button', { name: 'Continue' });
	await expect(welcome.getByRole('heading', { name: `Welcome back, @${name}` })).toBeVisible();
	await expect(welcome.getByLabel('A line about you')).toHaveValue('Mostly footnotes.');
	// The code is there already, so it is not among them.
	await expect(welcome.getByRole('img', { name: 'Step 1 of 4' })).toBeVisible();
	await next.click();
	await welcome.getByRole('button', { name: /^Choose / }).first().click();
	await next.click();
	await expect(welcome.getByRole('heading', { name: /^A goal for/ })).toBeVisible();
	await next.click();
	await welcome.getByRole('button', { name: 'Finish' }).click();
	await expect(page.getByRole('dialog')).toHaveCount(0);
	await page.goto(`/@${name}`);
	await expect(page.getByText('Mostly footnotes.')).toBeVisible();
	await expect(page.getByRole('link', { name: 'example.com/me' })).toBeVisible();
});

test('nobody is offered a way in that is not a username and a password', async ({ page }) => {
	await page.goto('/settings');
	await expect(page.getByLabel('Username')).toBeVisible();
	await expect(page.getByText(/google|continue with|email/i)).toHaveCount(0);
});

test('profile details show on the profile', async ({ page }) => {
	const name = newName('writer');
	await page.route('**/api/books/search?*', (route) =>
		route.fulfill({ json: { total: 1, page: 1, hasMore: false, items: [{ olid: 'OL1410380W', title: 'Philosophical Investigations', author: 'Ludwig Wittgenstein', coverI: null, year: 1953, editions: 1 }] } })
	);
	await signUp(page, name);
	await page.getByRole('button', { name: 'Not now' }).click();
	// The page behind a sheet cannot be typed in until the sheet lets go of it, a frame later.
	await expect(page.getByRole('dialog')).toHaveCount(0);
	await page.getByLabel('Bio').fill('Mostly footnotes.');
	await page.getByLabel('Link', { exact: true }).fill('javascript:alert(1)');
	await page.getByRole('button', { name: 'Save profile' }).click();
	await expect(page.getByRole('alert')).toContainText('not a web address');
	await page.getByLabel('Link', { exact: true }).fill('example.com/me');
	await page.getByRole('button', { name: 'Add a favourite book' }).click();
	await page.getByLabel('Title or author').fill('philos');
	await page.getByRole('button', { name: /Philosophical Investigations/ }).click();
	await page.getByRole('button', { name: 'Save profile' }).click();
	await expect(page.getByText('Profile saved', { exact: true })).toBeVisible();
	await noSideways(page);

	await page.goto(`/@${name}`);
	await expect(page.getByText('Mostly footnotes.')).toBeVisible();
	await expect(page.getByRole('link', { name: 'example.com/me' })).toHaveAttribute('rel', /nofollow/);
	await expect(page.getByRole('link', { name: 'Philosophical Investigations' })).toBeVisible();
});

test('the export holds drafts, diary and shelf', async ({ page }) => {
	await signIn(page, 'ada');
	const waiting = page.waitForEvent('download');
	await page.getByRole('button', { name: 'Download', exact: true }).click();
	const file = await waiting;
	const files = unzipSync(await readFile(await file.path()));
	expect(Object.keys(files)).toEqual(expect.arrayContaining(['everything.json', 'diary.csv', 'shelf.csv', 'drafts/an-unfinished-thought.md', 'essays/on-the-limits-of-language.md']));
	expect(strFromU8(files['diary.csv'])).toContain('Philosophical Investigations');
});

test('deleting an account removes it', async ({ page }) => {
	const name = newName('gone');
	await signUp(page, name);
	await page.getByRole('button', { name: 'Not now' }).click();
	await expect(page.getByRole('dialog')).toHaveCount(0);
	await page.getByRole('button', { name: 'Delete account' }).click();
	await page.getByRole('dialog').getByRole('textbox').fill(name);
	await page.getByRole('button', { name: 'Delete everything' }).click();
	await expect(page).toHaveURL('/');
	expect((await page.goto(`/@${name}`))!.status()).toBe(404);
});

test('the form looks away from a password, and knows a name with or without its @', async ({ page }) => {
	await page.goto('/diary');
	const [name, password] = [page.getByLabel('Username'), page.getByLabel('Password', { exact: true })];
	const onlooker = page.locator('.onlooker');
	await name.fill('@ada');
	await expect(name).toHaveValue('ada');
	await expect(onlooker).toHaveText('@ada');
	await expect(onlooker.locator('circle')).toHaveCount(1);
	await password.fill('passwor');
	await expect(onlooker.locator('circle')).toHaveCount(0);
	await page.getByRole('button', { name: 'Show password' }).click();
	await password.press('End');
	await expect(onlooker.locator('circle')).toHaveCount(1);
	await page.getByRole('tab', { name: 'Create account' }).click();
	await expect(page.getByText('@ada is not available.')).toBeVisible();
	await page.getByRole('tab', { name: 'Sign in' }).click();
	await password.fill('password');
	await password.press('Enter');
	await notNow(page);
	await expect(page.getByRole('heading', { name: 'Diary', level: 1 })).toBeVisible();
	await noSideways(page);
});

test('the welcome is there at once for somebody who wants no movement', async ({ page }) => {
	await page.emulateMedia({ reducedMotion: 'reduce' });
	await join(page, newName('calm'));
	const welcome = page.getByRole('dialog', { name: 'Welcome' });
	await expect(welcome.getByRole('heading', { name: /^Welcome/ })).toBeVisible({ timeout: 1000 });
	await expect(welcome.locator('.gathering')).not.toHaveClass(/over/);
	await noSideways(page);
});

test('a late availability check cannot block sign-in, and recovery fields clear on exit', async ({ page }) => {
	await page.goto('/settings');
	let release!: () => void;
	const held = new Promise<void>((resolve) => { release = resolve; });
	const check = '**/rpc/is_username_available';
	await page.route(check, async (route) => {
		await held;
		await route.fulfill({ json: false, headers: { 'access-control-allow-origin': '*' } });
	});
	await page.getByRole('tab', { name: 'Create account' }).click();
	const request = page.waitForRequest(check);
	await page.getByLabel('Username').fill(newName('late'));
	await request;
	const response = page.waitForResponse(check);
	try {
		await page.getByRole('tab', { name: 'Sign in' }).click();
	} finally {
		release();
	}
	await (await response).finished();
	await page.getByLabel('Password', { exact: true }).fill('example');
	await expect(page.locator('main form').getByRole('button', { name: 'Sign in' })).toBeEnabled();
	await page.getByRole('button', { name: 'Forgot your password?' }).click();
	await expect(page.getByLabel('New password')).toHaveValue('');
	await page.getByLabel('Recovery code').fill('T000-1234');
	await page.getByRole('button', { name: 'Back to signing in' }).click();
	await page.getByRole('button', { name: 'Forgot your password?' }).click();
	await expect(page.getByLabel('Recovery code')).toHaveValue('');
});
