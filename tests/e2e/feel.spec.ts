import { expect, newName, signIn, signUp, test } from './support';

const ESSAY = '/@ada/on-the-limits-of-language';
/** Everything thrown over the page. */
const LOOSE = '.sparks, .flier';

test('a like throws a few hearts, and cleans up after itself', async ({ page }) => {
	await signUp(page, newName('warm'));
	await page.getByRole('button', { name: 'Not now' }).click();
	await page.goto(ESSAY);
	const like = page.getByRole('region', { name: 'Likes and comments' }).getByRole('button', { name: 'Like', exact: true });
	await like.click();
	const hearts = page.locator('.sparks svg');
	await expect(hearts).toHaveCount(7);
	// They were once drawn with no width at all.
	expect(await hearts.first().evaluate((svg) => (svg as SVGElement & HTMLElement).clientWidth)).toBeGreaterThan(5);
	await expect(page.locator(LOOSE)).toHaveCount(0);
	await like.click();
	await expect(like).toHaveAttribute('aria-pressed', 'false');
	await expect(page.locator(LOOSE)).toHaveCount(0);
});

test('a book is seen going to the shelf, and can be put back on it', async ({ page }) => {
	await signIn(page, 'gottlob');
	await page.goto('/book/OL1183657W');
	const button = page.locator('button.bookmark:visible').first();
	// It is gone again before a second look, so what flies past is written down.
	await page.evaluate(() => {
		const past = ((window as unknown as { past: number[] }).past = [] as number[]);
		new MutationObserver((all) => all.forEach(({ addedNodes }) => addedNodes.forEach((n) => (n as Element).classList?.contains('flier') && past.push((n as HTMLElement).clientWidth)))).observe(document.body, { childList: true, subtree: true });
	});
	// By its place, as a finger does it. Asked for by name it is scrolled to first, clear of the room kept for the bar, and the cover is gone.
	const { x, y, width, height } = (await button.boundingBox())!;
	await page.mouse.click(x + width / 2, y + height / 2);
	await expect.poll(() => page.evaluate(() => (window as unknown as { past: number[] }).past.length)).toBe(1);
	await expect(page.locator(LOOSE)).toHaveCount(0);
	await expect(button).toHaveText('On your shelf');
	await button.click();
	await expect(button).toHaveText('Want to read');
	await page.getByRole('button', { name: 'Undo' }).click();
	await expect(button).toHaveText('On your shelf');
	await button.click();
	await expect(button).toHaveText('Want to read');
});

test('nothing flies for someone who asked for less movement', async ({ page }) => {
	await page.emulateMedia({ reducedMotion: 'reduce' });
	await signUp(page, newName('still'));
	await page.getByRole('button', { name: 'Not now' }).click();
	await page.goto(ESSAY);
	await page.evaluate((loose) => {
		const seen = ((window as unknown as { seen: number }).seen = 0);
		new MutationObserver(() => document.querySelector(loose) && ((window as unknown as { seen: number }).seen = seen + 1)).observe(document.body, { childList: true, subtree: true });
	}, LOOSE);
	const like = page.getByRole('region', { name: 'Likes and comments' }).getByRole('button', { name: 'Like', exact: true });
	await like.click();
	await expect(like).toHaveAttribute('aria-pressed', 'true');
	expect(await page.evaluate(() => (window as unknown as { seen: number }).seen)).toBe(0);
});

test('the theme can be changed again before it has finished changing', async ({ page }) => {
	await page.goto('/');
	await page.waitForLoadState('networkidle');
	await page.evaluate(() => {
		const eye = document.querySelector<HTMLElement>('.logo button')!;
		eye.click();
		eye.click();
		eye.click();
	});
	await expect(page.locator('html')).not.toHaveClass(/revealing/);
	await expect(page.locator('html')).not.toHaveClass(/dark/);
	await expect(page.locator('meta[name="theme-color"]')).toHaveAttribute('content', '#fbfaf7');
});

test('what went wrong comes with a sign as well as a colour', async ({ page }) => {
	await page.goto('/settings');
	await page.getByLabel('Username').fill('ada');
	await page.getByLabel('Password', { exact: true }).fill('not this one');
	await page.locator('main form').getByRole('button', { name: 'Sign in' }).click();
	const alert = page.getByRole('alert');
	await expect(alert).toHaveText('Incorrect username or password.');
	await expect(alert.locator('svg')).toBeVisible();
});

test('it says when the connection goes, and stops when it is back', async ({ page, context }) => {
	await page.goto('/');
	await page.waitForLoadState('networkidle');
	await context.setOffline(true);
	await expect(page.getByText('You are offline')).toBeVisible();
	await context.setOffline(false);
	await expect(page.getByText('You are offline')).toHaveCount(0);
});
