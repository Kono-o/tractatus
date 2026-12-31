import { fromPixels, type Mood } from '$lib/light';
import { isNativeApp } from '$lib/native';
import { siteOrigin } from '$lib/site';
import { ACROSS, DOWN, skinFrom, type Skin } from '$lib/spine';

/**
 * What the browser remembers of covers. One that has been shown is there at once the next time, in
 * whatever size, and a failed request is given a short rest before trying again.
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
const missing = new Map<string, number>();

export const isMissing = (src: string): boolean => (missing.get(src) ?? 0) > Date.now();
export function setMissing(src: string): void {
	if (typeof navigator !== 'undefined' && navigator.onLine === false) return;
	missing.set(src, Date.now() + 60_000);
	if (missing.size > MOST) missing.delete(missing.keys().next().value!);
}
export function retryCover(src: string): void {
	missing.delete(src);
	missing.delete(near(src));
}

export function remember(src: string, image: HTMLImageElement): void {
	missing.delete(src);
	if (colours.get(src)?.mood === null) colours.delete(src);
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

interface Colours { mood: Mood | null; skin: Skin | null }
const colours = new Map<string, Colours>();
/** What is known already of a cover's colours. */
export function coverColours(src: string): Colours | undefined {
	const at = near(src);
	if (colours.has(at)) return colours.get(at);
	const like = likeness(at);
	const image = recall(at) ?? (like ? recall(like) : undefined);
	return image && read(at, image);
}
export const coverMood = (src: string): Mood | null | undefined => coverColours(src)?.mood;
function read(at: string, image: HTMLImageElement): Colours {
	let found: Colours = { mood: null, skin: null };
	try {
		const canvas = document.createElement('canvas');
		[canvas.width, canvas.height] = [ACROSS, DOWN];
		const paint = canvas.getContext('2d', { willReadFrequently: true })!;
		paint.drawImage(image, 0, 0, ACROSS, DOWN);
		if (image.naturalWidth >= 5) {
			const { data } = paint.getImageData(0, 0, ACROSS, DOWN);
			found = { mood: fromPixels(data), skin: skinFrom(data) };
		}
	} catch {
		// A picture from elsewhere that may be shown and not read.
	}
	colours.set(at, found);
	return found;
}
const asked = new Map<string, Promise<Colours>>();
/** Reads a cover's colours in the browser. */
export function readCover(src: string): Promise<Colours> {
	const known = coverColours(src);
	if (known) return Promise.resolve(known);
	const at = near(src);
	const waiting = asked.get(at);
	if (waiting) return waiting;
	const answer = new Promise<Colours>((resolve) => {
		const image = new Image();
		image.crossOrigin = 'anonymous';
		const timer = setTimeout(() => {
			finish(false);
			image.removeAttribute('src');
		}, 12_000);
		function finish(loaded: boolean) {
			clearTimeout(timer);
			image.onload = image.onerror = null;
			if (!loaded || image.naturalWidth < 5) {
				resolve({ mood: null, skin: null });
				return;
			}
			remember(at, image);
			resolve(read(at, image));
		}
		image.onerror = () => finish(false);
		image.onload = () => finish(true);
		image.src = at;
	});
	asked.set(at, answer);
	void answer.then(() => asked.delete(at));
	return answer;
}
export const fromCover = (src: string): Promise<Mood | null> => readCover(src).then(({ mood }) => mood);
