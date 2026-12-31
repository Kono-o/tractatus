/** Keep the write in the user's gesture, even on browsers that throw before returning a promise. */
export async function copyText(text: string): Promise<void> {
	if (typeof navigator === 'undefined' || !navigator.clipboard?.writeText) {
		throw new Error('Copying is unavailable in this browser.');
	}
	await navigator.clipboard.writeText(text);
}
