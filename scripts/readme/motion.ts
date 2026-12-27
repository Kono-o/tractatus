import { execFileSync } from 'node:child_process';
import { mkdtempSync, rmSync, writeFileSync, readFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import type { Browser, Page } from '@playwright/test';
import { between, LID, UNDER, SHUT, LASHES, IRIS, STROKE } from '../../src/lib/eye.ts';

/** Sample one period, omitting the duplicate endpoint. No dependency on capture speed. */
export async function loop(
	page: Page,
	out: string,
	name: string,
	count: number,
	draw: (t: number) => Promise<void>,
	fps = 20,
	quality = 80
) {
	const dir = mkdtempSync(join(tmpdir(), 'tract-loop-'));
	try {
		for (let i = 0; i < count; i++) {
			await draw(i / count);
			writeFileSync(join(dir, i + '.png'), await page.screenshot({ omitBackground: true }));
		}
		execFileSync('ffmpeg', [
			'-loglevel',
			'error',
			'-y',
			'-framerate',
			String(fps),
			'-i',
			join(dir, '%d.png'),
			'-c:v',
			'libwebp_anim',
			'-quality',
			String(quality),
			'-loop',
			'0',
			join(out, name + '.webp')
		]);
		execFileSync('convert', [join(dir, '0.png'), '-quality', '92', join(out, name + '-still.webp')]);
		console.log(name, count);
	} finally {
		rmSync(dir, { recursive: true });
	}
}

export async function banner(browser: Browser, out: string) {
	const page = await browser.newPage({ viewport: { width: 1280, height: 560 } });
	const font = readFileSync(new URL('../../src/lib/server/fonts/title-latin.woff', import.meta.url)).toString('base64');
	await page.setContent(`<style>
		@font-face{font-family:Title;src:url(data:font/woff;base64,${font})}
		body{margin:0;background:#050408;color:white}
		canvas,svg,div{position:absolute}
		svg{width:146px;top:85px;left:567px}
		div{top:238px;width:100%;text-align:center;font:162px Title;letter-spacing:-7px}
	</style><canvas width="1280" height="560"></canvas><svg viewBox="0 0 24 24" stroke="white" stroke-width="${STROKE}" stroke-linecap="round" fill="none"></svg><div>Tractatus</div>`);
	await page.evaluate(() => document.fonts.ready.then(() => true));
	await loop(
		page,
		out,
		'banner',
		144,
		async (t) => {
			const blink = Math.max(0, 1 - Math.abs(t - 0.56) * 19);
			const shut = blink * blink * (3 - 2 * blink);
			const mark = `<path d="${between(LID, SHUT, shut)}${between(UNDER, SHUT, shut)}"/>
			<circle cx="12" cy="12" r="${IRIS}" opacity="${Math.max(0, 1 - 2 * shut)}"/>
			<path d="${LASHES.join('')}" opacity="${Math.max(0, 2 * shut - 1)}"/>`;
			await page.evaluate(
				({ mark, t }) => {
					document.querySelector('svg')!.innerHTML = mark;
					const c = document.querySelector('canvas')!.getContext('2d')!;
					const a = t * Math.PI * 2;
					c.clearRect(0, 0, 1280, 560);
					c.globalCompositeOperation = 'lighter';
					for (const [i, color] of ['#4339cc', '#bb4569', '#ff8a48', '#3358b8'].entries()) {
						c.save();
						c.translate(160 + 330 * i + 203 * Math.sin(a + i), 585 + 73 * Math.cos(a + i * 2));
						c.scale(1.55, 1);
						const g = c.createRadialGradient(0, 0, 0, 0, 0, 485);
						g.addColorStop(0, color);
						g.addColorStop(0.46, color + '68');
						g.addColorStop(1, color + '00');
						c.fillStyle = g;
						c.fillRect(-500, -500, 1000, 1000);
						c.restore();
					}
					// A travelling fold in the dot grid, dipping below the lettering.
					for (let x = 0; x < 1280; x += 9) {
						const u = x / 1280;
						for (let j = 0; j < 34; j++) {
							const y = 308 + 169 * Math.sin(u * Math.PI) + 55 * Math.sin(8 * u + a + j * 0.092) + j * 8;
							c.fillStyle = 'rgba(255,245,230,' + 0.36 * (1 - j / 34) ** 2 + ')';
							c.beginPath();
							c.arc(x, y, 1.55, 0, 7);
							c.fill();
						}
					}
				},
				{ mark, t }
			);
		},
		24,
		76
	);
	await page.close();
}
