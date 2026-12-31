import { fromPixels } from '$lib/light';
import { SMALL } from '$lib/pictures';
import { send } from './avatar';
import type { EssayCover } from './schema';

/** As much as a sharp screen shows of a column of text, and some more for looking closer. */
const LONGEST = 1800;
const LIMIT = 4 * 1024 * 1024;
/** Past this a photograph is squeezed harder: nobody sees the difference, and everybody waits for it. */
const HEAVY = 600 * 1024;
export const COVER = { width: 1600, height: 900 };

export interface Crop {
	x: number;
	y: number;
	width: number;
	height: number;
}

export async function openPicture(file: Blob): Promise<ImageBitmap> {
	try {
		return await createImageBitmap(file, { imageOrientation: 'from-image' });
	} catch {
		throw new Error('This browser cannot read that picture. Try a JPEG or PNG.');
	}
}

function draw(source: CanvasImageSource, crop: Crop, width: number, height: number, ground?: string): HTMLCanvasElement {
	const canvas = document.createElement('canvas');
	[canvas.width, canvas.height] = [width, height];
	const context = canvas.getContext('2d');
	if (!context) throw new Error('That picture could not be prepared. Try another one.');
	if (ground) {
		context.fillStyle = ground;
		context.fillRect(0, 0, width, height);
	}
	context.imageSmoothingQuality = 'high';
	context.drawImage(source, crop.x, crop.y, crop.width, crop.height, 0, 0, width, height);
	return canvas;
}
const encode = (canvas: HTMLCanvasElement, type: string, quality: number) => new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, type, quality));

function seeThrough(canvas: HTMLCanvasElement): boolean {
	const probe = draw(canvas, { x: 0, y: 0, width: canvas.width, height: canvas.height }, 48, 48);
	const context = probe.getContext('2d');
	return context ? context.getImageData(0, 0, 48, 48).data.some((v, i) => i % 4 === 3 && v < 250) : false;
}

/** WebP where the browser writes it. Safari does not, and gets a JPEG, or a PNG if something shows through. */
async function smallest(canvas: HTMLCanvasElement, quality: number): Promise<Blob> {
	let blob = await encode(canvas, 'image/webp', quality);
	if (blob?.type !== 'image/webp' && !seeThrough(canvas)) blob = await encode(canvas, 'image/jpeg', quality);
	if (blob && blob.size > HEAVY && blob.type !== 'image/png') {
		const tighter = await encode(canvas, blob.type, quality - 0.14);
		if (tighter?.size && tighter.size < blob.size) blob = tighter;
	}
	if (!blob?.size) throw new Error('That picture could not be prepared. Try another one.');
	return blob;
}

async function store(full: Blob, size: { width: number; height: number }, small: Blob | null): Promise<string> {
	if (!full.size) throw new Error('That picture could not be prepared. Try another one.');
	const keepSmall = small?.size && small.type === full.type && small.size < full.size && full.size + small.size <= LIMIT ? small : null;
	if (full.size > LIMIT) throw new Error('That picture is too large, even made smaller. Try another one.');
	const form = new FormData();
	form.set('full', full);
	if (keepSmall) form.set('small', keepSmall);
	form.set('width', String(size.width));
	form.set('height', String(size.height));
	return (await send<{ url: string }>('/api/image', 'POST', form)).url;
}

/**
 * Answers with the address the essay should use. Drawn anew here: a phone photo becomes a few hundred
 * KB and loses the place it was taken.
 */
export async function uploadImage(file: File): Promise<string> {
	if (file.type === 'image/gif' && file.size > LIMIT) throw new Error('That GIF is larger than 4 MB.');
	const bitmap = await openPicture(file);
	try {
		const { width, height } = bitmap;
		if (!width || !height) throw new Error('That picture could not be prepared. Try another one.');
		if (file.type === 'image/gif') {
			// Drawing it would stop it moving.
			return await store(file, { width, height }, null);
		}
		const all = { x: 0, y: 0, width, height };
		const fit = (longest: number, against: number) => {
			const scale = Math.min(1, longest / against);
			return [Math.max(1, Math.round(width * scale)), Math.max(1, Math.round(height * scale))] as const;
		};
		const [w, h] = fit(LONGEST, Math.max(width, height));
		const full = await smallest(draw(bitmap, all, w, h), 0.82);
		const small = w > SMALL * 1.3 ? await smallest(draw(bitmap, all, ...fit(SMALL, width)), 0.76) : null;
		return await store(full, { width: w, height: h }, small);
	} finally {
		bitmap.close();
	}
}

/** JPEG throughout, because link previews are drawn by something that reads little else. */
export async function uploadCover(bitmap: ImageBitmap, crop: Crop): Promise<EssayCover> {
	if (![crop.x, crop.y, crop.width, crop.height].every(Number.isFinite) || crop.width <= 0 || crop.height <= 0) {
		throw new Error('That picture could not be prepared. Try another one.');
	}
	const width = Math.min(COVER.width, Math.max(SMALL, Math.round(crop.width)));
	const height = Math.round((width * COVER.height) / COVER.width);
	const canvas = draw(bitmap, crop, width, height, '#fbfaf7');
	const [full, small] = await Promise.all([
		encode(canvas, 'image/jpeg', 0.82),
		width > SMALL ? encode(draw(canvas, { x: 0, y: 0, width, height }, SMALL, Math.round((SMALL * COVER.height) / COVER.width)), 'image/jpeg', 0.78) : Promise.resolve(null)
	]);
	if (!full?.size) throw new Error('That picture could not be prepared. Try another one.');
	const swatch = draw(canvas, { x: 0, y: 0, width, height }, 32, 18).getContext('2d')?.getImageData(0, 0, 32, 18).data;
	const colors = swatch ? fromPixels(swatch) : null;
	const url = await store(full, { width, height }, small);
	return { url, x: 50, y: 50, ...(colors ? { colors: [...colors] } : {}) };
}
