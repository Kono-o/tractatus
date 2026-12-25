import { siteOrigin } from '$lib/site';
import { accessToken } from './supabase';

const SIZE = 512;

/** Cropped square and re-encoded here: a phone photo becomes ~50 KB and loses its GPS data. */
async function toSquareJpeg(file: File): Promise<Blob> {
	let bitmap: ImageBitmap;
	try {
		bitmap = await createImageBitmap(file, { imageOrientation: 'from-image' });
	} catch {
		throw new Error('This browser cannot read that picture. Try a JPEG or PNG.');
	}
	const side = Math.min(bitmap.width, bitmap.height);
	const canvas = document.createElement('canvas');
	canvas.width = canvas.height = Math.min(SIZE, side);
	const context = canvas.getContext('2d')!;
	context.fillStyle = '#fbfaf7';
	context.fillRect(0, 0, canvas.width, canvas.height);
	context.imageSmoothingQuality = 'high';
	context.drawImage(bitmap, (bitmap.width - side) / 2, (bitmap.height - side) / 2, side, side, 0, 0, canvas.width, canvas.height);
	bitmap.close();
	const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, 'image/jpeg', 0.88));
	if (!blob) throw new Error('That picture could not be prepared. Try another one.');
	return blob;
}

/** Sends to one of this site's own endpoints. The Android app has no server, so it uses the website's. */
export async function send<T extends object>(path: string, method: 'POST' | 'DELETE', body?: Blob | FormData | string): Promise<T> {
	const token = await accessToken();
	if (!token) throw new Error('Your session expired. Sign in again.');
	let response: Response;
	try {
		response = await fetch(`${siteOrigin()}${path}`, {
			method,
			body,
			headers: { authorization: `Bearer ${token}`, ...(body instanceof Blob ? { 'content-type': body.type } : {}) }
		});
	} catch {
		throw new Error('You seem to be offline. Try again when you are connected.');
	}
	const result = (await response.json().catch(() => null)) as ({ ok?: boolean; message?: string } & T) | null;
	if (!result?.ok) throw new Error(result?.message ?? 'The picture could not be saved. Try again.');
	return result;
}

type Saved = { avatarUrl: string | null };
export const uploadAvatar = async (file: File) => (await send<Saved>('/api/avatar', 'POST', await toSquareJpeg(file))).avatarUrl;
export const removeAvatar = () => send<Saved>('/api/avatar', 'DELETE');
