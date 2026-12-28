import type { Attachment } from 'svelte/attachments';

/**
 * The pictures of pages that go with a link. One takes a moment to draw, so it is fetched while its
 * page or its place in the feed is being looked at, and is there when somebody wants to send it on.
 */
export interface Card {
	blob: Blob;
	/** An address in this window, and the picture behind it, already unpacked. */
	src: string;
	image: HTMLImageElement;
}

/** All the slides of a year, in one shape, and some more. */
const MOST = 40;
const ready = new Map<string, Card>();
const coming = new Map<string, Promise<Card>>();
let line: string[] = [];
let busy = false;

export const cardAt = (address: string): Card | undefined => ready.get(address);

/** Fetches it at once. One that is only for its reader needs to be asked for with their name to it. */
export function card(address: string, signed?: () => Promise<string | null>): Promise<Card> {
	const known = ready.get(address);
	if (known) return Promise.resolve(known);
	const asked = coming.get(address);
	if (asked) return asked;
	const fetched = (async () => {
		const token = await signed?.();
		const response = await fetch(address, token ? { headers: { authorization: `Bearer ${token}` } } : undefined);
		if (!response.ok) throw new Error(`The picture could not be drawn: ${response.status}`);
		const blob = await response.blob();
		const image = new Image();
		image.src = URL.createObjectURL(blob);
		await image.decode().catch(() => {});
		const found = { blob, src: image.src, image };
		ready.set(address, found);
		if (ready.size > MOST) {
			const [oldest, { src }] = ready.entries().next().value!;
			ready.delete(oldest);
			URL.revokeObjectURL(src);
		}
		return found;
	})().finally(() => coming.delete(address));
	coming.set(address, fetched);
	return fetched;
}

/** One after the other, what was looked at last first, and only while there is nothing better to do. */
function next(): void {
	const address = busy ? undefined : line.pop();
	if (!address) return;
	busy = true;
	const idle = window.requestIdleCallback ?? ((run: () => void) => setTimeout(run, 200));
	idle(() => void card(address).catch(() => {}).finally(() => ((busy = false), next())), { timeout: 500 });
}

/** Whoever pays by the megabyte, or waits for each, gets a picture only when they ask for it. */
export function thrifty(): boolean {
	const { connection } = navigator as Navigator & { connection?: { saveData?: boolean; effectiveType?: string } };
	return Boolean(connection?.saveData || (connection?.effectiveType && connection.effectiveType !== '4g'));
}

/** On whatever opens the panel, or stands for it: its picture is fetched once it has been in sight for a while, or is about to be pressed. */
export const inSight = (address: () => string): Attachment<HTMLElement> => (node) => {
	let timer: ReturnType<typeof setTimeout> | undefined;
	const now = () => void card(address()).catch(() => {});
	const watch = new IntersectionObserver(([{ isIntersecting }]) => {
		clearTimeout(timer);
		if (isIntersecting && !thrifty())
			timer = setTimeout(() => {
				const at = address();
				if (ready.has(at) || coming.has(at)) return;
				line = [...line.filter((other) => other !== at), at].slice(-6);
				next();
			}, 350);
	});
	watch.observe(node);
	node.addEventListener('pointerdown', now, { passive: true });
	node.addEventListener('pointerenter', now, { passive: true });
	return () => {
		clearTimeout(timer);
		watch.disconnect();
		node.removeEventListener('pointerdown', now);
		node.removeEventListener('pointerenter', now);
	};
};

export const bytesOf = async (blob: Blob): Promise<Uint8Array<ArrayBuffer>> => new Uint8Array(await blob.arrayBuffer());
/** Clipboards take no JPEG. */
export async function pngOf(blob: Blob): Promise<Blob> {
	const bitmap = await createImageBitmap(blob);
	const canvas = new OffscreenCanvas(bitmap.width, bitmap.height);
	canvas.getContext('2d')!.drawImage(bitmap, 0, 0);
	return canvas.convertToBlob();
}
