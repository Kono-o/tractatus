/**
 * A stored picture says how large it is in its own name, "…-1600x900s.webp", so a page can leave room
 * for it before it arrives. The "s" means there is a small copy beside it, 640 pixels wide.
 */
export const SMALL = 640;

export function pictureSize(url: string): { width: number; height: number } | null {
	const match = /-(\d{1,5})x(\d{1,5})s?\.\w+$/.exec(url);
	return match && Number(match[1]) && Number(match[2]) ? { width: Number(match[1]), height: Number(match[2]) } : null;
}
export function smallCopy(url: string): string | null {
	const match = /^(https:\/\/.+\/images\/.+-\d{1,5}x\d{1,5}s)(\.\w+)$/.exec(url);
	return match && `${match[1]}-${SMALL}${match[2]}`;
}
export function srcset(url: string): string | undefined {
	const [small, size] = [smallCopy(url), pictureSize(url)];
	return small && size ? `${small} ${SMALL}w, ${url} ${size.width}w` : undefined;
}
