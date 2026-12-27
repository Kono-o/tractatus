import { readFileSync } from 'node:fs';
import { loop } from './motion.ts';
import type { Browser, Page } from '@playwright/test';
import { ICONS } from '../../src/lib/icons.ts';

const data = (bytes: Buffer, type = 'image/png') => `data:${type};base64,${bytes.toString('base64')}`;
const asset = (file: string, type: string) => data(readFileSync(new URL('../../' + file, import.meta.url)), type);
const font = asset('src/lib/server/fonts/title-latin.woff', 'font/woff');
const styles = `<style>
@font-face{font-family:Title;src:url(${font})}
body{margin:0;background:#000;color:#fff;font:36px Title;overflow:hidden}
main{display:grid;place-items:center;position:relative;width:100vw;height:100vh;overflow:hidden}
img{display:block}
.book{position:absolute;width:132px;border-radius:4px;box-shadow:0 6px 24px #000a;transform-origin:50% 100%}
</style>`;

async function compose(page: Page, html: string) {
	await page.setContent(styles + '<main>' + html + '</main>');
	await page.evaluate(async () => {
		await document.fonts.ready;
		await Promise.all(Array.from(document.images, (img) => img.decode()));
	});
}

/** Take the cloth covers from the seeded diary and the actual light previews from Settings. */
export async function gallery(browser: Browser, app: Page, base: string, out: string) {
	await app.goto(base + '/diary');
	await app.locator('.cover[data-title]').first().waitFor();
	const count = await app.evaluate(() => {
		const covers = Array.from(document.querySelectorAll<HTMLElement>('.cover[data-title]'));
		const tray = document.createElement('div');
		tray.style.cssText = 'position:fixed;inset:0;z-index:9999;background:black';
		document.body.append(tray);
		for (const cover of covers) {
			const clone = cover.cloneNode(true) as HTMLElement;
			Object.assign(clone.style, { position: 'absolute', top: '0', left: '0', width: '196px' });
			tray.append(clone);
		}
		tray.id = 'bindings';
		return covers.length;
	});
	const books: string[] = [];
	if (count < 9) throw new Error('Use the README mock data');
	for (let i = 0; i < count; i++) {
		const cover = app.locator('#bindings > span').nth(i);
		await cover.evaluate((el) => ((el as HTMLElement).style.zIndex = '1'));
		books.push(data(await cover.screenshot()));
		await cover.evaluate((el) => ((el as HTMLElement).style.visibility = 'hidden'));
	}
	await app.goto(base + '/settings#light');
	const picker = app.locator('#light .view');
	await app.addStyleTag({
		content: '#light .view{border-radius:0!important} #light .view>div:not(.light){visibility:hidden}'
	});
	const lights: Record<string, string> = {};
	for (const name of ['Aurora', 'Ember', 'Midnight', 'Moss', 'Peony', 'Tide', 'Sand', 'Dusk', 'Lilac', 'Graphite']) {
		await app.getByRole('radio', { name, exact: true }).click();
		await app.waitForTimeout(1150);
		lights[name] = data(await picker.screenshot());
	}
	const page = await browser.newPage({ viewport: { width: 432, height: 300 }, colorScheme: 'dark' });
	await compose(page, books.map((src) => `<img class="book" src="${src}">`).join(''));
	await loop(
		page,
		out,
		'bindings',
		180,
		async (t) => {
			await page.evaluate((t) => {
				const books = [...document.images];
				for (const [i, book] of books.entries()) {
					const d = ((i - t * books.length + 1.5 * books.length) % books.length) - books.length / 2;
					// Separate the two front boards before their stacking order changes.
					const gap = 31 * Math.sin(Math.PI * t * books.length) ** 2;
					const x = d * 88 + gap * Math.tanh(6 * d);
					const depth = Math.min(1, Math.abs(d) / 2.3);
					book.style.zIndex = String(Math.round(1000 * (1 - depth)));
					book.style.opacity = String(1 - depth ** 3);
					book.style.transform = `translate(${x}px,${depth * 34}px) rotate(${d * 12}deg) scale(${1.1 - depth * 0.25})`;
				}
			}, t);
		},
		18
	);

	const icons = ICONS.map(({ id }) => asset('static/icons/' + id + '.jpg', 'image/jpeg'));
	await compose(
		page,
		[0, 1]
			.map((col) => {
				const strip = icons
					.filter((_, i) => i % 2 === col)
					.map(
						(src) => `<img width="112" style="border-radius:27%;outline:1px solid #ffffff26;margin:16px" src="${src}">`
					)
					.join('');
				return `<section style="position:absolute;top:0;left:${80 + 128 * col}px">${strip.repeat(2)}</section>`;
			})
			.join('') +
			'<aside style="position:absolute;inset:0;background:linear-gradient(black,transparent 18% 82%,black)"></aside>'
	);
	await loop(
		page,
		out,
		'icons',
		180,
		async (t) => {
			await page.evaluate(
				(t) =>
					document.querySelectorAll('section').forEach((el, i) => {
						el.style.transform = `translateY(${14 - 1280 * (i ? 1 - t : t)}px)`;
					}),
				t
			);
		},
		18
	);

	await compose(
		page,
		Object.entries(lights)
			.map(
				([name, src]) =>
					`<section style="position:absolute;inset:0;display:grid;place-items:center">
			<img style="position:absolute;width:100%;height:100%" src="${src}">
			<span style="position:relative;top:70px;letter-spacing:-1px">${name}</span></section>`
			)
			.join('')
	);
	await loop(
		page,
		out,
		'gradients',
		200,
		async (t) => {
			await page.evaluate((t) => {
				const cards = document.querySelectorAll('section');
				const at = t * cards.length;
				const mix = 0.5 - 0.5 * Math.cos(Math.PI * Math.max(0, ((at % 1) - 0.38) / 0.62));
				cards.forEach((el, i) => {
					const next = i === (Math.floor(at) + 1) % cards.length;
					el.style.zIndex = next ? '1' : '0';
					el.style.opacity = String(next ? mix : Number(i === Math.floor(at)));
					const label = el.querySelector('span')!;
					label.style.opacity = String(Math.max(0, next ? 2 * mix - 1 : 1 - 2 * mix));
					label.style.transform = `translateY(${(next ? 1 - mix : -mix) * 26}px)`;
				});
			}, t);
		},
		16
	);
	await page.close();
}
