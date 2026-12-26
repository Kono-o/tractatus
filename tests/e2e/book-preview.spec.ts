import { expect, noSideways, test } from './support';

test('turn the cover, read a review and return to the book', async ({ page }) => {
	await page.goto('/book/OL98174W');
	await page.waitForLoadState('networkidle');
	const cover = page.getByRole('button', { name: /^Preview / });
	await cover.click();
	const preview = page.getByRole('dialog', { name: 'Book preview' });
	const active = preview.locator('.leaf:not([inert])');
	await expect(preview.getByRole('button', { name: 'Previous page' })).toBeDisabled();
	await active.getByRole('button', { name: /^Open / }).click();
	await expect(active.getByRole('region', { name: 'About the book' })).toBeVisible();
	await page.keyboard.press('ArrowRight');
	await expect(active.getByRole('region', { name: 'Reader review' })).toContainText('Shorter than I remembered');
	await page.keyboard.press('ArrowLeft');
	await preview.getByRole('button', { name: 'Previous page' }).click();
	await expect(active.getByRole('button', { name: /^Open / })).toBeVisible();
	await noSideways(page);
	await page.keyboard.press('Escape');
	await expect(cover).toBeFocused();
});

test('reduced motion keeps the preview usable and spoilers stay hidden', async ({ page }) => {
	await page.emulateMedia({ reducedMotion: 'reduce' });
	await page.goto('/book/OL608737W');
	await page.waitForLoadState('networkidle');
	await page.getByRole('button', { name: /^Preview / }).click();
	const preview = page.getByRole('dialog', { name: 'Book preview' });
	const next = preview.getByRole('button', { name: 'Next page' });
	await next.click();
	await expect(preview.locator('.turned')).toHaveCSS('transform', 'none');
	// Other tests review this book too, so read to the end however far that is.
	for (let turns = 0; turns < 6 && (await next.isEnabled()); turns++) await next.click();
	await expect(next).toBeDisabled();
	await expect(preview).not.toContainText('Russell writes him');
});
