import { send } from './avatar';

const LONGEST = 2000;
const LIMIT = 4 * 1024 * 1024;

/** Re-encoded here: a phone photo becomes a few hundred KB and loses the place it was taken. */
async function prepare(file: File): Promise<Blob> {
	if (file.type === 'image/gif') {
		// Drawing it would stop it moving.
		if (file.size > LIMIT) throw new Error('That GIF is larger than 4 MB.');
		return file;
	}
	let bitmap: ImageBitmap;
	try {
		bitmap = await createImageBitmap(file, { imageOrientation: 'from-image' });
	} catch {
		throw new Error('This browser cannot read that picture. Try a JPEG or PNG.');
	}
	const scale = Math.min(1, LONGEST / Math.max(bitmap.width, bitmap.height));
	const canvas = document.createElement('canvas');
	canvas.width = Math.max(1, Math.round(bitmap.width * scale));
	canvas.height = Math.max(1, Math.round(bitmap.height * scale));
	const context = canvas.getContext('2d')!;
	context.imageSmoothingQuality = 'high';
	context.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
	bitmap.close();
	const encode = (type: string, quality?: number) => new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, type, quality));
	// WebP keeps transparency. Safari cannot write it and hands back a PNG, which suits drawings but not photographs.
	let blob = await encode('image/webp', 0.86);
	if (blob && blob.type !== 'image/webp' && file.type !== 'image/png') blob = await encode('image/jpeg', 0.86);
	if (!blob) throw new Error('That picture could not be prepared. Try another one.');
	if (blob.size > LIMIT) throw new Error('That picture is too large, even made smaller. Try another one.');
	return blob;
}

/** Answers with the address the essay should use. */
export const uploadImage = async (file: File): Promise<string> => (await send<{ url: string }>('/api/image', 'POST', await prepare(file))).url;
