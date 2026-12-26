import type { Page } from '@playwright/test';
import { expect, signIn, test } from './support';

test.beforeEach(({}, info) => test.skip(info.project.name !== 'phone', 'Only where there are fingers'));

async function pull(page: Page, far: number): Promise<void> {
	const cdp = await page.context().newCDPSession(page);
	const touch = (type: string, y?: number) => cdp.send('Input.dispatchTouchEvent', { type: type as 'touchStart', touchPoints: y === undefined ? [] : [{ x: 200, y }] });
	await touch('touchStart', 260);
	for (let y = 0; y <= far; y += 20) await touch('touchMove', 260 + y);
	await touch('touchEnd');
}

test('pulling a page down reads it again', async ({ page }) => {
	await page.goto('/');
	await page.waitForLoadState('networkidle');
	const eye = page.getByRole('status', { name: 'Refreshing' });
	// A short pull is a change of mind.
	await pull(page, 60);
	await expect(eye).toHaveCount(0);
	const asked = page.waitForRequest(/54321.*rpc/);
	await pull(page, 260);
	await expect(eye).toBeVisible();
	await asked;
	await expect(eye).toHaveCount(0);
	await expect(page.locator('main article').first()).toBeVisible();
});

test('the screen keeps its width while pages come and go', async ({ page }) => {
	await signIn(page, 'ada');
	await page.goto('/');
	await page.evaluate(() => {
		const widths = ((window as unknown as { widths: Set<number> }).widths = new Set([innerWidth]));
		const look = () => (widths.add(innerWidth), requestAnimationFrame(look));
		look();
	});
	const tabs = page.locator('.tabbar');
	for (const name of ['Books', 'Library', 'Feed', 'Search']) {
		await tabs.getByRole('link', { name }).click();
		await expect(tabs.getByRole('link', { name })).toHaveAttribute('aria-current', 'page');
		await page.waitForTimeout(450);
	}
	expect(await page.evaluate(() => [...(window as unknown as { widths: Set<number> }).widths])).toEqual([390]);
});

test('nothing is cut off on a narrow phone', async ({ page }) => {
	await page.setViewportSize({ width: 320, height: 640 });
	await signIn(page, 'ada');
	for (const path of ['/', '/books', '/@ada', '/diary', '/shelf', '/lists', '/write', '/notifications', '/settings', '/keys', '/search?q=wittgenstein', '/book/OL1410380W', '/@ada/on-the-limits-of-language']) {
		await page.goto(path);
		await page.waitForLoadState('networkidle');
		const cut = await page.evaluate(() => {
			const scrolls = (e: Element) => /auto|scroll/.test(getComputedStyle(e).overflowX);
			return [...document.querySelectorAll('main *')].filter((e) => {
				const box = e.getBoundingClientRect();
				if (!box.width || !box.height || e.closest('svg, .sr-only, .light, .sheet, [hidden]')) return false;
				for (let up = e.parentElement; up; up = up.parentElement) if (scrolls(up)) return false;
				const style = getComputedStyle(e);
				// There for a screen reader only.
				if (style.clipPath === 'inset(50%)') return false;
				const wide = !e.children.length && e.textContent!.trim() && style.display !== 'inline' && style.textOverflow !== 'ellipsis' && !scrolls(e) && e.scrollWidth > e.clientWidth + 1;
				return box.right > innerWidth + 1 || box.left < -1 || wide;
			}).map((e) => `${e.tagName} ${e.className} ${e.textContent!.trim().slice(0, 30)}`);
		});
		expect(cut, path).toEqual([]);
	}
});
