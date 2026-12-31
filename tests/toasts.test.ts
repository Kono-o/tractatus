import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { toneOf } from '../src/lib/tone';
import { toasts } from '../src/lib/stores/toasts.svelte';

// Felt by a hand, and there is none here.
vi.mock('../src/lib/touch', () => ({ buzz: vi.fn() }));

beforeEach(() => void vi.useFakeTimers());
afterEach(() => {
	for (const { id } of toasts.items) toasts.dismiss(id);
	vi.useRealTimers();
});

const said = () => toasts.items.map((t) => t.message);

describe('what kind of news it is', () => {
	it('goes by the words', () => {
		expect(toneOf('You seem to be offline. Try again when you are connected.')).toBe('offline');
		expect(toneOf('Too many tries. Wait a minute.')).toBe('wait');
		expect(toneOf('Incorrect username or password.')).toBe('error');
	});
});

describe('messages', () => {
	it('leave by themselves, and stay longer when there is something to press', () => {
		toasts.show('Saved');
		toasts.show('Removed', { action: { label: 'Undo', run: () => {} } });
		vi.advanceTimersByTime(3600);
		expect(said()).toEqual(['Removed']);
		vi.advanceTimersByTime(3500);
		expect(said()).toEqual([]);
	});

	it('say the same thing once, and three things at most', () => {
		for (const words of ['one', 'two', 'two', 'three', 'four']) toasts.show(words);
		expect(said()).toEqual(['two', 'three', 'four']);
		expect(vi.getTimerCount()).toBe(3);
		toasts.clear();
		expect(vi.getTimerCount()).toBe(0);
	});

	it('wait under a hand, and go on from where they were', () => {
		toasts.show('Read me');
		vi.advanceTimersByTime(2000);
		toasts.hold();
		vi.advanceTimersByTime(60_000);
		expect(said()).toEqual(['Read me']);
		toasts.release();
		vi.advanceTimersByTime(1400);
		expect(said()).toEqual(['Read me']);
		vi.advanceTimersByTime(200);
		expect(said()).toEqual([]);
	});

	it('go when what they were about is over', () => {
		toasts.show('You are offline', { mark: 'offline' });
		toasts.show('Link copied', { mark: 'link' });
		toasts.drop('offline');
		expect(said()).toEqual(['Link copied']);
	});

	it('wear the icon of what went wrong', () => {
		toasts.error('You seem to be offline.');
		toasts.error('That name is taken.');
		expect(toasts.items.map((t) => t.mark)).toEqual(['offline', 'error']);
	});
});
