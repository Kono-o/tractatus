import stamps from '$lib/stamps.css?raw';
import tome from '$lib/tome.css?raw';

/** The drawings in a stylesheet, by name, so that link images have the same ones as the page. */
const drawn = (css: string, kind: string): Record<string, string> =>
	Object.fromEntries([...css.matchAll(new RegExp(`\\.${kind}-(\\w+) \\{[^}]*?--${kind}: url\\("data:image/svg\\+xml,(.*?)"\\)`, 'g'))].map(([, name, svg]) => [name, decodeURIComponent(svg)]));

export const STAMPS = drawn(stamps, 'stamp');
export const PRESSED = drawn(tome, 'press');
