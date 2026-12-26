import { isNativeApp } from '$lib/native';
import { toasts } from '$lib/stores/toasts.svelte';

interface FilesPlugin {
	save(options: { name: string; type: string; data: string }): Promise<{ saved: boolean }>;
}

/** Hands the reader a file: a download in a browser. In the Android app the phone asks where to put it. */
export async function saveFile(name: string, content: string | Uint8Array<ArrayBuffer>, type: string): Promise<void> {
	if (isNativeApp()) {
		const { registerPlugin } = await import('@capacitor/core');
		const { saved } = await registerPlugin<FilesPlugin>('Files').save({ name, type, data: base64(typeof content === 'string' ? new TextEncoder().encode(content) : content) });
		if (saved) toasts.show('Saved', { mark: 'file' });
		return;
	}
	const url = URL.createObjectURL(new Blob([content], { type }));
	const link = Object.assign(document.createElement('a'), { href: url, download: name });
	document.body.append(link);
	link.click();
	link.remove();
	setTimeout(() => URL.revokeObjectURL(url), 10_000);
}

export function base64(bytes: Uint8Array): string {
	let text = '';
	// In slices: spreading a whole archive into one call overflows the stack.
	for (let i = 0; i < bytes.length; i += 0x8000) text += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
	return btoa(text);
}
