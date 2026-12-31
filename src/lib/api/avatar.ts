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
	try {
		const side = Math.min(bitmap.width, bitmap.height);
		if (!side) throw new Error('That picture could not be prepared. Try another one.');
		const canvas = document.createElement('canvas');
		canvas.width = canvas.height = Math.min(SIZE, side);
		const context = canvas.getContext('2d');
		if (!context) throw new Error('That picture could not be prepared. Try another one.');
		context.fillStyle = '#fbfaf7';
		context.fillRect(0, 0, canvas.width, canvas.height);
		context.imageSmoothingQuality = 'high';
		context.drawImage(bitmap, (bitmap.width - side) / 2, (bitmap.height - side) / 2, side, side, 0, 0, canvas.width, canvas.height);
		const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, 'image/jpeg', 0.88));
		if (!blob?.size) throw new Error('That picture could not be prepared. Try another one.');
		return blob;
	} finally {
		bitmap.close();
	}
}

/** Sends to one of this site's own endpoints. The Android app has no server, so it uses the website's. */
export async function send<T extends object>(path: string, method: 'POST' | 'DELETE', body?: Blob | FormData | string, current: () => boolean = () => true): Promise<T> {
	const token = await accessToken();
	if (!token || !current()) throw new Error('Your session expired. Sign in again.');
	let response: Response;
	const signal = AbortSignal.timeout(path === '/api/link' ? 12_000 : 45_000);
	try {
		response = await fetch(`${siteOrigin()}${path}`, {
			method, signal,
			body,
			headers: { authorization: `Bearer ${token}`, ...(body instanceof Blob && body.type ? { 'content-type': body.type } : {}) }
		});
	} catch {
		if (signal.aborted) throw new Error('The request timed out. Try again.');
		throw new Error('You seem to be offline. Try again when you are connected.');
	}
	const result = (await response.json().catch(() => null)) as ({ ok?: boolean; message?: string } & T) | null;
	if (!current()) throw new Error('Your session expired. Sign in again.');
	if (signal.aborted) throw new Error('The request timed out. Try again.');
	if (!response.ok || result?.ok !== true) throw new Error(result?.message ?? 'That did not work. Try again.');
	return result;
}

type Saved = { avatarUrl: string | null };
export const uploadAvatar = async (file: File, current?: () => boolean) => (await send<Saved>('/api/avatar', 'POST', await toSquareJpeg(file), current)).avatarUrl;
export const removeAvatar = () => send<Saved>('/api/avatar', 'DELETE');
