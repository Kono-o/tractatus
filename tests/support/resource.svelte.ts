import { resource } from '../../src/lib/resource.svelte';

export function openResource(read: () => Promise<string>) {
	let result!: ReturnType<typeof resource<string>>;
	const close = $effect.root(() => {
		result = resource(() => 'reader', read, 'test/');
	});
	return { result, close };
}
