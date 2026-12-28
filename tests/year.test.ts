import { beforeAll, describe, expect, it } from 'vitest';
import { createDb, type Db } from './support/db';

let db: Db;
let ada: string;
let bob: string;
let cyd: string;
let limits: string;
let other: string;

const YEAR = new Date().getUTCFullYear();
const TODAY = new Date().toISOString().slice(0, 10);
const daysAgo = (n: number) => new Date(Date.now() - n * 86_400_000).toISOString().slice(0, 10);
const LONG_AGO = YEAR - 3;

const essay = async (who: string, title: string, words: number, on?: string) => {
	const { id } = await db.rpc(who, 'save_essay', { p_id: null, p_title: title, p_content: Array(words).fill('word').join(' '), p_is_public: true });
	if (on) await db.pg.query(`update essays set published_at = $2, created_at = $2, updated_at = $2 where id = $1`, [id, on]);
	return id as string;
};
const log = (who: string, title: string, end: string, extra: object = {}) =>
	db.rpc(who, 'save_reading_log', {
		p_id: null, p_book_id: `OL${[...title].reduce((sum, ch) => sum * 7 + ch.charCodeAt(0), 1) % 1e7}W`, p_title: title, p_author: 'Immanuel Kant', p_cover_url: null, p_rating: null, p_liked: null, p_reread: false,
		p_review: '', p_start_date: null, p_end_date: end, ...extra
	});
const note = (who: string, ...entries: object[]) => db.rpc(who, 'note_time', { p_entries: JSON.stringify(entries) });

beforeAll(async () => {
	db = await createDb();
	[ada, bob, cyd] = [await db.user('ada'), await db.user('bob'), await db.user('cyd')];
	[limits, other] = [await essay(ada, 'Limits', 440), await essay(bob, 'Other', 220)];
});

describe('time', () => {
	it.each(['time_spent', 'essay_reads', 'time_off', 'shared_years'])('%s is closed to the table API', async (table) => {
		for (const role of ['anon', 'authenticated']) {
			const { rows } = await db.pg.query<{ any: boolean }>(`select has_table_privilege($1, $2, 'select, insert, update, delete') as any`, [role, `public.${table}`]);
			expect(rows[0].any).toBe(false);
		}
	});

	it('keeps what works a year out to itself', async () => {
		await expect(db.rpc(ada, 'year_of', { p_user: bob, p_year: YEAR, p_zone: 'UTC', p_own: true })).rejects.toThrow(/permission denied/);
		await expect(db.rpc(null, 'my_year', { p_year: YEAR })).rejects.toThrow(/permission denied/);
	});

	it('adds up by day and by essay', async () => {
		await note(ada, { day: TODAY, kind: 'reading', seconds: 90, essay: other }, { day: TODAY, kind: 'writing', seconds: 600 });
		expect(await note(ada, { day: TODAY, kind: 'reading', seconds: 90, essay: other, finished: true })).toMatchObject({ ok: true, counted: true });
		const { rows } = await db.pg.query(`select kind, seconds from time_spent where user_id = $1 order by kind`, [ada]);
		expect(rows).toEqual([{ kind: 'reading', seconds: 180 }, { kind: 'writing', seconds: 600 }]);
		const year = await db.rpc(ada, 'my_year', { p_year: YEAR });
		expect(year.time).toMatchObject({ essays: 3, writing: 10, since: TODAY });
		expect(year.reading).toMatchObject({ essays: 1, words: 220, writers: 1, writer: { username: 'bob', essays: 1 } });
		// He is told that somebody did, and not who.
		const his = await db.rpc(bob, 'my_year', { p_year: YEAR });
		expect(his.essays).toMatchObject({ readers: 1, readFor: 3 });
		expect(JSON.stringify(his)).not.toContain(ada);
	});

	it('leaves out what makes no sense', async () => {
		await note(cyd,
			{ day: '2026-02-31', kind: 'writing', seconds: 60 }, { day: daysAgo(40), kind: 'writing', seconds: 60 }, { day: daysAgo(-3), kind: 'writing', seconds: 60 },
			{ day: TODAY, kind: 'sleeping', seconds: 60 }, { day: TODAY, kind: 'writing', seconds: -5 }, { day: TODAY, kind: 'reading', seconds: 60 },
			{ day: TODAY, kind: 'reading', seconds: 60, essay: 'nonsense' }, 'x' as never, { kind: 'writing' }, { day: TODAY, kind: 'writing', seconds: 99999 });
		const { rows } = await db.pg.query(`select kind, seconds from time_spent where user_id = $1`, [cyd]);
		expect(rows).toEqual([{ kind: 'writing', seconds: 14400 }]);
		expect(await db.rpc(cyd, 'note_time', { p_entries: '{}' })).toMatchObject({ ok: false, error: 'validation' });
	});

	it('does not count going over one’s own essay as reading', async () => {
		await note(bob, { day: TODAY, kind: 'reading', seconds: 60, essay: other });
		expect((await db.pg.query(`select 1 from time_spent where user_id = $1`, [bob])).rows).toEqual([]);
	});

	it('can be turned off, and forgotten', async () => {
		expect((await db.rpc(cyd, 'my_social')).countsTime).toBe(true);
		await db.rpc(cyd, 'set_time_counting', { p_on: false, p_forget: true });
		expect((await db.rpc(cyd, 'my_social')).countsTime).toBe(false);
		expect(await note(cyd, { day: TODAY, kind: 'writing', seconds: 60 })).toEqual({ ok: true, counted: false });
		expect((await db.pg.query(`select 1 from time_spent where user_id = $1`, [cyd])).rows).toEqual([]);
		await db.rpc(cyd, 'set_time_counting', { p_on: true });
		expect(await note(cyd, { day: TODAY, kind: 'writing', seconds: 60 })).toMatchObject({ counted: true });
	});

	it('is in the export', async () => {
		const out = await db.rpc(ada, 'export_own_data');
		expect(out.time).toContainEqual({ day: TODAY, kind: 'writing', seconds: 600 });
		expect(out.read).toMatchObject([{ title: 'Other', author: 'bob', seconds: 180, finished: true }]);
		expect(out.messages).toEqual([]);
	});
});

describe('a year', () => {
	it('has everything in it when there is nothing', async () => {
		const empty = await db.rpc(cyd, 'my_year', { p_year: 1999 });
		expect(empty).toMatchObject({ year: 1999, shared: false, books: { finished: 0, pages: 0, averageRating: null, best: [], all: [], first: null, topAuthors: [] }, essays: { published: 0, loved: null }, time: { books: 0, essays: 0, writing: 0 }, days: { active: 0, streak: null, calendar: {} } });
		expect(empty.books.ratings).toHaveLength(10);
		expect(empty.books.months).toHaveLength(12);
		expect(empty.days.hours).toHaveLength(24);
		expect(await db.rpc(cyd, 'my_year', { p_year: 99999 })).toBeNull();
	});

	it('counts books, and picks out the ones worth naming', async () => {
		const day = (rest: string) => `${LONG_AGO}-${rest}`;
		await log(ada, 'Critique', day('03-01'), { p_rating: 4.5, p_page_count: 800, p_start_date: day('01-01') });
		await log(ada, 'Prolegomena', day('03-02'), { p_rating: 5, p_liked: true, p_page_count: 120, p_start_date: day('03-01'), p_review: 'Shorter.' });
		await log(ada, 'Walden', day('03-03'), { p_author: 'Henry David Thoreau', p_rating: 3, p_reread: true });
		await log(ada, 'Emma', `${LONG_AGO - 1}-12-31`, { p_author: 'Jane Austen' });
		await db.rpc(ada, 'set_reading_goal', { p_year: LONG_AGO, p_goal: 3 });
		const { books, time, days, years } = await db.rpc(ada, 'my_year', { p_year: LONG_AGO });
		expect(books).toMatchObject({ finished: 3, pages: 920, reviews: 1, liked: 1, rereads: 1, authors: 2, averageRating: 4.17, goal: 3, before: 1 });
		expect(books.months[2]).toBe(3);
		expect(books.ratings).toEqual([0, 0, 0, 0, 0, 1, 0, 0, 1, 1]);
		expect(books.topAuthors[0]).toMatchObject({ author: 'Immanuel Kant', books: 2 });
		expect(books.topAuthors[0].covers.map((b: any) => b.title)).toEqual(['Prolegomena', 'Critique']);
		expect([books.first.title, books.longest.title, books.shortest.title]).toEqual(['Critique', 'Critique', 'Prolegomena']);
		expect(books.quickest).toMatchObject({ title: 'Prolegomena', days: 2 });
		expect(books.best.map((b: any) => b.title)).toEqual(['Prolegomena', 'Critique', 'Walden']);
		expect(books.all.map((b: any) => b.title)).toEqual(['Walden', 'Prolegomena', 'Critique']);
		expect(time.books).toBe(Math.round((920 + 250) * 1.4));
		expect(days).toMatchObject({ active: 3, streak: { days: 3, from: day('03-01'), to: day('03-03') } });
		expect(years).toEqual(expect.arrayContaining([YEAR, LONG_AGO, LONG_AGO - 1]));
	});

	it('begins and ends where the reader is', async () => {
		await essay(cyd, 'Fireworks', 10, `${LONG_AGO}-12-31T22:30:00Z`);
		const published = async (year: number, zone: string) => (await db.rpc(cyd, 'my_year', { p_year: year, p_zone: zone })).essays.published;
		expect(await published(LONG_AGO, 'UTC')).toBe(1);
		expect(await published(LONG_AGO, 'Asia/Kolkata')).toBe(0);
		expect(await published(LONG_AGO + 1, 'Asia/Kolkata')).toBe(1);
		expect(await published(LONG_AGO, 'Middle/Earth')).toBe(1);
	});

	it('takes a like for having read it, where nothing was counted', async () => {
		await db.rpc(cyd, 'set_like', { p_kind: 'essay', p_id: limits, p_on: true });
		const year = await db.rpc(cyd, 'my_year', { p_year: YEAR });
		expect(year.reading).toMatchObject({ essays: 1, words: 440 });
		expect(year.time.essays).toBe(2);
	});

	it('names whoever answered most to the reader alone, unless they are blocked', async () => {
		await db.rpc(cyd, 'add_comment', { p_kind: 'essay', p_id: limits, p_body: 'Yes.' });
		await db.rpc(bob, 'set_like', { p_kind: 'essay', p_id: limits, p_on: true });
		const { people, essays } = await db.rpc(ada, 'my_year', { p_year: YEAR });
		expect(people).toMatchObject({ heard: 3, closest: { username: 'cyd', times: 2 } });
		expect(essays).toMatchObject({ likes: 2, comments: 1, loved: { title: 'Limits', likeCount: 2 } });
		await db.rpc(ada, 'set_block', { p_username: 'cyd', p_on: true });
		expect((await db.rpc(ada, 'my_year', { p_year: YEAR })).people.closest.username).toBe('bob');
		await db.rpc(ada, 'set_block', { p_username: 'cyd', p_on: false });
	});

	it('does not take a library that was brought in for a busy midnight', async () => {
		const items = Array.from({ length: 30 }, (_, i) => ({ status: 'read', bookId: `OL${900 + i}W`, title: `Old ${i}`, bookAuthor: null, coverI: null, year: null, rating: null, review: '', startDate: null, endDate: '2001-01-01', addedAt: null, reread: false }));
		const dan = await db.user('dan');
		expect(await db.rpc(dan, 'import_library', { p_items: JSON.stringify(items) })).toMatchObject({ ok: true, logs: 30 });
		const { days } = await db.rpc(dan, 'my_year', { p_year: YEAR });
		expect(days.hours.reduce((a: number, b: number) => a + b)).toBe(0);
	});

	it('adds up over all the years without one', async () => {
		const ever = await db.rpc(ada, 'my_year');
		expect(ever).toMatchObject({ year: null, shared: false, books: { finished: 4, goal: null, before: null }, essays: { published: 1 } });
		expect(ever.days.calendar).toBeNull();
	});
});

describe('a link to it', () => {
	it('shows it to anyone, without what is only the reader’s, until it is taken back', async () => {
		const see = () => db.rpc(null, 'shared_year', { p_username: 'ada', p_year: YEAR });
		expect(await see()).toBeNull();
		expect(await db.rpc(ada, 'share_year', { p_year: YEAR, p_on: true, p_zone: 'Asia/Kolkata' })).toEqual({ ok: true, shared: true });
		const seen = await see();
		expect(seen).toMatchObject({ year: YEAR, shared: true, reader: { username: 'ada' }, essays: { published: 1 } });
		expect(seen.people).not.toHaveProperty('closest');
		expect(seen.people).not.toHaveProperty('messages');
		expect((await db.rpc(ada, 'my_year', { p_year: YEAR })).shared).toBe(true);
		expect(await db.rpc(null, 'shared_year', { p_username: 'ada', p_year: LONG_AGO })).toBeNull();
		await db.rpc(ada, 'share_year', { p_year: YEAR, p_on: false });
		expect(await see()).toBeNull();
		expect(await db.rpc(ada, 'share_year', { p_year: YEAR + 5, p_on: true })).toMatchObject({ ok: false, field: 'year' });
	});

	it('is shown to those who follow its reader, and not to anybody blocked', async () => {
		const around = async (who: string) => (await db.rpc(who, 'years_around', { p_year: YEAR })).map((r: { username: string }) => r.username);
		await db.rpc(ada, 'share_year', { p_year: YEAR, p_on: true });
		expect(await around(cyd)).toEqual([]);
		await db.pg.query('insert into follows (follower_id, followee_id) values ($1, $2)', [cyd, ada]);
		expect(await around(cyd)).toEqual(['ada']);
		expect(await around(ada)).toEqual([]);
		await db.pg.query('insert into blocks (blocker_id, blocked_id) values ($1, $2)', [ada, cyd]);
		expect(await around(cyd)).toEqual([]);
		await db.rpc(ada, 'share_year', { p_year: YEAR, p_on: false });
		await expect(db.rpc(null, 'years_around', { p_year: YEAR })).rejects.toThrow(/permission denied/);
	});
});

describe('the first of January', () => {
	const kinds = async (who: string, named = true) => (await db.rpc(who, 'list_notifications', { p_named: named })).items.filter((n: any) => n.kind === 'year').map((n: any) => n.title);
	const at = async (moment: string) => {
		const { rows } = await db.pg.query<{ def: string }>(`select pg_get_functiondef('public.year_is_here(integer)'::regprocedure) as def`);
		await db.pg.exec(rows[0].def.replace(/now\(\)|timestamptz '[^']+'/g, `timestamptz '${moment}'`));
	};
	const told = async (who: string, year = YEAR - 1) => (await db.rpc(who, 'year_is_here', { p_year: year })).told;

	it('tells whoever did something, once and only then', async () => {
		await log(ada, 'Last year', `${YEAR - 1}-06-01`);
		await at(`${YEAR - 1}-12-31T09:00Z`);
		expect(await told(ada)).toBe(false);
		// New Year in Kiribati.
		await at(`${YEAR - 1}-12-31T11:00Z`);
		expect(await told(ada)).toBe(true);
		await at(`${YEAR}-01-07T20:00Z`);
		expect(await told(ada)).toBe(false);
		expect(await told(bob)).toBe(false);
		expect(await told(ada, YEAR - 2)).toBe(false);
		await log(bob, 'Last year', `${YEAR - 1}-06-01`);
		await at(`${YEAR}-01-20T09:00Z`);
		expect(await told(bob)).toBe(false);
		expect(await kinds(ada)).toEqual([String(YEAR - 1)]);
		expect(await kinds(ada, false)).toEqual([]);
		expect(await kinds(bob)).toEqual([]);
	});

	it('is not for anybody signed out', async () => {
		await expect(db.rpc(null, 'year_is_here', { p_year: YEAR - 1 })).rejects.toThrow(/permission denied/);
	});
});
