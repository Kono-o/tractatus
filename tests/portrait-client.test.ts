import { afterEach, expect, test, vi } from 'vitest';
import { portraitsOf } from '$lib/api/portraits';
import { dyeOf } from '$lib/stores/dyes.svelte';

vi.mock('$lib/site', () => ({ siteOrigin: () => 'https://example.test' }));
vi.mock('$app/environment', () => ({ browser: true }));

afterEach(() => {
	vi.unstubAllGlobals();
	vi.useRealTimers();
});

test('portrait requests share work and a partial result can recover on the next visit', async () => {
	const portrait = { name: 'A', src: 'data:image/png;base64,abcd', credit: null };
	const fetcher = vi.fn().mockResolvedValueOnce(Response.json(null)).mockResolvedValueOnce(Response.json([null, {}, portrait]));
	vi.stubGlobal('fetch', fetcher);
	const first = portraitsOf(['A']);
	expect(portraitsOf(['A'])).toBe(first);
	expect(await first).toEqual([]);
	expect(await portraitsOf(['A'])).toEqual([portrait]);
	expect(fetcher).toHaveBeenCalledTimes(2);
});

test('an unavailable avatar palette falls back and can be requested again after a cooldown', async () => {
	vi.useFakeTimers();
	const picture = 'https://example.test/avatars/00000000-0000-0000-0000-000000000000/pic.jpg';
	const fetcher = vi.fn().mockResolvedValueOnce(Response.json({ c: null }, { status: 502 }))
		.mockResolvedValueOnce(Response.json({ c: 'ff0000'.repeat(5) }));
	vi.stubGlobal('fetch', fetcher);
	expect(dyeOf(picture)).toBeUndefined();
	await vi.advanceTimersByTimeAsync(1);
	expect(dyeOf(picture)).toBeNull();
	expect(fetcher).toHaveBeenCalledOnce();
	await vi.advanceTimersByTimeAsync(30_000);
	dyeOf(picture);
	await vi.advanceTimersByTimeAsync(1);
	expect(dyeOf(picture)).toEqual(Array(5).fill('#ff0000'));
	expect(fetcher).toHaveBeenCalledTimes(2);
});
