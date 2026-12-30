import { STROKE } from './eye';
import { artOf, COLOURS, eventOn, eyeAt, eyePaths, groundOf, iconsFrom, type Look, type Shape } from './icons';

// Shared by the page and the worker. Survives both a closed tab and an app update.
export const ICON_CACHE = 'tractatus-notification';
const key = '/notification-look';

export async function rememberIcon(look: Look, holidays: boolean) {
	const cache = await caches.open(ICON_CACHE);
	await cache.put(key, Response.json({ look, holidays }));
}

export async function notificationIcon() {
	const saved = await (await caches.open(ICON_CACHE)).match(key);
	const { look, holidays } = saved ? await saved.json() : {};
	const selected = iconsFrom({ icons: { dark: look } }).dark;
	const day = holidays ? eventOn(new Date()) : null;
	const fallback = selected.open ? '/icon-light-192.png' : '/icon-192.png';
	return {
		badge: selected.open ? '/badge.png' : '/badge_shut.png',
		icon: await renderIcon(selected, day).catch(() => fallback)
	};
}

/** Render the same layers as AppIcon, even when no window is open. */
export async function renderIcon(look: Look, day: ReturnType<typeof eventOn> = null) {
	if (!day && look.picture) return look.picture;
	const canvas = new OffscreenCanvas(192, 192);
	const ctx = canvas.getContext('2d')!;
	ctx.scale(1.92, 1.92);
	ctx.beginPath();
	ctx.roundRect(0, 0, 100, 100, 22);
	ctx.clip();
	ctx.fillStyle = !day && look.background ? look.background : COLOURS.find(({ id }) => id === look.colour)!.hex;
	ctx.fillRect(0, 0, 100, 100);
	if (day || (!look.background && look.style !== 'plain')) {
		const path = '/icons/' + groundOf(look, day) + '.jpg';
		try {
			const response = await caches.match(path) ?? await fetch(path, { signal: AbortSignal.timeout(700) });
			const image = await createImageBitmap(await response.blob());
			ctx.drawImage(image, 0, 0, 100, 100);
			image.close();
		} catch {
			// A missing material still leaves the selected colour and mark.
		}
	}
	const draw = ({ d, fill, line, width }: Shape) => {
		const path = new Path2D(d);
		if (fill) {
			ctx.fillStyle = fill;
			ctx.fill(path);
		}
		if (line) {
			ctx.strokeStyle = line;
			ctx.lineWidth = width ?? 1;
			ctx.stroke(path);
		}
	};
	const art = artOf(look, day);
	ctx.lineCap = ctx.lineJoin = 'round';
	art.under.forEach(draw);
	ctx.save();
	const { x, y, scale } = eyeAt();
	ctx.translate(x, y);
	ctx.scale(scale, scale);
	for (const d of eyePaths(look.open)) draw({ d, line: art.ink, width: STROKE });
	ctx.restore();
	art.over.forEach(draw);
	const blob = await canvas.convertToBlob();
	return new Promise<string>((resolve, reject) => {
		const reader = new FileReader();
		reader.onload = () => resolve(String(reader.result));
		reader.onerror = () => reject(reader.error);
		reader.readAsDataURL(blob);
	});
}
