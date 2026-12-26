import { execFileSync } from 'node:child_process';
import { mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import type { Browser, Page } from '@playwright/test';
import { ICONS } from '../../src/lib/icons.ts';
import { eye } from '../../src/lib/eye.ts';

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
		await Promise.all(Array.from(document.images, img => img.decode()));
	});
}

/** Small independent loops. Use a palette per slide so the dark gradients keep their colours. */
async function slides(page: Page, out: string, name: string, frames: string[], delay: number) {
	const dir = mkdtempSync(join(tmpdir(), 'tract-slides-'));
	try {
		const files = [];
		for (const html of frames) {
			await compose(page, html);
			const path = join(dir, files.length + '.png');
			await page.screenshot({ path });
			files.push(path);
		}
		execFileSync('convert', [...files, '-set', 'delay', String(delay), '-loop', '0', join(out, name + '.gif')]);
		execFileSync('convert', [files[0], '-quality', '90', join(out, name + '-still.webp')]);
	} finally {
		rmSync(dir, { recursive: true });
	}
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
			clone.style.cssText = 'position:absolute;top:0;left:0;width:196px';
			tray.append(clone);
		}
		tray.id = 'bindings';
		return covers.length;
	});
	const books: string[] = [];
	if (count < 9) throw new Error('Use the README mock data');
	for (let i = 0; i < count; i++) {
		const cover = app.locator('#bindings > span').nth(i);
		await cover.evaluate(el => (el as HTMLElement).style.zIndex = '1');
		books.push(data(await cover.screenshot()));
		await cover.evaluate(el => (el as HTMLElement).style.visibility = 'hidden');
	}
	await app.goto(base + '/settings#light');
	const picker = app.locator('#light .view');
	await app.addStyleTag({ content: '#light .view{border-radius:0!important} #light .view>div:not(.light){visibility:hidden}' });
	const lights: Record<string,string> = {};
	for (const name of ['Aurora','Ember','Midnight','Moss','Peony','Tide','Sand','Dusk','Lilac','Graphite']) {
		await app.getByRole('radio', { name, exact: true }).click();
		await app.waitForTimeout(1150);
		lights[name] = data(await picker.screenshot());
	}
	const page = await browser.newPage({ viewport: { width: 432, height: 300 }, colorScheme: 'dark' });
	const group = [0,1,2,3,4];
	await slides(page, out, 'bindings', group.map(i =>
		`<div style="position:absolute;inset:0;background:radial-gradient(ellipse at 50% 100%,#39313f,black 78%)"></div>` +
		[-1,1,0].map((x,j) => `<img class="book" src="${books[(i*2+j)%books.length]}" style="bottom:${x ? 38 : 54}px;transform:translateX(${x*74}px) rotate(${x*14}deg)">`).join('')
	), 210);
	const icons = ICONS.map(({ id }) => asset('static/icons/' + id + '.jpg', 'image/jpeg'));
	await slides(page, out, 'icons', group.map(i =>
		`<div style="display:grid;grid-template-columns:repeat(2,114px);gap:18px">${icons.slice(i*4,i*4+4).map(src =>
			`<img width="114" style="border-radius:27%;outline:1px solid #ffffff26" src="${src}">`).join('')}</div>`
	), 185);
	await slides(page, out, 'gradients', Object.entries(lights).map(([name,src]) =>
		`<img style="position:absolute;width:100%;height:100%" src="${src}"><span style="position:relative;top:70px;letter-spacing:-1px">${name}</span>`
	), 145);

	await page.setViewportSize({ width: 1600, height: 400 });
	await compose(page, `
		<img style="position:absolute;width:100%;height:112%;top:-12%" src="${lights.Aurora}">
		<div style="display:flex;align-items:center;gap:32px;position:relative;font-size:176px;letter-spacing:-8px;text-shadow:0 6px 34px #0007;padding-top:36px">
			<svg width="142" viewBox="0 0 24 24" stroke="white" style="margin-top:-37px">${eye(false)}</svg>Tractatus
		</div>
		${[-1,1].map((side,i) => [0,1,2].map(j =>
			`<img class="book" src="${books[[0,3,2,4,5,1][3*i+j]]}" style="width:236px;bottom:${36-j*89}px;transform:translateX(${side*(648-j*78)}px) rotate(${side*(9+j*10)}deg)">`).join('')).join('')}
	`);
	await page.screenshot({ path: join(out,'banner.jpg'), quality: 94 });
	await page.close();
}
