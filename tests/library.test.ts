import { beforeAll, describe, expect, it } from 'vitest';
import { createDb, type Db } from './support/db';

let db: Db;
let ada: string;
let bert: string;

const essay = (who: string, title: string, content: string, isPublic: boolean, id: string | null = null) =>
	db.rpc(who, 'save_essay', { p_id: id, p_title: title, p_content: content, p_is_public: isPublic });
const log = (who: string, args: Record<string, unknown> = {}) =>
	db.rpc(who, 'save_reading_log', {
		p_id: null, p_book_id: 'OL1W', p_title: 'A Book', p_author: 'Someone', p_cover_url: null, p_rating: 4, p_liked: null, p_reread: false,
		p_review: 'It ends.', p_start_date: null, p_end_date: '2026-01-02', ...args
	});

beforeAll(async () => {
	db = await createDb();
	[ada, bert] = [await db.user('ada'), await db.user('bert')];
});

describe('tags and summary', () => {
	it('cleans tags, shows the summary on cards and leaves the revision alone', async () => {
		const made = await essay(ada, 'Tagged', 'The opening words.', true);
		const saved = await db.rpc(ada, 'save_essay_details', { p_id: made.id, p_tags: ['#Philosophy', 'Café Life', 'philosophy', '!!'], p_summary: ' What it is\nabout ' });
		expect(saved).toMatchObject({ ok: true, tags: ['philosophy', 'cafe-life'], summary: 'What it is about' });
		const read = await db.rpc(null, 'get_essay', { p_username: 'ada', p_slug: 'tagged' });
		expect(read).toMatchObject({ rev: made.rev, excerpt: 'What it is about', tags: ['philosophy', 'cafe-life'] });

		const edited = await essay(ada, 'Tagged', 'Other opening words.', true, made.id);
		expect(edited.excerpt).toBe('What it is about');
		const feed = await db.rpc(null, 'tag_feed', { p_tag: 'Philosophy' });
		expect(feed.items.map((i: any) => i.title)).toEqual(['Tagged']);
		expect(await db.rpc(null, 'popular_tags')).toContainEqual({ tag: 'philosophy', essays: 1 });
	});

	it('refuses six tags and other people', async () => {
		const made = await essay(ada, 'Mine', 'Text.', false);
		expect(await db.rpc(ada, 'save_essay_details', { p_id: made.id, p_tags: ['a', 'b', 'c', 'd', 'e', 'f'], p_summary: '' })).toMatchObject({ ok: false, field: 'tags' });
		expect(await db.rpc(bert, 'save_essay_details', { p_id: made.id, p_tags: [], p_summary: '' })).toMatchObject({ ok: false, error: 'not_found' });
	});

	it('still lets the previous client write the table directly', async () => {
		const made = await essay(bert, 'Old client', 'Before.', false);
		await db.pg.transaction(async (tx) => {
			await tx.query(`select set_config('request.jwt.claim.sub', $1, true)`, [bert]);
			await tx.exec('set local role authenticated');
			// 0012 is what closes this path; here only the triggers' own rights are in question.
			await tx.exec('reset role');
			await tx.query('grant update on public.essays to authenticated');
			await tx.exec('set local role authenticated');
			await tx.query('update public.essays set content = $1 where id = $2', ['After.', made.id]);
			await tx.exec('reset role');
			await tx.query('revoke update on public.essays from authenticated');
		});
		expect((await db.rpc(bert, 'get_own_essay', { p_id: made.id })).content).toBe('After.');
	});
});

describe('versions', () => {
	it('keeps the text a big deletion replaced, for the author only', async () => {
		const long = 'A sentence worth keeping. '.repeat(40);
		const made = await essay(ada, 'History', long, false);
		await essay(ada, 'History', `${long} More.`, false, made.id);
		await essay(ada, 'History', `${long} More and more.`, false, made.id);
		const before = await db.rpc(ada, 'list_versions', { p_essay: made.id });
		expect(before).toHaveLength(1);
		await essay(ada, 'History', 'Gone.', false, made.id);
		const after = await db.rpc(ada, 'list_versions', { p_essay: made.id });
		expect(after).toHaveLength(2);
		expect((await db.rpc(ada, 'get_version', { p_id: after[0].id })).content).toContain('More and more.');
		expect(await db.rpc(bert, 'list_versions', { p_essay: made.id })).toEqual([]);
		expect(await db.rpc(bert, 'get_version', { p_id: after[0].id })).toBeNull();
	});
	it('keeps every published text and at most fifty', async () => {
		const made = await essay(ada, 'Revised', 'Zero.', true);
		for (let i = 1; i <= 55; i++) await essay(ada, 'Revised', `Edition ${i}.`, true, made.id);
		const versions = await db.rpc(ada, 'list_versions', { p_essay: made.id });
		expect(versions).toHaveLength(50);
		expect((await db.rpc(ada, 'get_version', { p_id: versions[0].id })).content).toBe('Edition 54.');
	});
});

describe('reading', () => {
	it('logging a book takes it off the shelf, once', async () => {
		const shelve = () => db.rpc(ada, 'add_to_shelf', { p_book_id: 'OL1W', p_title: 'A Book', p_author: null, p_cover_i: null, p_first_publish_year: null });
		await shelve();
		const saved = await log(ada, { p_spoilers: true });
		expect(saved).toMatchObject({ ok: true, spoilers: true, offShelf: { bookId: 'OL1W', title: 'A Book' } });
		await shelve();
		expect(await log(ada, { p_id: saved.id })).toMatchObject({ ok: true, offShelf: null, spoilers: true });
		expect(await db.rpc(ada, 'get_own_shelf')).toHaveLength(1);
	});
	it('a warning needs a review to warn about', async () => {
		expect(await log(bert, { p_book_id: 'OL9W', p_review: '', p_spoilers: true })).toMatchObject({ ok: true, spoilers: false });
	});
	it('tracks a page until the book is finished', async () => {
		const started = await log(ada, { p_book_id: 'OL2W', p_end_date: null, p_page: 10, p_page_count: 200 });
		expect(started).toMatchObject({ page: 10, pageCount: 200 });
		expect(await db.rpc(ada, 'set_reading_progress', { p_id: started.id, p_page: 201 })).toMatchObject({ ok: false, field: 'page' });
		expect(await db.rpc(ada, 'set_reading_progress', { p_id: started.id, p_page: 120 })).toMatchObject({ ok: true, page: 120, pageCount: 200 });
		expect(await db.rpc(bert, 'set_reading_progress', { p_id: started.id, p_page: 1 })).toMatchObject({ error: 'not_found' });
		expect(await log(ada, { p_id: started.id, p_book_id: 'OL2W', p_end_date: '2026-02-01' })).toMatchObject({ page: null, pageCount: 200 });
		expect(await db.rpc(ada, 'set_reading_progress', { p_id: started.id, p_page: 5 })).toMatchObject({ ok: false });
	});
	it('sets and clears a yearly goal', async () => {
		const year = new Date().getUTCFullYear();
		expect(await db.rpc(ada, 'set_reading_goal', { p_year: year, p_goal: 24 })).toMatchObject({ ok: true, goals: { [year]: 24 } });
		const profile = await db.rpc(null, 'public_profile', { p_username: 'ada' });
		expect(profile.goal).toBe(24);
		// Ten slots, half a star to five, even for somebody who has rated nothing.
		expect(profile.distribution).toHaveLength(10);
		expect(profile.distribution.reduce((sum: number, n: number) => sum + n, 0)).toBe(profile.ratings);
		expect(await db.rpc(ada, 'set_reading_goal', { p_year: year, p_goal: 0 })).toMatchObject({ ok: false });
		expect(await db.rpc(ada, 'set_reading_goal', { p_year: year, p_goal: null })).toMatchObject({ goals: {} });
	});
	it('imports a library without repeating or flooding', async () => {
		const items = [
			{ status: 'read', bookId: 'OL1W', title: 'Already there' },
			{ status: 'read', bookId: 'OL50W', title: 'Old', bookAuthor: 'X', rating: 4, endDate: '2015-03-01', coverI: 12 },
			{ status: 'read', bookId: 'OL51W', title: 'Undated', addedAt: '2016-01-01', rating: 9, startDate: 'soon' },
			{ status: 'want', bookId: 'OL52W', title: 'Later', year: 1999 },
			{ status: 'reading', bookId: 'OL53W', title: 'Now' },
			{ status: 'read', bookId: 'nonsense', title: 'Lost' }
		];
		expect(await db.rpc(ada, 'import_library', { p_items: JSON.stringify(items) })).toEqual({ ok: true, logs: 3, shelf: 1, skipped: 2 });
		expect(await db.rpc(ada, 'import_library', { p_items: JSON.stringify(items) })).toEqual({ ok: true, logs: 0, shelf: 0, skipped: 6 });
		const logs = await db.rpc(ada, 'get_own_logs');
		expect(logs.find((l: any) => l.bookId === 'OL50W')).toMatchObject({ endDate: '2015-03-01', rating: 4, coverUrl: 'https://covers.openlibrary.org/b/id/12-M.jpg' });
		expect(logs.find((l: any) => l.bookId === 'OL51W')).toMatchObject({ endDate: '2016-01-01', rating: null });
		expect(logs.find((l: any) => l.bookId === 'OL53W').endDate).toBeNull();
		const feed = await db.rpc(null, 'feed_page', { p_kind: 'log', p_limit: 3 });
		expect(feed.items.map((i: any) => i.title)).not.toContain('Old');
	});
	it('book pages put written reviews first', async () => {
		await log(bert, { p_review: '' });
		const page = await db.rpc(null, 'book_page', { p_book_id: 'OL1W' });
		expect(page.reviews.map((r: any) => r.author.username)).toEqual(['ada', 'bert']);
		expect(page.myLog).toBeNull();
	});
});

describe('lists', () => {
	const books = (...ids: string[]) => JSON.stringify(ids.map((bookId) => ({ bookId, title: `Book ${bookId}`, bookAuthor: null, coverUrl: null, note: '' })));
	it('creates, orders, edits and deletes', async () => {
		const make = () => db.rpc(ada, 'save_list', { p_id: null, p_title: 'Best of 2026', p_description: 'Mine.', p_ranked: true, p_public: true, p_books: books('OL3W', 'OL1W', 'OL2W', 'OL1W') });
		const [first, second] = [await make(), await make()];
		expect([first.slug, second.slug]).toEqual(['best-of-2026', 'best-of-2026-2']);
		const read = () => db.rpc(null, 'get_list', { p_username: 'ada', p_slug: 'best-of-2026' });
		expect((await read()).books.map((b: any) => b.bookId)).toEqual(['OL3W', 'OL1W', 'OL2W']);
		await db.rpc(ada, 'save_list', { p_id: first.id, p_title: 'Renamed', p_description: '', p_ranked: false, p_public: true, p_books: books('OL2W', 'OL3W') });
		expect(await read()).toMatchObject({ title: 'Renamed', bookCount: 2 });
		await db.rpc(ada, 'set_in_list', { p_id: first.id, p_book: JSON.stringify({ bookId: 'OL7W', title: 'Seven' }), p_on: true });
		expect((await read()).books.at(-1).title).toBe('Seven');
		expect((await db.rpc(ada, 'list_lists', { p_username: 'ada', p_book_id: 'OL7W' })).map((l: any) => l.has).sort()).toEqual([false, true]);
		expect((await db.rpc(null, 'recent_lists')).map((l: any) => l.title).sort()).toEqual(['Best of 2026', 'Renamed']);
		expect(await db.rpc(bert, 'delete_list', { p_id: first.id })).toMatchObject({ error: 'not_found' });
		expect(await db.rpc(ada, 'delete_list', { p_id: first.id })).toMatchObject({ ok: true });
		expect(await read()).toBeNull();
	});
	it('a private list is nobody else’s business', async () => {
		const made = await db.rpc(ada, 'save_list', { p_id: null, p_title: 'Secret', p_description: '', p_ranked: false, p_public: false, p_books: books('OL1W') });
		expect(await db.rpc(bert, 'get_list', { p_username: 'ada', p_slug: 'secret' })).toBeNull();
		expect(await db.rpc(ada, 'get_list', { p_username: 'ada', p_slug: 'secret' })).toMatchObject({ isPublic: false });
		expect(await db.rpc(bert, 'set_in_list', { p_id: made.id, p_book: JSON.stringify({ bookId: 'OL1W', title: 'x' }), p_on: true })).toMatchObject({ error: 'not_found' });
		expect(await db.rpc(bert, 'report_content', { p_kind: 'list', p_id: made.id, p_reason: 'spam' })).toMatchObject({ error: 'not_found' });
		expect((await db.rpc(null, 'list_lists', { p_username: 'ada' })).map((l: any) => l.title)).not.toContain('Secret');
	});
});

describe('bookmarks, uploads and export', () => {
	it('saves an essay until it is unpublished', async () => {
		const made = await essay(bert, 'Worth keeping', 'Words.', true);
		expect(await db.rpc(ada, 'set_bookmark', { p_id: made.id, p_on: true })).toMatchObject({ ok: true, saved: true });
		expect((await db.rpc(ada, 'my_social')).saved).toEqual([made.id]);
		expect((await db.rpc(ada, 'my_bookmarks')).items[0]).toMatchObject({ kind: 'essay', title: 'Worth keeping', author: { username: 'bert' } });
		await db.rpc(bert, 'set_essay_visibility', { p_id: made.id, p_is_public: false });
		expect((await db.rpc(ada, 'my_bookmarks')).items).toEqual([]);
		expect(await db.rpc(ada, 'set_bookmark', { p_id: made.id, p_on: true })).toMatchObject({ error: 'not_found' });
	});
	it('records only pictures under the uploader’s own name, up to the limit', async () => {
		const up = (who: string, owner: string, name: string, bytes = 1000) => db.rpc(who, 'record_upload', { p_key: `images/${owner}/${name}.webp`, p_bytes: bytes });
		expect(await up(ada, ada, 'aaaaaaaa-1')).toEqual({ ok: true, known: false });
		expect(await up(ada, bert, 'aaaaaaaa-2')).toMatchObject({ ok: false });
		expect(await up(ada, ada, '../../x')).toMatchObject({ ok: false });
		expect(await up(ada, ada, 'aaaaaaaa-3', 5_000_000)).toMatchObject({ ok: false });
		await db.pg.query(`insert into uploads (key, user_id, bytes) values ('images/big', $1, $2)`, [ada, 200 * 1048576 - 1500]);
		expect(await up(ada, ada, 'aaaaaaaa-4')).toMatchObject({ error: 'limit' });
	});
	it('exports what is new', async () => {
		const all = await db.rpc(ada, 'export_own_data');
		expect(all.lists.map((l: any) => l.title)).toContain('Secret');
		expect(all.essays.find((e: any) => e.title === 'Tagged').tags).toEqual(['philosophy', 'cafe-life']);
		expect(all.pictures.length).toBeGreaterThan(0);
		expect(all.diary.length).toBeGreaterThan(0);
	});
	it('nothing internal is callable, and the new tables are closed', async () => {
		for (const fn of ['save_reading_log_core', 'export_own_data_core', 'essay_card', 'log_card', 'list_card']) {
			const { rows } = await db.pg.query<{ ok: boolean }>(`select bool_or(has_function_privilege('authenticated', oid, 'execute')) as ok from pg_proc where proname = $1`, [fn]);
			expect([fn, rows[0].ok]).toEqual([fn, false]);
		}
		for (const table of ['essay_versions', 'bookmarks', 'lists', 'list_items', 'uploads']) {
			const { rows } = await db.pg.query<{ ok: boolean }>(`select has_table_privilege('authenticated', $1, 'select') as ok`, [`public.${table}`]);
			expect([table, rows[0].ok]).toEqual([table, false]);
		}
	});
});
