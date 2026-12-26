import { fromPixels, type Mood } from '$lib/light';
import { isNativeApp } from '$lib/native';
import { siteOrigin } from '$lib/site';

/**
 * What the browser remembers of covers. One that has been shown is there at once the next time, in
 * whatever size, and one that does not exist is not asked for twice.
 */
const OPEN_LIBRARY = /^https:\/\/covers\.openlibrary\.org\/b\/id\/(\d+-[SML]\.jpg)/;
const OURS = /\/api\/cover\/(\d+)-([SML])\.jpg$/;

/** Our own copy of it, which comes in one step and may be kept. */
export const near = (src: string): string => src.replace(OPEN_LIBRARY, `${isNativeApp() ? siteOrigin() : ''}/api/cover/$1`);
/** The same picture where it came from, for when ours cannot be had. */
export const far = (src: string): string | null => {
	const [, id, size] = OURS.exec(src) ?? [];
	return id ? `https://covers.openlibrary.org/b/id/${id}-${size}.jpg` : null;
};

/** Held on to, since a browser forgets a picture nobody shows. */
const seen = new Map<string, HTMLImageElement>();
const MOST = 240;
const missing = new Set<string>();

export const isMissing = (src: string): boolean => missing.has(src);
export const setMissing = (src: string): void => void missing.add(src);

export function remember(src: string, image: HTMLImageElement): void {
	seen.delete(src);
	seen.set(src, image);
	if (seen.size > MOST) seen.delete(seen.keys().next().value!);
}
export const recall = (src: string): HTMLImageElement | undefined => seen.get(src);

/** Another size of it that has been seen, the largest first. */
export function likeness(src: string): string | null {
	const [, id, own] = OURS.exec(src) ?? [];
	if (!id) return null;
	for (const size of ['L', 'M', 'S']) {
		const other = src.replace(OURS, `/api/cover/${id}-${size}.jpg`);
		if (size !== own && seen.has(other)) return other;
	}
	return null;
}

/** By which cover each book was last pressed. Its page shows the same one, so that nothing changes on the way there. */
const faces = new Map<string, string>();
export const faceOf = (olid: string): string | undefined => faces.get(olid);
export function setFace(olid: string | undefined, shown: string | null | undefined): void {
	const cover = shown && (far(shown) ?? OPEN_LIBRARY.exec(shown)?.[0]);
	if (olid && cover) faces.set(olid, cover.replace(/-[SM]\.jpg$/, '-L.jpg'));
}

/* Their colours. */

const moods = new Map<string, Mood | null>();
/** What is known already of a cover's colours. */
export function coverMood(src: string): Mood | null | undefined {
	const at = near(src);
	if (moods.has(at)) return moods.get(at);
	const like = likeness(at);
	const image = recall(at) ?? (like ? recall(like) : undefined);
	return image && read(at, image);
}
function read(at: string, image: HTMLImageElement): Mood | null {
	let mood: Mood | null = null;
	try {
		const canvas = document.createElement('canvas');
		[canvas.width, canvas.height] = [24, 36];
		const paint = canvas.getContext('2d', { willReadFrequently: true })!;
		paint.drawImage(image, 0, 0, 24, 36);
		if (image.naturalWidth >= 5) mood = fromPixels(paint.getImageData(0, 0, 24, 36).data);
	} catch {
		// A picture from elsewhere that may be shown and not read.
	}
	moods.set(at, mood);
	return mood;
}
/** Reads a cover's colours in the browser. */
export function fromCover(src: string): Promise<Mood | null> {
	const known = coverMood(src);
	if (known !== undefined) return Promise.resolve(known);
	return new Promise((resolve) => {
		const at = near(src);
		const image = new Image();
		image.crossOrigin = 'anonymous';
		image.onerror = () => (moods.set(at, null), resolve(null));
		image.onload = () => resolve(read(at, image));
		image.src = at;
	});
}
