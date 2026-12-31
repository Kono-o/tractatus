import { afterEach, beforeEach, expect, it, vi } from 'vitest';

function database() {
	return {
		close: vi.fn(),
		onversionchange: undefined as (() => void) | undefined,
		transaction() {
			const tx = { objectStore: () => ({ get: () => ({ result: { body: 'saved' } }) }), oncomplete: () => {} };
			queueMicrotask(() => tx.oncomplete());
			return tx;
		}
	};
}

function opening() {
	return { result: database(), onsuccess: () => {}, onblocked: () => {}, onerror: () => {} };
}

beforeEach(() => vi.resetModules());
afterEach(() => {
	vi.unstubAllGlobals();
	vi.useRealTimers();
});

it('retries after temporary storage errors and closes connections for upgrades', async () => {
	const { answers } = await import('../src/lib/offline/store');
	const first = opening(), second = opening(), third = opening();
	const open = vi.fn().mockImplementationOnce(() => { throw new Error('disabled'); })
		.mockReturnValueOnce(first).mockReturnValueOnce(second).mockReturnValueOnce(third);
	vi.stubGlobal('indexedDB', { open });
	const read = () => answers.get('a', 'book', '1');
	expect(await read()).toBeNull();
	const failed = read();
	first.onerror();
	expect(await failed).toBeNull();
	const paired = Promise.all([read(), read()]);
	second.onsuccess();
	expect(await paired).toEqual([{ body: 'saved' }, { body: 'saved' }]);
	expect(open).toHaveBeenCalledTimes(3);
	second.result.onversionchange?.();
	expect(second.result.close).toHaveBeenCalledOnce();
	const again = read();
	third.onsuccess();
	expect(await again).toEqual({ body: 'saved' });
});

it('releases a late database handle without invalidating a successful retry', async () => {
	vi.useFakeTimers();
	const { answers } = await import('../src/lib/offline/store');
	const first = opening(), second = opening();
	const open = vi.fn().mockReturnValueOnce(first).mockReturnValueOnce(second);
	vi.stubGlobal('indexedDB', { open });
	const read = () => answers.get('a', 'book', '1');
	const stale = read();
	await vi.advanceTimersByTimeAsync(8000);
	expect(await stale).toBeNull();
	const retry = read();
	second.onsuccess();
	first.onsuccess();
	expect(first.result.close).toHaveBeenCalledOnce();
	expect(await retry).toEqual({ body: 'saved' });
	expect(await read()).toEqual({ body: 'saved' });
	expect(open).toHaveBeenCalledTimes(2);
	expect(vi.getTimerCount()).toBe(0);
});

it('aborts a stalled transaction and opens a fresh connection for the next read', async () => {
	vi.useFakeTimers();
	const { answers } = await import('../src/lib/offline/store');
	const first = opening(), second = opening();
	const abort = vi.fn();
	first.result.transaction = () => ({
		objectStore: () => ({ get: () => ({ result: { body: 'stale' } }) }),
		oncomplete: () => {},
		abort
	});
	const open = vi.fn().mockReturnValueOnce(first).mockReturnValueOnce(second);
	vi.stubGlobal('indexedDB', { open });
	const stalled = answers.get('a', 'book', '1');
	first.onsuccess();
	await vi.advanceTimersByTimeAsync(10_001);
	expect(await stalled).toBeNull();
	expect(abort).toHaveBeenCalledOnce();
	expect(first.result.close).toHaveBeenCalledOnce();
	const retry = answers.get('a', 'book', '1');
	second.onsuccess();
	expect(await retry).toEqual({ body: 'saved' });
	expect(vi.getTimerCount()).toBe(0);
});

it('forgets an invalidated handle even when the browser omitted its close event', async () => {
	const { answers } = await import('../src/lib/offline/store');
	const first = opening(), second = opening();
	first.result.transaction = () => { throw new DOMException('closed', 'InvalidStateError'); };
	vi.stubGlobal('indexedDB', { open: vi.fn().mockReturnValueOnce(first).mockReturnValueOnce(second) });
	const failed = answers.get('a', 'book', '1');
	first.onsuccess();
	expect(await failed).toBeNull();
	const retry = answers.get('a', 'book', '1');
	second.onsuccess();
	expect(await retry).toEqual({ body: 'saved' });
});
