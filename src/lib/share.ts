import { siteOrigin } from '$lib/site';
import { toasts } from '$lib/stores/toasts.svelte';

/** The system share sheet on phones, the clipboard everywhere else. */
export async function share(path: string, title: string): Promise<void> {
	const url = new URL(path, siteOrigin()).href;
	const data = { title, url };
	if (matchMedia('(pointer: coarse)').matches && navigator.canShare?.(data)) {
		try {
			await navigator.share(data);
			return;
		} catch (error) {
			if (error instanceof DOMException && error.name === 'AbortError') return;
		}
	}
	try {
		await navigator.clipboard.writeText(url);
		toasts.show('Link copied', { mark: 'link' });
	} catch {
		toasts.error(`Could not copy. The link is ${url}`);
	}
}
