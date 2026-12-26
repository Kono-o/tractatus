/**
 * Dates and numbers as copy. Locale and time zone are fixed for anything rendered on the server,
 * because a date that reads differently after hydration is a visible flicker.
 */
const LOCALE = 'en-GB';

function parse(iso: string | null | undefined): Date | null {
	if (!iso) return null;
	const date = new Date(iso);
	return Number.isNaN(date.getTime()) ? null : date;
}

/** "29 Jun", or "29 Jun 2024" outside the current year. */
export function shortDate(iso: string | null | undefined): string {
	const date = parse(iso);
	if (!date) return '';
	const year = date.getUTCFullYear() === new Date().getUTCFullYear() ? undefined : 'numeric';
	return date.toLocaleDateString(LOCALE, { day: 'numeric', month: 'short', year, timeZone: 'UTC' });
}

export function longDate(iso: string | null | undefined): string {
	return parse(iso)?.toLocaleDateString(LOCALE, { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC' }) ?? '';
}

export function monthYear(iso: string | null | undefined): string {
	return parse(iso)?.toLocaleDateString(LOCALE, { month: 'long', year: 'numeric', timeZone: 'UTC' }) ?? '';
}

/** "just now", "3 h", "2 d", then a date. For lists fetched in the browser; it depends on the clock. */
export function ago(iso: string): string {
	const minutes = Math.floor((Date.now() - Date.parse(iso)) / 60_000);
	if (minutes < 1) return 'just now';
	if (minutes < 60) return `${minutes} min`;
	if (minutes < 24 * 60) return `${Math.floor(minutes / 60)} h`;
	if (minutes < 7 * 24 * 60) return `${Math.floor(minutes / 60 / 24)} d`;
	return shortDate(iso);
}

/** "3 h ago", but "12 Dec". */
export const since = (iso: string) => ago(iso).replace(/^\d+ (min|h|d)$/, '$& ago');

/** Today in the reader's own zone, as the YYYY-MM-DD a date input and the database use. */
export function today(): string {
	const now = new Date();
	return new Date(now.getTime() - now.getTimezoneOffset() * 60_000).toISOString().slice(0, 10);
}

export const count = (n: number, one: string, many = `${one}s`) => `${n.toLocaleString(LOCALE)} ${n === 1 ? one : many}`;

export function readTime(words: number): string {
	const minutes = Math.max(1, Math.round(words / 220));
	return `~${count(minutes, 'min')}`;
}

export function bytes(n: number): string {
	if (n < 1024) return `${n} B`;
	if (n < 1024 * 1024) return `${Math.round(n / 1024)} KB`;
	return `${(n / 1024 / 1024).toFixed(1)} MB`;
}

/** A short name for a state of things, for addresses that are kept until what they show changes. */
export function stamp(...parts: unknown[]): string {
	let hash = 0;
	for (const ch of JSON.stringify(parts)) hash = (Math.imul(hash, 31) + ch.charCodeAt(0)) | 0;
	return (hash >>> 0).toString(36);
}
