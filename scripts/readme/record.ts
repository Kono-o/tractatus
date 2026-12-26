/**
 * The README's other pictures, taken from the real app in both themes.
 *
 *   MOCK_WORLD=scripts/readme/world.ts npm run dev:mock      # in one terminal
 *   node scripts/readme/record.ts [write|book|feed|phones|cards]   # in another; needs ffmpeg
 *
 * The cards only show pictures from our own storage, so for `cards` the paintings have to pass for that:
 * start the app with R2_PUBLIC_URL=https://upload.wikimedia.org/wikipedia/commons.
 *
 * Moving ones are recorded as somebody using it: typing, waiting, turning a page.
 */
import { execFileSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium, type Browser, type Page } from '@playwright/test';

const APP = process.env.APP ?? 'http://127.0.0.1:5173';
const OUT = fileURLToPath(new URL('../../.github/readme/', import.meta.url));
const only = process.argv[2];
const THEMES = ['dark', 'light'] as const;
type Theme = (typeof THEMES)[number];
const pause = (ms: number) => new Promise((done) => setTimeout(done, ms));

const QUIET = 'html{scrollbar-gutter:auto!important}*{scrollbar-width:none!important}::-webkit-scrollbar{display:none!important}';

async function open(browser: Browser, theme: Theme, size: { width: number; height: number }, options: { scale?: number; guest?: boolean } = {}): Promise<Page> {
	const phone = size.width < 500;
	const context = await browser.newContext({ viewport: size, deviceScaleFactor: options.scale ?? 2, colorScheme: theme, hasTouch: phone, isMobile: phone });
	await context.addInitScript(([eye, css]) => {
		localStorage.setItem('logoEyeOpen', eye);
		addEventListener('DOMContentLoaded', () => document.head.append(Object.assign(document.createElement('style'), { textContent: css })));
	}, [String(theme === 'light'), QUIET]);
	const page = await context.newPage();
	if (!options.guest) {
		await page.goto(`${APP}/settings`);
		await page.getByLabel('Username').fill('ines');
		await page.getByLabel('Password', { exact: true }).fill('password');
		await page.locator('form').getByRole('button', { name: 'Sign in' }).click();
		await page.getByRole('button', { name: 'Save profile' }).waitFor();
	}
	return page;
}

async function visit(page: Page, path: string) {
	await page.goto(APP + path, { waitUntil: 'load' });
	await page.waitForLoadState('networkidle').catch(() => {});
	await page.mouse.move(0, 0);
	await pause(1800);
}

/** Films what `act` does, and writes it as a looping WebP with the corners of a window. */
async function film(page: Page, name: string, act: () => Promise<void>, { width = 1200, fps = 15, quality = 86, radius = 22 } = {}) {
	const dir = mkdtempSync(join(tmpdir(), 'readme-'));
	// The light behind the page would be all of the file, so it holds still.
	await page.evaluate(() => { WebGLRenderingContext.prototype.drawArrays = () => {}; });
	const session = await page.context().newCDPSession(page);
	const frames: { file: string; at: number }[] = [];
	let filming = true;
	session.on('Page.screencastFrame', ({ data, metadata, sessionId }) => {
		if (!filming) return;
		const file = join(dir, `${String(frames.length).padStart(5, '0')}.jpg`);
		writeFileSync(file, Buffer.from(data, 'base64'));
		frames.push({ file, at: metadata.timestamp ?? 0 });
		void session.send('Page.screencastFrameAck', { sessionId });
	});
	await session.send('Page.startScreencast', { format: 'jpeg', quality: 96 });
	await act();
	filming = false;
	const end = Date.now() / 1000;
	await session.send('Page.stopScreencast');
	const list = frames.map(({ file, at }, i) => `file '${file}'\nduration ${Math.max(0.001, (frames[i + 1]?.at ?? end) - at).toFixed(4)}`).join('\n');
	writeFileSync(join(dir, 'list.txt'), `${list}\nfile '${frames.at(-1)!.file}'\n`);
	const corner = `if(gt(hypot(max(max(${radius}-X-.5,X+.5-W+${radius}),0),max(max(${radius}-Y-.5,Y+.5-H+${radius}),0)),${radius}),0,255)`;
	execFileSync('ffmpeg', ['-y', '-loglevel', 'error', '-f', 'concat', '-safe', '0', '-i', join(dir, 'list.txt'),
		'-filter_complex', `[0]fps=${fps},scale=${width}:-2:flags=lanczos,format=rgb24,split[a][b];[b]trim=end_frame=1,format=gray,geq=lum='${corner}',loop=-1:1[m];[a][m]alphamerge=shortest=1,format=yuva420p`,
		'-c:v', 'libwebp_anim', '-quality', String(quality), '-compression_level', '6', '-loop', '0', join(OUT, `${name}.webp`)]);
	rmSync(dir, { recursive: true });
	console.log(name, frames.length, 'frames');
}

/** Types the way hands do: quickly, and not evenly. */
async function type(page: Page, text: string, speed = 1) {
	for (const [i, ch] of [...text].entries()) {
		await page.keyboard.type(ch);
		await pause((22 + ((i * 37) % 31) + (/[.,]/.test(ch) ? 130 : 0)) / speed);
	}
}

const scenes: Record<string, (browser: Browser, theme: Theme) => Promise<void>> = {
	async write(browser, theme) {
		const page = await open(browser, theme, { width: 1120, height: 700 }, { scale: 1.5 });
		await visit(page, '/write/new');
		await film(page, `write-${theme}`, async () => {
			const title = page.getByLabel('Title').first();
			await title.click();
			await pause(500);
			await type(page, 'The last proposition');
			await page.keyboard.press('Enter');
			await pause(300);
			await type(page, 'Everyone remembers how the book begins. I keep ==the way it ends==');
			await pause(500);
			await type(page, ', and the hour I got there.');
			await pause(400);
			await page.keyboard.press('Enter');
			await type(page, '> Whereof one cannot speak, thereof one must be silent.');
			await pause(500);
			await page.keyboard.press('Enter');
			await page.keyboard.press('Enter');
			await pause(300);
			await type(page, '/tip');
			await pause(1000);
			await page.keyboard.press('Enter');
			await pause(500);
			await type(page, 'Say it once, and then stop.');
			await pause(2600);
		});
		await page.context().close();
	},

	async book(browser, theme) {
		const page = await open(browser, theme, { width: 1120, height: 700 }, { scale: 1.5, guest: true });
		await visit(page, '/book/OL1410381W');
		await film(page, `book-${theme}`, async () => {
			const book = page.getByRole('button', { name: /^Preview/ });
			const at = (await book.boundingBox())!;
			await pause(500);
			for (let i = 0; i <= 30; i++) {
				await page.mouse.move(at.x + at.width * (0.1 + 0.8 * (i / 30)), at.y + at.height * (0.35 + 0.25 * Math.sin(i / 6)));
				await pause(28);
			}
			await pause(300);
			await book.click();
			await page.locator('.jacket img.loaded').waitFor();
			await pause(1300);
			for (let i = 0; i < 3; i++) {
				await page.getByRole('button', { name: 'Next page' }).click();
				await pause(1700);
			}
			await page.getByRole('dialog').getByRole('button', { name: 'Close' }).click();
			await page.mouse.move(700, 640);
			await pause(1100);
		});
		await page.context().close();
	},

	async feed(browser, theme) {
		const desktop = await open(browser, theme, { width: 1280, height: 820 });
		await visit(desktop, '/');
		const phone = await open(browser, theme, { width: 390, height: 844 });
		await visit(phone, '/@ines/what-the-ladder-is-for');
		const [a, b] = [await desktop.screenshot(), await phone.screenshot()];
		const page = await browser.newPage({ viewport: { width: 1200, height: 800 }, deviceScaleFactor: 1.6 });
		const [edge, shade] = theme === 'dark' ? ['#2a2a2e', '#000'] : ['#dcd9d2', '#4a40302e'];
		await page.setContent(`<style>body{margin:0;background:none}img{position:absolute;box-shadow:0 0 0 1px ${edge},0 30px 60px -20px ${shade}}</style>
			<img src="data:image/png;base64,${a.toString('base64')}" style="left:8px;top:8px;width:1112px;border-radius:18px">
			<img src="data:image/png;base64,${b.toString('base64')}" style="right:8px;bottom:16px;width:290px;border-radius:40px;box-shadow:0 0 0 7px ${theme === 'dark' ? '#0c0c0e' : '#fff'},0 0 0 8px ${edge},0 30px 60px -10px ${shade}">`);
		await still(page, `feed-${theme}`);
		await Promise.all([desktop.context().close(), phone.context().close(), page.close()]);
	},

	async phones(browser, theme) {
		const phone = await open(browser, theme, { width: 390, height: 844 });
		const shots: Buffer[] = [];
		for (const path of ['/@ines', '/diary', '/book/OL1410381W']) {
			await visit(phone, path);
			if (path === '/diary') {
				await phone.getByRole('button', { name: 'Stats' }).click();
				await phone.mouse.move(0, 0);
				await pause(1500);
			}
			shots.push(await phone.screenshot());
		}
		const page = await browser.newPage({ viewport: { width: 1200, height: 860 }, deviceScaleFactor: 1.6 });
		const edge = theme === 'dark' ? '#2a2a2e' : '#dcd9d2';
		await page.setContent(`<style>body{margin:0;display:flex;justify-content:space-between;padding:12px}img{width:376px;border-radius:44px;box-shadow:0 0 0 1px ${edge}}</style>${shots.map((shot) => `<img src="data:image/png;base64,${shot.toString('base64')}">`).join('')}`);
		await still(page, `phones-${theme}`);
		await Promise.all([phone.context().close(), page.close()]);
	},

	async cards(browser, theme) {
		if (theme === 'light') return;
		const page = await browser.newPage({ viewport: { width: 1200, height: 652 }, deviceScaleFactor: 1.6 });
		await page.setContent(`<style>body{margin:0;padding:8px;display:grid;grid-template-columns:1fr 1fr;gap:16px}img{width:100%;border-radius:16px;display:block}</style>${['ines', 'ines/what-the-ladder-is-for', 'ines/book/OL98130W', 'tobias/a-short-defence-of-the-egoist'].map((of) => `<img src="${APP}/api/og/${of}">`).join('')}`, { waitUntil: 'networkidle' });
		await still(page, 'cards');
		await page.close();
	}
};

async function still(page: Page, name: string) {
	const png = join(tmpdir(), `${name}.png`);
	await page.waitForFunction(() => [...document.images].every((image) => image.complete && image.naturalWidth));
	await page.screenshot({ path: png, omitBackground: true });
	execFileSync('ffmpeg', ['-y', '-loglevel', 'error', '-i', png, '-c:v', 'libwebp', '-quality', '86', '-compression_level', '6', join(OUT, `${name}.webp`)]);
	rmSync(png);
	console.log(name);
}

mkdirSync(OUT, { recursive: true });
const browser = await chromium.launch({ channel: 'chrome' });
for (const [name, scene] of Object.entries(scenes)) if (!only || only === name) for (const theme of THEMES) await scene(browser, theme);
await browser.close();
