/**
 * Capture the README from a local mock app. See CONTRIBUTING.md for setup.
 * Pass a scene name to refresh just one image.
 */
import { execFileSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium, type Browser, type Page } from '@playwright/test';
import { gallery } from './gallery.ts';

const APP = process.env.APP ?? 'http://127.0.0.1:5173';
const OUT = fileURLToPath(new URL('../../.github/readme/', import.meta.url));
const only = process.argv[2];
const pause = (ms: number) => new Promise((done) => setTimeout(done, ms));

const QUIET = 'html{scrollbar-gutter:auto!important}*{scrollbar-width:none!important}::-webkit-scrollbar{display:none!important}';

async function open(browser: Browser, size: { width: number; height: number }, options: { scale?: number; guest?: boolean } = {}): Promise<Page> {
	const phone = size.width < 500;
	const context = await browser.newContext({ viewport: size, deviceScaleFactor: options.scale ?? 2, colorScheme: 'dark', hasTouch: phone, isMobile: phone });
	await context.addInitScript((css) => {
		localStorage.setItem('logoEyeOpen', 'false');
		addEventListener('DOMContentLoaded', () => document.head.append(Object.assign(document.createElement('style'), { textContent: css })));
	}, QUIET);
	const page = await context.newPage();
	page.setDefaultNavigationTimeout(90000);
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
	await page.waitForLoadState('networkidle', { timeout: 5000 }).catch(() => {});
	await page.mouse.move(0, 0);
	await pause(1800);
}

/** Films what `act` does, and writes it as a loop with the corners of a window. */
async function film(page: Page, name: string, act: () => Promise<void>, { width = 1200, fps = 15, quality = 86, radius = 22, gif = false } = {}) {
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
	if (end - frames[0].at > 40) throw new Error('Capture stalled. Retry when the machine is less busy.');
	const list = frames.map(({ file, at }, i) => `file '${file}'\nduration ${Math.max(0.001, (frames[i + 1]?.at ?? end) - at).toFixed(4)}`).join('\n');
	writeFileSync(join(dir, 'list.txt'), `${list}\nfile '${frames.at(-1)!.file}'\n`);
	const corner = `if(gt(hypot(max(max(${radius}-X-.5,X+.5-W+${radius}),0),max(max(${radius}-Y-.5,Y+.5-H+${radius}),0)),${radius}),0,255)`;
	const scaled = `[0]fps=${fps},scale=${width}:-2:flags=lanczos,format=rgb24`;
	const filter = gif ? scaled : `${scaled},split[a][b];[b]trim=end_frame=1,format=gray,geq=lum='${corner}',loop=-1:1[m];[a][m]alphamerge=shortest=1`;
	const input = ['-y', '-loglevel', 'error', '-f', 'concat', '-safe', '0', '-i', join(dir, 'list.txt')];
	if (gif) {
		// Generate the palette separately so ffmpeg never buffers an entire uncompressed movie.
		const palette = join(dir, 'palette.png');
		execFileSync('ffmpeg', [...input, '-filter_complex', filter + ',palettegen=max_colors=96', '-frames:v', '1', palette]);
		execFileSync('ffmpeg', [...input, '-i', palette, '-filter_complex', filter + '[v];[v][1:v]paletteuse=dither=none:diff_mode=rectangle', '-loop', '0', join(OUT, name + '.gif')]);
	} else {
		execFileSync('ffmpeg', [...input, '-filter_complex', filter + ',format=yuva420p', '-c:v', 'libwebp_anim', '-quality', String(quality), '-compression_level', '6', '-loop', '0', join(OUT, name + '.webp')]);
	}
	// The book page before opening and the finished draft are useful without motion.
	const poster = gif
		? [join(OUT, name + '.gif'), '-coalesce', '-delete', '0--2']
		: [join(OUT, name + '.webp[0]')];
	execFileSync('convert', [...poster, '-quality', '90', join(OUT, name + '-still.webp')]);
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

const scenes: Record<string, (browser: Browser) => Promise<void>> = {
	async gallery(browser) {
		const app = await open(browser, { width: 960, height: 820 }, { scale: 1 });
		await gallery(browser, app, APP, OUT);
		await app.context().close();
	},
	async write(browser) {
		const page = await open(browser, { width: 1120, height: 700 }, { scale: 1.5 });
		await visit(page, '/write/new');
		await film(page, 'write', async () => {
			const title = page.getByLabel('Title').first();
			await title.click();
			await pause(500);
			await type(page, 'A ladder in the margin');
			await page.keyboard.press('Enter');
			await pause(300);
			await type(page, 'At 6.54, Wittgenstein asks us to ==throw away the ladder==');
			await pause(500);
			await type(page, '.');
			await pause(400);
			await page.keyboard.press('Enter');
			await type(page, 'What would it mean to keep it?');
			await pause(500);
			await page.keyboard.press('Enter');
			await pause(300);
			await type(page, '/note');
			await pause(1000);
			await page.keyboard.press('Enter');
			await pause(500);
			await type(page, 'Compare the preface with the final page.');
			await pause(2200);
		}, { gif: true, width: 960, fps: 10 });
		await page.context().close();
	},

	async book(browser) {
		const page = await open(browser, { width: 1120, height: 700 }, { scale: 1.5, guest: true });
		await visit(page, '/book/OL1410381W');
		await film(page, 'book', async () => {
			const book = page.getByRole('button', { name: /^Preview/ });
			const at = (await book.boundingBox())!;
			await pause(500);
			for (let i = 0; i <= 30; i++) {
				await page.mouse.move(at.x + at.width * (0.1 + 0.8 * (i / 30)), at.y + at.height * (0.35 + 0.25 * Math.sin(i / 6)));
				await pause(28);
			}
			await pause(300);
			await book.click();
			await page.getByRole('dialog', { name: 'Book preview' }).locator('.jacket img.loaded').waitFor();
			await pause(1300);
			for (let i = 0; i < 2; i++) {
				await page.getByRole('button', { name: 'Next page' }).click();
				await pause(1700);
			}
			await page.getByRole('dialog').getByRole('button', { name: 'Close' }).click();
			await page.mouse.move(700, 640);
			await pause(1100);
		});
		await page.context().close();
	},

	async feed(browser) {
		const desktop = await open(browser, { width: 1280, height: 820 });
		await visit(desktop, '/');
		await desktop.getByText('Looking at the duck twice').first().waitFor();
		const a = await desktop.screenshot();
		await desktop.context().close();
		const phone = await open(browser, { width: 390, height: 844 });
		await visit(phone, '/@ines/looking-at-the-duck-twice');
		await phone.getByRole('heading', { name: 'Looking at the duck twice' }).waitFor();
		const b = await phone.screenshot();
		const page = await browser.newPage({ viewport: { width: 1200, height: 800 }, deviceScaleFactor: 1.6 });
		const edge = '#303033';
		await page.setContent(`<style>body{margin:0;background:none}img{position:absolute;box-shadow:0 0 0 1px ${edge},0 30px 60px -20px #0009}</style>
			<img src="data:image/png;base64,${a.toString('base64')}" style="left:8px;top:8px;width:1112px;border-radius:18px">
			<img src="data:image/png;base64,${b.toString('base64')}" style="right:8px;bottom:16px;width:290px;border-radius:40px;box-shadow:0 0 0 7px #0c0c0e,0 0 0 8px ${edge},0 30px 60px -10px #0009">`);
		await still(page, 'feed');
		await Promise.all([phone.context().close(), page.close()]);
	},

	async phones(browser) {
		const phone = await open(browser, { width: 390, height: 844 });
		const shots: Buffer[] = [];
		for (const path of ['/diary', '/diary#stats', '/@ines']) {
			await visit(phone, path);
			if (path === '/diary#stats') {
				await phone.getByRole('button', { name: 'Stats' }).click();
				await phone.mouse.move(0, 0);
				await pause(1500);
			}
			shots.push(await phone.screenshot());
		}
		const page = await browser.newPage({ viewport: { width: 1200, height: 860 }, deviceScaleFactor: 1.6 });
		const edge = '#303033';
		await page.setContent(`<style>body{margin:0;display:flex;justify-content:space-between;padding:12px}img{width:376px;border-radius:44px;box-shadow:0 0 0 1px ${edge}}</style>${shots.map((shot) => `<img src="data:image/png;base64,${shot.toString('base64')}">`).join('')}`);
		await still(page, 'phones');
		await Promise.all([phone.context().close(), page.close()]);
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
try {
	if (only && !Object.hasOwn(scenes, only)) throw new Error('Unknown scene: ' + only);
	for (const [name, scene] of Object.entries(scenes)) if (!only || only === name) await scene(browser);
} finally {
	await browser.close();
}
