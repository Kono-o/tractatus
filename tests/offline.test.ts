import { describe, expect, it } from 'vitest';
import { ACTIONS, bookOf, unnamed, type Answers } from '../src/lib/offline/actions';

/** A device that has these answers. */
function device(kept: Record<string, { args?: object; body: any }[]>): Answers & { of(fn: string): any } {
	return {
		peek: async (fn) => (kept[fn] ?? []).map(({ args = {}, body }) => ({ args, body })),
		change: async (fn, to) => void (kept[fn] = (kept[fn] ?? []).map(({ args = {}, body }) => ({ args, body: to(body, args) }))),
		of: (fn) => kept[fn]?.[0].body
	};
}
/** Does something without a connection, and says what the app is told. */
async function away(known: Answers, fn: string, args: Record<string, unknown>) {
	const result = await ACTIONS[fn].guess(args, known);
	if (result && result.ok !== false) await ACTIONS[fn].apply?.(args, { ok: true, ...result }, known);
	return result;
}
const book = { p_book_id: 'OL1W', p_title: 'Helgoland', p_author: 'Carlo Rovelli', p_cover_url: null, p_rating: 4.5, p_liked: true, p_reread: false, p_review: ' Short. ', p_start_date: null, p_end_date: '2026-12-29', p_spoilers: null, p_page: null, p_page_count: 208 };
const social = () => ({ my_social: [{ body: { following: ['u1'], saved: [], goals: { 2025: 10 } } }] });

describe('without a connection', () => {
	it('a book is logged, taken off the shelf, and there when the app is opened again', async () => {
		const known = device({ get_own_logs: [{ body: [] }], get_own_shelf: [{ body: [{ id: 's', bookId: 'OL1W', title: 'Helgoland', bookAuthor: null, coverI: 3, firstPublishYear: 2020, addedAt: '' }] }] });
		const log = await away(known, 'save_reading_log', { p_id: null, ...book });
		expect(log).toMatchObject({ title: 'Helgoland', rating: 4.5, review: 'Short.', endDate: '2026-12-29', offShelf: { bookId: 'OL1W', coverI: 3 } });
		expect(unnamed(log!.id) && bookOf(log!.id)).toBe('OL1W');
		expect(known.of('get_own_logs')).toHaveLength(1);
		expect(known.of('get_own_logs')[0]).not.toHaveProperty('offShelf');
		expect(known.of('get_own_shelf')).toEqual([]);
	});
	it('a book that was logged before is not logged twice', async () => {
		const known = device({ get_own_logs: [{ body: [{ id: 'l1', bookId: 'OL1W', review: 'Before.' }] }] });
		expect(await away(known, 'save_reading_log', { p_id: null, ...book })).toMatchObject({ ok: false, error: 'exists', log: { review: 'Before.' } });
		expect(await away(known, 'save_reading_log', { p_id: 'l1', ...book })).toMatchObject({ id: 'l1', review: 'Short.' });
		expect(known.of('get_own_logs')).toHaveLength(1);
	});
	it('a page is turned only in a book that is known here', async () => {
		const known = device({ get_own_logs: [{ body: [{ id: 'l1', bookId: 'OL1W', title: 'Helgoland', page: 10, pageCount: 208 }] }] });
		expect(await away(known, 'set_reading_progress', { p_id: 'l1', p_page: 60, p_page_count: null })).toMatchObject({ page: 60, pageCount: 208 });
		expect(await ACTIONS.set_reading_progress.says({ p_id: 'l1', p_page: 60 }, known)).toBe('Page 60 of Helgoland');
		expect(await away(known, 'set_reading_progress', { p_id: 'l2', p_page: 60, p_page_count: null })).toBeNull();
	});
	it('a like counts once, however often it is pressed', async () => {
		const known = device({ discussion: [{ args: { p_id: 'e1' }, body: { liked: false, likeCount: 3, comments: [] } }] });
		expect(await away(known, 'set_like', { p_id: 'e1', p_on: true })).toEqual({ liked: true, likeCount: 4 });
		expect(await away(known, 'set_like', { p_id: 'e1', p_on: true })).toEqual({ liked: true, likeCount: 4 });
		expect(await away(known, 'set_like', { p_id: 'e1', p_on: false })).toEqual({ liked: false, likeCount: 3 });
		expect(await away(known, 'set_like', { p_id: 'other', p_on: true })).toBeNull();
	});
	it('follows, bookmarks and goals are remembered', async () => {
		const known = device({ ...social(), public_profile: [{ body: { userId: 'u2', username: 'ada', followerCount: 7 } }] });
		expect(await away(known, 'set_follow', { p_username: 'ada', p_on: true })).toEqual({ userId: 'u2', following: true, followerCount: 8 });
		expect(await away(known, 'set_follow', { p_username: 'stranger', p_on: true })).toBeNull();
		await away(known, 'set_bookmark', { p_id: 'e1', p_on: true });
		expect(await away(known, 'set_reading_goal', { p_year: 2026, p_goal: 24 })).toEqual({ goals: { 2025: 10, 2026: 24 } });
		expect(await away(known, 'set_reading_goal', { p_year: 2025, p_goal: null })).toEqual({ goals: { 2026: 24 } });
		expect(known.of('my_social')).toEqual({ following: ['u1', 'u2'], saved: ['e1'], goals: { 2026: 24 } });
	});
	it('the last word on a thing is the only one that is sent', () => {
		const same = (fn: string, args: object, other: string, others: object) => expect(ACTIONS[fn].key(args)).toBe(ACTIONS[other].key(others));
		same('add_to_shelf', { p_book_id: 'OL1W' }, 'remove_from_shelf', { p_book_id: 'OL1W' });
		same('set_like', { p_id: 'e1', p_on: true }, 'set_like', { p_id: 'e1', p_on: false });
	});
});
