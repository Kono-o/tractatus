import { describe, expect, it, vi } from 'vitest';
import { fillIn } from '../src/lib/older';

describe('older browsers', () => {
	const url: { canParse?: typeof URL.canParse } = {};
	const map: { groupBy?: typeof Map.groupBy } = {};
	const list: { toReversed?: () => unknown[] } = {};
	fillIn(url, map, list);

	it('tells an address from anything else, as a new browser does', () => {
		for (const [address, base] of [['https://a.example/b'], ['com.tractatus.app://@ada/x'], ['not an address'], [''], ['/b', 'https://a.example'], ['/b']] as [string, string?][])
			expect(url.canParse!(address, base), address).toBe(URL.canParse(address, base));
	});

	it('groups in the order things came', () => {
		const words = ['b1', 'a1', 'b2'];
		expect([...map.groupBy!(words, (word) => word[0])]).toEqual([...Map.groupBy(words, (word) => word[0])]);
	});

	it('turns a list round without touching it', () => {
		const start = [1, 2, 3];
		expect(list.toReversed!.call(start)).toEqual([3, 2, 1]);
		expect(start).toEqual([1, 2, 3]);
		expect(Object.keys(list)).toEqual([]);
	});

	it('times out stalled requests on older phones', () => {
		vi.useFakeTimers();
		try {
			const signal: { timeout?: typeof AbortSignal.timeout } = {};
			fillIn({}, {}, {}, signal);
			const request = signal.timeout!(100);
			expect(request.aborted).toBe(false);
			vi.advanceTimersByTime(100);
			expect(request.reason.name).toBe('TimeoutError');
		} finally {
			vi.useRealTimers();
		}
	});

	it('leaves alone what is there', () => {
		const own = () => true;
		const had = { canParse: own };
		fillIn(had, {}, {});
		expect(had.canParse).toBe(own);
	});
});
