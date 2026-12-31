// @vitest-environment happy-dom
import { flushSync } from 'svelte';
import { afterEach, expect, it, vi } from 'vitest';
import { forgetResources, refreshResources } from '../src/lib/resource.svelte';
import { openResource } from './support/resource.svelte';

afterEach(forgetResources);

it('keeps a local edit when an earlier refresh finishes late', async () => {
	let finish!: (value: string) => void;
	const read = vi.fn().mockResolvedValueOnce('initial').mockReturnValueOnce(new Promise(resolve => { finish = resolve; }));
	const { result, close } = openResource(read);
	try {
		flushSync();
		const refresh = refreshResources();
		flushSync();
		result.data = 'edited';
		finish('stale');
		await refresh;
		expect(result.loading).toBe(false);
		expect(result.data).toBe('edited');
	} finally { close(); }
});

it('finishes a refresh that throws synchronously and can recover on retry', async () => {
	const read = vi.fn((): Promise<string> => { throw new Error('unavailable'); });
	const { result, close } = openResource(read);
	try {
		flushSync();
		await refreshResources();
		expect(result.error).toBe('unavailable');
		expect(result.loading).toBe(false);
		read.mockResolvedValueOnce('retry');
		await refreshResources();
		expect(result.data).toBe('retry');
		expect(result.error).toBe('');
	} finally { close(); }
});
