import { isNativeApp } from '$lib/native';
import { toasts } from '$lib/stores/toasts.svelte';

/** Hands the reader a file: a download in a browser, the Documents folder in the Android app. */
export async function saveFile(name: string, content: string | Uint8Array<ArrayBuffer>, type: string): Promise<void> {
	if (isNativeApp()) {
		const { Filesystem, Directory, Encoding } = await import('@capacitor/filesystem');
		await Filesystem.writeFile({
			path: name,
			directory: Directory.Documents,
			...(typeof content === 'string' ? { data: content, encoding: Encoding.UTF8 } : { data: base64(content) })
		});
		toasts.show(`Saved to Documents as ${name}`, { mark: 'file' });
		return;
	}
	const url = URL.createObjectURL(new Blob([content], { type }));
	const link = Object.assign(document.createElement('a'), { href: url, download: name });
	document.body.append(link);
	link.click();
	link.remove();
	setTimeout(() => URL.revokeObjectURL(url), 10_000);
}

function base64(bytes: Uint8Array): string {
	let text = '';
	// In slices: spreading a whole archive into one call overflows the stack.
	for (let i = 0; i < bytes.length; i += 0x8000) text += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
	return btoa(text);
}
