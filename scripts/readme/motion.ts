import { execFileSync } from 'node:child_process';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import type { Page } from '@playwright/test';

/** Sample one period, omitting the duplicate endpoint. No dependency on capture speed. */
export async function loop(
	page: Page,
	out: string,
	name: string,
	count: number,
	draw: (t: number) => Promise<void>,
	fps = 20,
	quality = 80,
	/** Every frame complete. Where only what changed is kept, a slow fade in the dark leaves squares behind. */
	whole = false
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
			whole ? 'libwebp' : 'libwebp_anim',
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
