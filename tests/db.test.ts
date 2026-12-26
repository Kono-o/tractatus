import { beforeAll, describe, expect, it } from 'vitest';
import { shortAddress } from '../src/lib/address';
import { createDb, type Db } from './support/db';

const BOOK = 'OL45804W';

function logArgs(over: Record<string, unknown> = {}) {
	return {
		p_id: null, p_book_id: BOOK, p_title: 'Fantastic Mr Fox', p_author: 'Roald Dahl',
		p_cover_url: null, p_rating: null, p_liked: null, p_reread: false, p_review: null,
		p_start_date: null, p_end_date: null, ...over
	};
}

function essayArgs(over: Record<string, unknown> = {}) {
	return {
		p_id: null, p_title: 'On Silence', p_content: 'Whereof one cannot speak.',
		p_is_public: null, p_expected_rev: null, p_client_id: null, ...over
	};
}

let db: Db;
let ada: string;
let bob: string;

beforeAll(async () => {
	db = await createDb();
	ada = await db.user('ada');
	bob = await db.user('bob');
});

const scalar = async (sql: string, params: unknown[] = []) =>
	Object.values((await db.pg.query<Record<string, any>>(sql, params)).rows[0])[0];

describe('text helpers', () => {
	const plain = (md: string) => scalar('select public.essay_plaintext($1)', [md]);

	it('keeps words and drops notation', async () => {
		expect(await plain('# Title\n\nSome **bold** and *it* with [a link](https://x.y/z).')).toBe(
			'Title Some bold and it with a link.'
		);
		expect(await plain('> quoted\n> more\n\n- one\n- [x] two\n3. three')).toBe('quoted more one two three');
		expect(await plain('H~2~O and x^2^ and ==marked== and ~~gone~~ `code`')).toBe('H2O and x2 and marked and gone code');
		expect(await plain('Fact.[^1]\n\n[^1]: Source here.')).toBe('Fact. Source here.');
		expect(await plain('a ![alt](https://i.mg/x.png) b')).toBe('a b');
		expect(await plain('::: center\nhello\n:::')).toBe('hello');
	});

	it('drops each code and math block without eating the prose between them', async () => {
		expect(await plain('one\n\n```js\nlet a\n```\n\ntwo\n\n```\nb\n```\n\nthree')).toBe('one two three');
		expect(await plain('one $$x^2$$ two $y$ costs $5 and $10')).toBe('one two y costs $5 and $10');
	});

	it('leaves ordinary punctuation alone', async () => {
		expect(await plain('snake_case_name and 3 \\* 4 &amp; 2 < 5')).toBe('snake_case_name and 3 * 4 & 2 < 5');
	});

	it('makes slugs that satisfy the column constraint', async () => {
		const slug = (t: string) => scalar('select public.slugify($1)', [t]);
		expect(await slug('Foo - Bar -- Baz')).toBe('foo-bar-baz');
		expect(await slug("Don't “Stop” Café Ünïcode")).toBe('dont-stop-cafe-unicode');
		expect(await slug('')).toBe('untitled');
		expect(await slug('日本')).toBe('untitled');
		expect(await slug('a'.repeat(99) + ' b c d')).toMatch(/^[a-z0-9]+(-[a-z0-9]+)*$/);
	});
});

describe('save_essay', () => {
	it('rejects a signed-out caller at the grant, before the body runs', async () => {
		await expect(db.rpc(null, 'save_essay', essayArgs())).rejects.toThrow(/permission denied/);
	});

	it('gives an essay its address when it is first published, and leaves it there', async () => {
		const a = await db.rpc(ada, 'save_essay', essayArgs({ p_title: '' }));
		expect(a).toMatchObject({ ok: true, slug: expect.stringMatching(/^draft-[a-z0-9]{8}$/), title: '', isPublic: false, rev: 0 });
		const b = await db.rpc(ada, 'save_essay', essayArgs({ p_id: a.id, p_title: 'First - Title', p_expected_rev: a.rev }));
		expect(b).toMatchObject({ ok: true, slug: a.slug, rev: 1 });
		const c = await db.rpc(ada, 'save_essay', essayArgs({ p_id: a.id, p_title: 'First - Title', p_is_public: true, p_expected_rev: 1 }));
		expect(c).toMatchObject({ ok: true, isPublic: true, slug: 'first-title' });
		expect(c.publishedAt).toBeTruthy();
		const d = await db.rpc(ada, 'save_essay', essayArgs({ p_id: a.id, p_title: 'Renamed', p_expected_rev: c.rev }));
		expect(d).toMatchObject({ ok: true, slug: 'first-title', title: 'Renamed', isPublic: true });
	});

	it('reports a conflict with the server copy instead of overwriting', async () => {
		const a = await db.rpc(ada, 'save_essay', essayArgs({ p_title: 'Conflict' }));
		await db.rpc(ada, 'save_essay', essayArgs({ p_id: a.id, p_title: 'Conflict', p_content: 'tab one', p_expected_rev: a.rev }));
		const r = await db.rpc(ada, 'save_essay', essayArgs({ p_id: a.id, p_title: 'Conflict', p_content: 'tab two', p_expected_rev: a.rev }));
		expect(r).toMatchObject({ ok: false, error: 'conflict', serverContent: 'tab one' });
	});

	it('does not create a duplicate when a create is retried', async () => {
		const id = crypto.randomUUID();
		const a = await db.rpc(ada, 'save_essay', essayArgs({ p_client_id: id, p_title: 'Retry' }));
		const b = await db.rpc(ada, 'save_essay', essayArgs({ p_client_id: id, p_title: 'Retry' }));
		expect(b).toMatchObject({ ok: true, id: a.id, rev: a.rev });
		const theft = await db.rpc(bob, 'save_essay', essayArgs({ p_client_id: id, p_title: 'Mine now' }));
		expect(theft.ok).toBe(false);
	});

	it('will not publish without a title and a body', async () => {
		expect(await db.rpc(ada, 'save_essay', essayArgs({ p_title: ' ', p_is_public: true }))).toMatchObject({ error: 'validation', field: 'title' });
		expect(await db.rpc(ada, 'save_essay', essayArgs({ p_content: ' \n', p_is_public: true }))).toMatchObject({ error: 'validation', field: 'content' });
	});

	it('keeps drafts private and other people out', async () => {
		const d = await db.rpc(ada, 'save_essay', essayArgs({ p_title: 'Secret Draft' }));
		expect(await db.rpc(null, 'get_essay', { p_username: 'ada', p_slug: d.slug })).toBeNull();
		expect(await db.rpc(bob, 'get_own_essay', { p_id: d.id })).toBeNull();
		expect(await db.rpc(bob, 'save_essay', essayArgs({ p_id: d.id }))).toMatchObject({ error: 'not_found' });
		expect(await db.rpc(bob, 'delete_essay', { p_id: d.id })).toMatchObject({ error: 'not_found' });
		const mine = await db.rpc(ada, 'list_essays', { p_username: 'ada', p_include_drafts: true });
		const theirs = await db.rpc(bob, 'list_essays', { p_username: 'ada', p_include_drafts: true });
		expect(mine.items.some((e: any) => e.id === d.id)).toBe(true);
		expect(theirs.items.some((e: any) => e.id === d.id)).toBe(false);
	});
});

describe('addresses', () => {
	const publish = (as: string, title: string) => db.rpc(as, 'save_essay', essayArgs({ p_title: title, p_is_public: true }));
	const read = (username: string, slug: string) => db.rpc(null, 'get_essay', { p_username: username, p_slug: slug });

	it('are short, end with a whole word and agree with what the page shows', async () => {
		const titles = [
			'On writing', 'Untitled', '日本', 'Straße, ærø & “œuvre”', 'x'.repeat(90), 'C++',
			'A very long title about the many things that can go wrong when somebody writes one', 'Everything there is to say about the time that we spent in the',
			'What we talk about when we talk about the weather and the sea'
		];
		for (const title of titles) {
			const made = (await db.rpc(null, 'short_address', { p_title: title })) ?? '';
			expect(made, title).toBe(shortAddress(title));
			expect(made.length).toBeLessThanOrEqual(60);
		}
		expect(shortAddress(titles[6])).toBe('a-very-long-title-about-the-many-things-that-can-go-wrong');
		const { slug } = await publish(ada, '思考');
		expect(slug).toMatch(/^[b-z2-9]{6}$/);
	});

	it('are not held by drafts, and differ for two essays with one title', async () => {
		await db.rpc(ada, 'save_essay', essayArgs({ p_title: 'Same title' }));
		expect((await publish(ada, 'Same title')).slug).toBe('same-title');
		expect((await publish(ada, 'Same title')).slug).toBe('same-title-2');
		expect((await publish(bob, 'Same title')).slug).toBe('same-title');
		const later = await db.rpc(ada, 'save_essay', essayArgs({ p_title: 'Out of the drawer' }));
		expect(await db.rpc(ada, 'set_essay_visibility', { p_id: later.id, p_is_public: true })).toMatchObject({ ok: true, slug: 'out-of-the-drawer' });
	});

	it('never run out', async () => {
		const all = new Set<string>();
		for (let i = 0; i < 14; i++) all.add((await publish(bob, 'Again')).slug);
		expect(all.size).toBe(14);
	});

	it('can be chosen, and the one before leads there and to nothing else', async () => {
		const essay = await publish(ada, 'A first address');
		const move = (id: string, slug: string, as = ada) => db.rpc(as, 'save_essay_address', { p_id: id, p_slug: slug });
		expect(await move(essay.id, 'Shorter!')).toEqual({ ok: true, slug: 'shorter' });
		expect(await read('ada', 'a-first-address')).toMatchObject({ id: essay.id, slug: 'shorter' });
		expect(await read('ada', 'Shorter.)')).toMatchObject({ id: essay.id, slug: 'shorter' });
		// Nobody else gets the old one: a new essay goes around it, and asking for it is refused.
		const other = await publish(ada, 'A first address');
		expect(other.slug).toBe('a-first-address-2');
		expect(await move(other.id, 'a-first-address')).toMatchObject({ ok: false, field: 'slug' });
		expect(await move(other.id, 'shorter')).toMatchObject({ ok: false, field: 'slug' });
		expect(await move(other.id, '日本')).toMatchObject({ ok: false, field: 'slug' });
		expect(await move(essay.id, 'mine-now', bob)).toMatchObject({ error: 'not_found' });
		// It can go back, and once it is gone so are its addresses.
		expect(await move(essay.id, 'a-first-address')).toMatchObject({ slug: 'a-first-address' });
		expect(await read('ada', 'shorter')).toMatchObject({ slug: 'a-first-address' });
		await db.rpc(ada, 'delete_essay', { p_id: essay.id });
		expect(await read('ada', 'shorter')).toBeNull();
		expect(await move(other.id, 'shorter')).toMatchObject({ ok: true });
	});

	it('chosen for a draft is the one it is published at', async () => {
		const draft = await db.rpc(ada, 'save_essay', essayArgs({ p_title: 'Something long winded' }));
		await db.rpc(ada, 'save_essay_address', { p_id: draft.id, p_slug: 'winded' });
		expect(await db.rpc(ada, 'set_essay_visibility', { p_id: draft.id, p_is_public: true })).toMatchObject({ slug: 'winded' });
		expect(await read('ada', draft.slug)).toBeNull();
	});

	it('let a program find a draft by its title, if there is only one', async () => {
		const get = async (p_essay: string) => (await db.rpc(ada, 'my_essays', { p_essay })).items.map((e: any) => e.id);
		const draft = await db.rpc(ada, 'save_essay', essayArgs({ p_title: 'By its title' }));
		expect(await get('by-its-title')).toEqual([draft.id]);
		const twin = await db.rpc(ada, 'save_essay', essayArgs({ p_title: 'By its title' }));
		expect(await get('by-its-title')).toEqual([]);
		await db.rpc(ada, 'set_essay_visibility', { p_id: twin.id, p_is_public: true });
		expect(await get('by-its-title')).toEqual([twin.id]);
		await db.rpc(ada, 'save_essay_address', { p_id: twin.id, p_slug: 'elsewhere' });
		expect(await get('By-Its-Title')).toEqual([twin.id]);
	});

	it('survive a new name, which nobody else can take the old one of', async () => {
		const cleo = await db.user('cleo');
		const essay = await publish(cleo, 'Under a name');
		await db.rpc(cleo, 'rename_username', { p_new_username: 'cleopatra' });
		expect(await read('cleo', 'under-a-name')).toMatchObject({ id: essay.id, author: { username: 'cleopatra' } });
		expect(await db.rpc(null, 'public_profile', { p_username: 'Cleo' })).toMatchObject({ username: 'cleopatra' });
		expect(await db.rpc(null, 'is_username_available', { p_username: 'cleo' })).toBe(false);
		expect(await db.rpc(cleo, 'is_username_available', { p_username: 'cleo' })).toBe(true);
		await expect(db.user('cleo')).rejects.toThrow(/already taken/);
		await expect(db.rpc(bob, 'rename_username', { p_new_username: 'cleo' })).rejects.toThrow(/already taken/);
		await db.rpc(cleo, 'rename_username', { p_new_username: 'cleo' });
		expect(await db.rpc(null, 'public_profile', { p_username: 'cleopatra' })).toMatchObject({ username: 'cleo' });
		for (const name of ['cleo1', 'cleo2', 'cleo3', 'cleo4', 'cleo5']) await db.rpc(cleo, 'rename_username', { p_new_username: name });
		// Five are kept: the oldest is anybody's again.
		expect(await db.rpc(null, 'is_username_available', { p_username: 'cleopatra' })).toBe(true);
		expect(await db.rpc(null, 'is_username_available', { p_username: 'cleo4' })).toBe(false);
		await expect(db.rpc(null, 'is_username_available', { p_username: 'tag' })).resolves.toBe(false);
	});

	it('of lists are short too', async () => {
		const save = (title: string) => db.rpc(ada, 'save_list', { p_id: null, p_title: title, p_description: '', p_ranked: false, p_public: true, p_books: [] });
		expect((await save('Everything that I would like somebody to have read before we have dinner')).slug.length).toBeLessThanOrEqual(60);
		expect((await save('本')).slug).toMatch(/^[b-z2-9]{6}$/);
	});
});

describe('save_reading_log', () => {
	it('never overwrites a review it was not asked to edit', async () => {
		const a = await db.rpc(bob, 'save_reading_log', logArgs({ p_review: 'Loved it', p_rating: 4.5, p_end_date: '2024-03-01' }));
		expect(a).toMatchObject({ ok: true, rating: 4.5, endDate: '2024-03-01', startDate: '2024-03-01' });
		const again = await db.rpc(bob, 'save_reading_log', logArgs({ p_book_id: `/works/${BOOK}` }));
		expect(again).toMatchObject({ ok: false, error: 'exists', log: { id: a.id, review: 'Loved it' } });
		const edit = await db.rpc(bob, 'save_reading_log', logArgs({ p_id: a.id, p_review: 'Still good', p_rating: 4 }));
		expect(edit).toMatchObject({ ok: true, review: 'Still good', rating: 4, endDate: null });
	});

	it('answers bad dates and ratings with a message', async () => {
		const bad = (o: object) => db.rpc(ada, 'save_reading_log', logArgs(o as any));
		expect(await bad({ p_end_date: '2024-02-31' })).toMatchObject({ error: 'validation', field: 'endDate' });
		expect(await bad({ p_start_date: '2999-01-01' })).toMatchObject({ error: 'validation', field: 'startDate' });
		expect(await bad({ p_start_date: '2024-02-02', p_end_date: '2024-02-01' })).toMatchObject({ error: 'validation', field: 'endDate' });
		expect(await bad({ p_rating: 4.2 })).toMatchObject({ error: 'validation', field: 'rating' });
		expect(await bad({ p_book_id: 'nope' })).toMatchObject({ error: 'validation', field: 'book' });
	});

	it('serves a shareable review and drops unsafe covers', async () => {
		await db.rpc(ada, 'save_reading_log', logArgs({ p_cover_url: 'javascript:alert(1)', p_review: 'Clever fox' }));
		const log = await db.rpc(null, 'get_log', { p_username: 'ada', p_book_id: BOOK });
		expect(log).toMatchObject({ review: 'Clever fox', coverUrl: null, author: { username: 'ada' } });
		expect(await db.rpc(null, 'get_log', { p_username: 'nobody', p_book_id: BOOK })).toBeNull();
	});
});

describe('feed, profile and search', () => {
	it('sends the opening of an essay, not the essay', async () => {
		const para = 'word '.repeat(120).trim();
		expect(await scalar('select public.essay_lead($1)', ['> short'])).toBe('> short');
		expect(await scalar('select public.essay_lead($1)', [[para, para, para].join('\n\n')])).toBe(para);
		expect(await scalar('select length(public.essay_lead($1))', ['x'.repeat(5000)])).toBe(1200);
	});

	it('pages through the feed without skipping or repeating', async () => {
		const u = await db.user('pager');
		for (let i = 0; i < 7; i++) await db.rpc(u, 'save_essay', essayArgs({ p_title: `Page ${i}`, p_is_public: true }));
		// Same-instant rows are the case the old millisecond cursor lost.
		await db.pg.query(`update public.essays set published_at = '2026-01-01T00:00:00.123456Z' where user_id = $1`, [u]);
		const seen: string[] = [];
		let cursor: string | null = null;
		for (let guard = 0; guard < 50; guard++) {
			const page: any = await db.rpc(null, 'feed_page', { p_limit: 3, p_cursor: cursor, p_kind: 'essay' });
			seen.push(...page.items.map((i: any) => i.id));
			if (!page.hasMore) break;
			cursor = page.nextCursor;
		}
		expect(new Set(seen).size).toBe(seen.length);
		expect(seen.length).toBe(Number(await scalar('select count(*) from public.essays where is_public')));
	});

	it('shows a shelf size to visitors but not the shelf', async () => {
		await db.rpc(ada, 'add_to_shelf', { p_book_id: BOOK, p_title: 'Fox', p_author: null, p_cover_i: null, p_first_publish_year: 1970 });
		expect(await db.rpc(null, 'public_profile', { p_username: 'ADA' })).toMatchObject({ username: 'ada', shelfCount: 1 });
		await expect(db.rpc(null, 'get_own_shelf')).rejects.toThrow(/permission denied/);
		expect((await db.rpc(bob, 'book_page', { p_book_id: BOOK })).onShelf).toBe(false);
	});

	it('finds partial words, quoted phrases and readers', async () => {
		await db.rpc(bob, 'save_essay', essayArgs({ p_title: 'Wittgenstein’s Ladder', p_content: 'Throw away the ladder.', p_is_public: true }));
		const titles = async (q: string) => (await db.rpc(null, 'search_essays', { p_query: q })).map((e: any) => e.title);
		expect(await titles('wittg')).toContain('Wittgenstein’s Ladder');
		expect(await titles('"throw away"')).toContain('Wittgenstein’s Ladder');
		expect(await titles("'; drop table essays; --")).toEqual([]);
		expect(await titles('100%_')).toEqual([]);
		expect((await db.rpc(null, 'search_logs', { p_query: 'dah' })).length).toBeGreaterThan(0);
		expect((await db.rpc(null, 'search_readers', { p_query: '@ad' }))[0]).toMatchObject({ username: 'ada' });
		expect(await db.rpc(null, 'search_readers', { p_query: '' })).toEqual([]);
	});
});

describe('accounts', () => {
	it('moves the synthetic address on rename but never a real one', async () => {
		const s = await db.user('synth');
		const r = await db.user('realone', 'person@mail.test');
		await db.rpc(s, 'rename_username', { p_new_username: 'synth2' });
		await db.rpc(r, 'rename_username', { p_new_username: 'realtwo' });
		expect(await scalar('select email from auth.users where id = $1', [s])).toBe('tr_synth2@example.com');
		expect(await scalar('select email from auth.users where id = $1', [r])).toBe('person@mail.test');
		await expect(db.rpc(s, 'rename_username', { p_new_username: 'ada' })).rejects.toThrow(/taken/);
		await expect(db.rpc(s, 'rename_username', { p_new_username: 'settings' })).rejects.toThrow(/reserved/);
		await expect(db.rpc(s, 'rename_username', { p_new_username: 'keys' })).rejects.toThrow(/reserved/);
	});

	it('deletes everything only on the right confirmation', async () => {
		const u = await db.user('leaver');
		await db.rpc(u, 'save_essay', essayArgs());
		expect(await db.rpc(u, 'delete_own_account', { p_confirm: 'wrong' })).toMatchObject({ error: 'confirmation' });
		expect(await db.rpc(u, 'delete_own_account', { p_confirm: 'leaver' })).toMatchObject({ ok: true, removed: { essays: 1 } });
		expect(Number(await scalar('select count(*) from auth.users where id = $1', [u]))).toBe(0);
	});

	it('keeps long rate-limit windows alive while short ones churn', async () => {
		const u = await db.user('limited');
		for (let i = 0; i < 3; i++) await db.rpc(u, 'delete_own_account', { p_confirm: 'x' });
		await db.pg.query(`update public.rate_buckets set window_start = now() - interval '5 hours' where bucket = 'delete_account'`);
		await db.rpc(ada, 'save_essay', essayArgs());
		expect(await db.rpc(u, 'delete_own_account', { p_confirm: 'limited' })).toMatchObject({ error: 'rate_limited' });
	});

	it('exposes no internals to the API roles', async () => {
		await expect(db.rpc(ada, 'consume_bucket', { p_bucket: 'x', p_key: 'y', p_max: 1, p_window_seconds: 1 })).rejects.toThrow(/permission denied/);
		const { rows } = await db.pg.query(`
			select p.proname from pg_proc p
			where p.pronamespace = 'public'::regnamespace and p.prokind = 'f'
			  and not exists (select 1 from unnest(coalesce(p.proconfig, '{}')) c where c like 'search_path=%')`);
		expect(rows).toEqual([]);
	});
});

describe('upgrade path', () => {
	it('shortens what was long, frees what drafts held, and works without 0012', async () => {
		const old = await createDb({ through: '0011_library.sql' });
		await old.migrate('0013_api.sql');
		await old.migrate('0014_covers.sql');
		const u = await old.user('veteran');
		const title = 'The house that stood for a hundred years at the end of the road and then did not';
		const add = async (title: string, isPublic: boolean) => old.rpc(u, 'save_essay', essayArgs({ p_title: title, p_is_public: isPublic }));
		const [long, code, draft, plain] = [await add(title, true), await add('思考', true), await add('Notes', false), await add('Plain', true)];
		await old.pg.exec(`alter table public.essays disable trigger user; update public.essays set updated_at = '2020-01-01'; alter table public.essays enable trigger user;`);
		await old.migrate('0015_addresses.sql');
		const { rows } = await old.pg.query<any>(`select id, slug, extract(year from updated_at)::integer as year from public.essays`);
		const now = (essay: { id: string }) => rows.find((r) => r.id === essay.id).slug;
		expect(rows.every((r) => r.year === 2020)).toBe(true);
		expect(now(long)).toBe('the-house-that-stood-for-a-hundred-years-at-the-end');
		expect(now(code)).toMatch(/^[b-z2-9]{6}$/);
		expect(now(draft)).toMatch(/^draft-/);
		expect(now(plain)).toBe('plain');
		for (const essay of [long, code]) expect(await old.rpc(null, 'get_essay', { p_username: 'veteran', p_slug: essay.slug })).toMatchObject({ id: essay.id, slug: now(essay) });
		expect((await add('Notes', true)).slug).toBe('notes');
	}, 60_000);

	it('repairs derived text for existing rows without touching their dates', async () => {
		const old = await createDb({ through: '0008_feed_filter.sql' });
		const u = await old.user('veteran');
		await old.pg.query(
			`insert into public.essays (user_id, title, slug, content, is_public, updated_at) values ($1, 'T', 't', '**bold** [x](https://a.b)', true, '2020-01-01')`,
			[u]
		);
		await old.migrate('0009_hardening.sql');
		const { rows } = await old.pg.query<any>(`select excerpt, word_count, updated_at from public.essays`);
		expect(rows[0]).toMatchObject({ excerpt: 'bold x', word_count: 2 });
		expect(new Date(rows[0].updated_at).getUTCFullYear()).toBe(2020);
		// and the previous client's direct write still works until the cutover
		await old.pg.exec(`set role authenticated; set request.jwt.claim.sub = '${u}'; update public.essays set content = 'x', is_published = true; reset role;`);
		await old.migrate('0012_cutover.sql');
		await expect(
			old.pg.exec(`set role authenticated; update public.essays set content = 'y';`)
		).rejects.toThrow(/permission denied/);
	});
});
