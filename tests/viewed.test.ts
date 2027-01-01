// @vitest-environment happy-dom
import { afterEach, expect, it, vi } from 'vitest';
import { whenViewed } from '../src/lib/viewed';

afterEach(() => {
	vi.useRealTimers();
	vi.restoreAllMocks();
	vi.unstubAllGlobals();
	document.body.replaceChildren();
});

function setup() {
	vi.useFakeTimers();
	let show!: (visible: boolean) => void;
	vi.stubGlobal('IntersectionObserver', class {
		constructor(fn: (entries: unknown[]) => void) {
			show = (visible) => fn([{ isIntersecting: visible, intersectionRect: { height: visible ? 40 : 0 } }]);
		}
		observe() {}
		disconnect() {}
	});
	const row = document.body.appendChild(document.createElement('div'));
	const read = vi.fn();
	const stop = whenViewed(row, read);
	return { read, show, stop };
}

it('does not acknowledge a passing glimpse, a covered row or a background tab', () => {
	const { read, show, stop } = setup();
	try {
		show(true);
		vi.advanceTimersByTime(350);
		show(false);
		vi.advanceTimersByTime(600);
		const sheet = document.body.appendChild(document.createElement('dialog'));
		sheet.open = true;
		show(true);
		vi.advanceTimersByTime(600);
		sheet.remove();
		const state = vi.spyOn(document, 'visibilityState', 'get').mockReturnValue('hidden');
		document.dispatchEvent(new Event('visibilitychange'));
		vi.advanceTimersByTime(600);
		expect(read).not.toHaveBeenCalled();
		state.mockReturnValue('visible');
		document.dispatchEvent(new Event('visibilitychange'));
		vi.advanceTimersByTime(600);
		expect(read).toHaveBeenCalledOnce();
	} finally { stop(); }
});

it('cancels a pending receipt on navigation', () => {
	const { read, show, stop } = setup();
	show(true);
	stop();
	vi.advanceTimersByTime(1000);
	expect(read).not.toHaveBeenCalled();
});
