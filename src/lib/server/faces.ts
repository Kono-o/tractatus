/** What colours a reader's own picture has, worked out here: the pages that want to know may not read it. */
import { dyeFrom, dyeIn, type Dye } from '$lib/dye';
import { publicBase } from './r2';
import { raster } from './scene';

/** Where readers' pictures are kept. Nothing else is ever fetched for this. */
export const FACE = /^avatars\/[0-9a-f-]{36}[./][\w.-]{1,40}$/;

/** What is in a file by its own account, in dots. Null for what is neither a JPEG nor a PNG. */
export function measure(data: Buffer): { type: 'image/jpeg' | 'image/png'; width: number; height: number } | null {
	if (data.length < 24) return null;
	if (data[0] === 0x89 && data[1] === 0x50 && data[2] === 0x4e && data[3] === 0x47) {
		const width = data.readUInt32BE(16);
		const height = data.readUInt32BE(20);
		return width > 0 && height > 0 ? { type: 'image/png', width, height } : null;
	}
	if (data[0] !== 0xff || data[1] !== 0xd8) return null;
	let at = 2;
	while (at + 1 < data.length) {
		if (data[at] !== 0xff) break;
		while (at < data.length && data[at] === 0xff) at++;
		if (at >= data.length) break;
		const kind = data[at++];
		if (kind === 0xd9 || kind === 0xda) break; // EOI or Start of Scan
		if (kind === 0x01 || (kind >= 0xd0 && kind <= 0xd8)) continue; // Standalone markers
		if (at + 2 > data.length) break;
		const len = data.readUInt16BE(at);
		if (len < 2 || at + len > data.length) break;
		if (kind >= 0xc0 && kind <= 0xcf && kind !== 0xc4 && kind !== 0xc8 && kind !== 0xcc) {
			if (at + 7 > data.length) break;
			const height = data.readUInt16BE(at + 3);
			const width = data.readUInt16BE(at + 5);
			return width > 0 && height > 0 ? { type: 'image/jpeg', width, height } : null;
		}
		at += len;
	}
	return null;
}

const SIDE = 48;

/** The dye for a picture, cut to a square as a face is. Null when it cannot be read here, or is too large to try. */
export function dyeOf(data: Buffer): Dye | null {
	const found = measure(data);
	if (!found || found.width * found.height > 24_000_000) return null;
	try {
		const { data: pixels } = raster(`<svg xmlns="http://www.w3.org/2000/svg" xmlns:xlink="http://www.w3.org/1999/xlink" width="${SIDE}" height="${SIDE}"><image width="${SIDE}" height="${SIDE}" preserveAspectRatio="xMidYMid slice" xlink:href="data:${found.type};base64,${data.toString('base64')}"/></svg>`);
		return dyeFrom(pixels, SIDE);
	} catch {
		return null;
	}
}

const MAX_AVATAR_BYTES = 2 * 1024 * 1024;
const kept = new Map<string, Dye | null>();
const pending = new Map<string, Promise<Dye | null>>();

/** The dye for a picture from before they had theirs in the address. Throws when the picture does not come. */
export async function dyeAt(key: string): Promise<Dye | null> {
	const known = kept.get(key);
	if (known !== undefined) return known;
	const existing = pending.get(key);
	if (existing) return existing;
	const task = (async () => {
		const response = await fetch(`${publicBase()}/${key}`, { signal: AbortSignal.timeout(6000) });
		if (!response.ok && response.status !== 404) throw new Error(`Storage answered ${response.status}`);
		let dye: Dye | null = null;
		if (response.ok) {
			const claimed = Number(response.headers.get('content-length'));
			if (Number.isFinite(claimed) && claimed > MAX_AVATAR_BYTES) return null;
			const reader = response.body?.getReader();
			if (reader) {
				const chunks: Uint8Array[] = [];
				let total = 0;
				let overflow = false;
				try {
					while (true) {
						const { done, value } = await reader.read();
						if (done) break;
						total += value.byteLength;
						if (total > MAX_AVATAR_BYTES) {
							overflow = true;
							await reader.cancel().catch(() => {});
							break;
						}
						chunks.push(value);
					}
				} finally {
					reader.releaseLock();
				}
				if (!overflow) dye = dyeOf(Buffer.concat(chunks));
			}
		}
		if (kept.size >= 500) kept.clear();
		kept.set(key, dye);
		return dye;
	})();
	pending.set(key, task);
	try {
		return await task;
	} finally {
		pending.delete(key);
	}
}

/** The dye for whoever has this address for a picture. */
export async function dyeBehind(url: string | null | undefined): Promise<Dye | null> {
	const told = dyeIn(url);
	const base = `${publicBase()}/`;
	if (told || !url || base === '/' || !url.startsWith(base)) return told;
	const key = url.slice(base.length).split('?')[0];
	return FACE.test(key) ? dyeAt(key).catch(() => null) : null;
}
