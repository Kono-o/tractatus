/**
 * How long the catalogue takes to answer, learnt from the last few times on this device. Whoever waits
 * is told, and a wait with an end in sight is a shorter one.
 */
export type Errand = 'search' | 'book';

const KEY = 'tractatus:pace';
/** Until there is something to go by. */
const GUESS: Record<Errand, number> = { search: 1800, book: 2200 };
let kept: Partial<Record<Errand, number[]>> | null = null;

function load(): Partial<Record<Errand, number[]>> {
	if (kept) return kept;
	try {
		const saved: unknown = JSON.parse(localStorage.getItem(KEY) ?? '{}');
		kept = {};
		if (saved && typeof saved === 'object') {
			for (const key of ['search', 'book'] as const) {
				const values = (saved as Record<string, unknown>)[key];
				if (Array.isArray(values)) kept[key] = values.filter((n): n is number => Number.isFinite(n) && n >= 120 && n <= 12_000).slice(-9);
			}
		}
	} catch {
		kept = {};
	}
	return kept;
}

/** The middle one of the last few: a single bad minute should not promise bad ones for ever. */
export function expected(errand: Errand): number {
	const times = load()[errand] ?? [];
	if (!times.length) return GUESS[errand];
	const sorted = [...times].sort((a, b) => a - b);
	return Math.max(400, sorted[sorted.length >> 1]);
}

export function took(errand: Errand, ms: number): void {
	// It was here already, which says nothing about the next one that is not.
	if (!Number.isFinite(ms) || ms < 120) return;
	const all = load();
	all[errand] = [...(all[errand] ?? []), Math.round(Math.min(ms, 12_000))].slice(-9);
	try {
		localStorage.setItem(KEY, JSON.stringify(all));
	} catch {
		/* a nicety */
	}
}

/** How full the line is: quick at first, and never quite there before the answer is. */
export const share = (elapsed: number, usual: number): number => 1 - Math.exp((-1.9 * elapsed) / usual);

export const seconds = (ms: number): string => `${(ms / 1000).toFixed(1)} s`;
export function forecast(elapsed: number, usual: number): string {
	if (elapsed > 7000) return 'Open Library is slow right now';
	if (elapsed > usual * 1.5) return 'longer than usual';
	return `usually about ${usual < 950 ? 'a second' : `${Math.round(usual / 1000)} s`}`;
}
