import { beforeAll, describe, expect, it } from 'vitest';
import { smallCopy, pictureSize, srcset } from '../src/lib/pictures';
import { describe as describePage, isInside } from '../src/lib/server/page-info';
import { createDb, type Db } from './support/db';

let db: Db;
let ada: string;
let bert: string;
const essay = (who: string, title: string, content: string, isPublic = true, id: string | null = null) =>
	db.rpc(who, 'save_essay', { p_id: id, p_title: title, p_content: content, p_is_public: isPublic });
const cover = (value: unknown) => (value === null ? null : JSON.stringify(value));
const plain = async (text: string) => (await db.pg.query<{ t: string }>('select public.essay_plaintext($1) as t', [text])).rows[0].t;

beforeAll(async () => {
	db = await createDb();
	[ada, bert] = [await db.user('ada'), await db.user('bert')];
});

describe('covers', () => {
	it('shows everywhere an essay does, and leaves the revision alone', async () => {
		const made = await essay(ada, 'With a cover', 'Some words about language.');
		const wanted = { url: 'https://p.test/a.jpg', x: 20, y: 100, colors: ['#112233', '#112233', '#112233', '#112233', '#112233'] };
		expect(await db.rpc(ada, 'save_essay_cover', { p_id: made.id, p_cover: cover({ ...wanted, y: 400, extra: 'no' }) })).toEqual({ ok: true, cover: wanted });
		const own = await db.rpc(ada, 'get_own_essay', { p_id: made.id });
		expect(own).toMatchObject({ rev: made.rev, cover: wanted });
		expect((await db.rpc(null, 'get_essay', { p_username: 'ada', p_slug: made.slug })).cover).toEqual(wanted);
		expect((await db.rpc(null, 'feed_page')).items[0].cover).toEqual(wanted);
		expect((await db.rpc(null, 'list_essays', { p_username: 'ada' })).items[0].cover).toEqual(wanted);
		expect((await db.rpc(null, 'search_essays', { p_query: 'language' }))[0].cover).toEqual(wanted);
		expect((await db.rpc(ada, 'my_essays')).items[0].cover).toEqual(wanted);
		expect((await db.rpc(ada, 'export_own_data')).essays[0].cover).toEqual(wanted);
		expect(await db.rpc(ada, 'save_essay_cover', { p_id: made.id, p_cover: null })).toEqual({ ok: true, cover: null });
	});
	it('refuses other addresses and other people', async () => {
		const made = await essay(ada, 'Another', 'Text.');
		for (const url of ['http://p.test/a.jpg', 'javascript:alert(1)', 'https://p.test/a.jpg")x', ''])
			expect(await db.rpc(ada, 'save_essay_cover', { p_id: made.id, p_cover: cover({ url }) })).toMatchObject({ ok: false, field: 'cover' });
		expect(await db.rpc(bert, 'save_essay_cover', { p_id: made.id, p_cover: cover({ url: 'https://p.test/a.jpg' }) })).toMatchObject({ ok: false, error: 'not_found' });
		expect(await db.rpc(null, 'save_essay_cover', { p_id: made.id, p_cover: null }).catch(() => ({ ok: false }))).toMatchObject({ ok: false });
	});
});

describe('pictures', () => {
	const key = (n: number) => `images/${ada}/${String(n).padStart(24, 'a')}-10x10.webp`;
	const age = (days: number) => db.pg.query(`update public.uploads set created_at = now() - make_interval(days => $1), checked_at = null`, [days]);

	it('takes no more room for the same picture', async () => {
		expect(await db.rpc(ada, 'record_upload', { p_key: key(1), p_bytes: 100 })).toEqual({ ok: true, known: false });
		expect(await db.rpc(ada, 'record_upload', { p_key: key(1), p_bytes: 100 })).toEqual({ ok: true, known: true });
		expect((await db.pg.query('select sum(bytes)::int as n from public.uploads')).rows[0]).toEqual({ n: 100 });
	});
	it('lets go of what nothing uses, and only after a month', async () => {
		for (const n of [2, 3, 4, 5]) await db.rpc(ada, 'record_upload', { p_key: key(n), p_bytes: 100 });
		const used = await essay(ada, 'Pictures', `![](https://p.test/${key(2)})`);
		await db.rpc(ada, 'save_essay_cover', { p_id: used.id, p_cover: cover({ url: `https://p.test/${key(3)}` }) });
		// Only an earlier version still has this one.
		await essay(ada, 'Pictures', `![](https://p.test/${key(2)}) and ![](https://p.test/${key(4)})`, true, used.id);
		await essay(ada, 'Pictures', `![](https://p.test/${key(2)})`, true, used.id);
		await age(20);
		expect(await db.rpc(ada, 'sweep_uploads')).toEqual([]);
		await age(40);
		expect(await db.rpc(bert, 'sweep_uploads')).toEqual([]);
		expect((await db.rpc(ada, 'sweep_uploads')).sort()).toEqual([key(1), key(5)]);
		expect(await db.rpc(ada, 'sweep_uploads')).toEqual([]);
		expect((await db.pg.query('select key from public.uploads order by key')).rows.map((r: any) => r.key)).toEqual([key(2), key(3), key(4)]);
	});
	it('reads sizes from names', () => {
		const url = 'https://p.test/images/u/abc-1600x900s.webp';
		expect(pictureSize(url)).toEqual({ width: 1600, height: 900 });
		expect(smallCopy(url)).toBe('https://p.test/images/u/abc-1600x900s-640.webp');
		expect(srcset(url)).toContain('1600w');
		expect(pictureSize('https://p.test/cat.jpg')).toBeNull();
		expect(srcset('https://p.test/images/u/abc-300x200.webp')).toBeUndefined();
	});
});

describe('what a card says', () => {
	it('leaves out what is not prose, and never the end of the story', async () => {
		expect(await plain('Before.\n\nhttps://youtu.be/dQw4w9WgXcQ\n\n::: card\n![](https://i.test/a.png)\n[Title](https://e.com "About")\n:::\n\nBetween.\n\n::: card\n[Two](https://e.com)\n:::\n\nAfter.')).toBe('Before. Between. After.');
		expect(await plain('> [!warning]- Mind the gap\n> Below it.')).toBe('Mind the gap Below it.');
		expect(await plain('The butler ||did it|| in the ![x](https://i.test/a.png){.wide} hall, a &#124;&#124; b')).toBe('The butler … in the hall, a || b');
		expect(await plain('See https://example.com for more')).toBe('See https://example.com for more');
	});
});

describe('looking up a link', () => {
	it('never looks inside', () => {
		for (const ip of ['127.0.0.1', '10.1.2.3', '169.254.169.254', '192.168.0.1', '172.20.0.1', '0.0.0.0', '::1', 'fd00::1', 'fe80::1', '::ffff:127.0.0.1', '::ffff:a00:1', 'nonsense']) expect(isInside(ip), ip).toBe(true);
		for (const ip of ['1.1.1.1', '142.250.1.1', '2606:4700::1111']) expect(isInside(ip), ip).toBe(false);
	});
	it('reads what a page says about itself', () => {
		const page = describePage(`<head><title>Plain &amp; simple</title><meta content='It&#39;s "good"' property="og:description"><meta name=description content="Other"><meta property="og:image" content="/pic.png?a=1&amp;b=2"></head>`, 'https://e.com/x/y');
		expect(page).toEqual({ href: 'https://e.com/x/y', title: 'Plain & simple', description: 'It\'s "good"', image: 'https://e.com/pic.png?a=1&b=2' });
		expect(describePage('<meta property="og:image" content="javascript:alert(1)">', 'https://e.com').image).toBeNull();
	});
});
