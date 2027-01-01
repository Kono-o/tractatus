/**
 * The answers shown at /developers, asked for in earnest. Each call in the table is made as its example
 * says, and what comes back has to have the shape that is on show there.
 *
 * After the API has changed: WRITE=1 npx vitest run tests/api-answers.test.ts
 */
import { createHash } from 'node:crypto';
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { afterAll, beforeAll, expect, it, vi } from 'vitest';
import { THINGS, type Kind, type ThingId } from '../src/lib/api/things';
import { ENDPOINTS, exampleUrl, type Endpoint, type EndpointId } from '../src/lib/api/v1';
import { handle } from '../src/lib/server/api';
import { fetcherFor } from './support/api';
import { createDb } from './support/db';

vi.mock('$env/static/public', () => ({ PUBLIC_SUPABASE_URL: 'https://db.test', PUBLIC_SUPABASE_ANON_KEY: 'anon' }));

const FILE = fileURLToPath(new URL('../src/lib/api/answers.json', import.meta.url));
const ORIGIN = 'https://tractatus-opal.vercel.app';
/** The id that stands in the examples of the table. */
const SHOWN = ENDPOINTS.save.params!.id.example!;
// Generate activity on the same date as the published examples.
vi.useFakeTimers({ toFake: ['Date'] });
vi.setSystemTime(new Date('2026-04-23T12:00:00Z'));
afterAll(() => vi.useRealTimers());

const TODAY = new Date().toISOString().slice(0, 10);
/** Late in the day it is that already for a year that is shared from further east. */
const TOMORROW = new Date(Date.now() + 86_400_000).toISOString().slice(0, 10);
const YESTERDAY = new Date(Date.now() - 86_400_000).toISOString().slice(0, 10);

const CATALOGUE = [
	{ key: '/works/OL893414W', title: 'Dune', author_name: ['Frank Herbert'], author_key: ['OL79034A'], cover_i: 11481354, first_publish_year: 1965, edition_count: 156, description: 'A family is sent to rule a desert planet, the only place where the most valuable thing in the empire can be found.', subjects: ['Science fiction', 'Deserts', 'Ecology'] },
	{ key: '/works/OL35989W', title: 'Ethics', author_name: ['Benedictus de Spinoza'], author_key: ['OL33963A'], cover_i: 103390, first_publish_year: 1677, edition_count: 76 },
	{ key: '/works/OL98130W', title: 'Thus Spoke Zarathustra', author_name: ['Friedrich Nietzsche'], author_key: ['OL20157A'], cover_i: 11161281, first_publish_year: 1883, edition_count: 556, isbn: '9780140441185' },
	{ key: '/works/OL98174W', title: 'Beyond Good and Evil', author_name: ['Friedrich Nietzsche'], author_key: ['OL20157A'], cover_i: 14444933, first_publish_year: 1886, edition_count: 415 },
	{ key: '/works/OL1410381W', title: 'Tractatus Logico-Philosophicus', author_name: ['Ludwig Wittgenstein'], author_key: ['OL145574A'], cover_i: 5415771, first_publish_year: 1921, edition_count: 212 },
	{ key: '/works/OL77609W', title: 'Being and Time', author_name: ['Martin Heidegger'], author_key: ['OL39465A'], cover_i: 15221434, first_publish_year: 1927, edition_count: 115 },
	{ key: '/works/OL1445824W', title: 'The Ego and Its Own', author_name: ['Max Stirner'], author_key: ['OL151683A'], cover_i: 7261395, first_publish_year: 1844, edition_count: 123 }
];

type Answer = { status: number; body: any };
const answers = {} as Record<EndpointId, Answer>;

beforeAll(async () => {
	const db = await createDb();
	const fetcher = fetcherFor(db, CATALOGUE);
	const people = { ada: await db.user('ada'), bertrand: await db.user('bertrand'), gottlob: await db.user('gottlob') };
	const keys = Object.fromEntries(
		await Promise.all(Object.entries(people).map(async ([name, id]) => [name, (await db.rpc(id, 'create_api_key', { p_name: 'docs', p_write: true })).key]))
	) as Record<keyof typeof people, string>;
	const ask = async (method: string, url: string, body?: unknown, by: keyof typeof people | null = 'ada'): Promise<Answer> => {
		// Preserve insertion order in lists sorted by the time of each call.
		vi.setSystemTime(Date.now() + 1000);
		const request = new Request(url.startsWith('http') ? url : `${ORIGIN}/api/v1${url}`, {
			method, headers: by ? { authorization: `Bearer ${keys[by]}` } : {}, body: body === undefined ? undefined : JSON.stringify(body)
		});
		const response = await handle(request, new URL(request.url), fetcher);
		const answer = { status: response.status, body: await response.json() };
		if (!response.ok) throw new Error(`${method} ${url}: ${JSON.stringify(answer.body)}`);
		return answer;
	};

	// A small library for it to be about.
	await ask('PATCH', '/me', { bio: 'Reads slowly.', link: 'example.com/ada', favorites: ['Tractatus Logico-Philosophicus'] });
	const essay = (await ask('POST', '/me/essays', { title: 'On the limits of language', content: 'The limits of my language mean the limits of my world.', tags: ['philosophy', 'language'], summary: 'Where words run out.', isPublic: true })).body;
	const theirs = (await ask('POST', '/me/essays', { title: 'On denoting', content: 'The present king of France is bald. Or is he? The question depends on language.', tags: ['philosophy'], isPublic: true }, 'bertrand')).body;
	await ask('POST', '/me/diary', { book: 'The Ego and Its Own', page: 120, pageCount: 379, startDate: 'yesterday' });
	await ask('POST', '/me/diary', { book: 'Tractatus Logico-Philosophicus', rating: 5, review: 'Seven sentences, and it took me a week.', startDate: '2026-03-01', endDate: '2026-03-08', pageCount: 166 });
	const review = (await ask('POST', '/me/diary', { book: 'Dune', rating: 4, review: 'Long, and worth it.' }, 'bertrand')).body;
	await ask('POST', '/me/shelf', { book: 'Beyond Good and Evil' });
	await ask('POST', '/me/lists', { title: 'Ladders to throw away', description: 'Climb them first.', ranked: true, books: [{ book: 'Tractatus Logico-Philosophicus', note: 'Of course.' }, 'Being and Time'] });
	await ask('PUT', '/me/following/ada', undefined, 'bertrand');
	await ask('PUT', `/essays/${essay.id}/like`, undefined, 'bertrand');
	await ask('POST', `/essays/${essay.id}/comments`, { body: 'And what lies beyond them?' }, 'bertrand');
	await ask('POST', `/essays/${theirs.id}/comments`, { body: 'He is wearing a wig.' }, 'gottlob');
	await ask('PUT', `/reviews/${review.id}/like`, undefined, 'gottlob');

	// What has to be asked about something other than Bertrand's essay.
	const instead: Partial<Record<EndpointId, () => string>> = {
		version: () => answers.versions.body.items[0].id,
		deleteComment: () => answers.comment.body.id
	};
	const ids = Object.keys(ENDPOINTS) as EndpointId[];
	const deletes = ids.filter((id) => ENDPOINTS[id].method === 'DELETE');
	// Some have something to say only after others, and whoever is blocked cannot be liked.
	const last: EndpointId[] = ['versions', 'version', 'goals', 'me', 'stats', 'year', 'saved', 'changes', 'export'];
	const final: EndpointId[] = ['block', 'blocks', 'unblock'];
	const inOrder = [...ids.filter((id) => ![...deletes, ...last, ...final].includes(id)), ...last, ...deletes.filter((id) => !final.includes(id)).reverse(), ...final];
	for (const id of inOrder) {
		const e = ENDPOINTS[id];
		const url = exampleUrl(ORIGIN, e).replace(SHOWN, instead[id]?.() ?? theirs.id);
		// Following has to come before their feed, as it would in life.
		if (id === 'myFeed') await ask('PUT', '/me/following/bertrand');
		answers[id] = await ask(e.method, url, e.example, e.access === 'public' && e.method === 'GET' ? null : 'ada');
	}
	// Of the long ones, one of each is enough to see what it is like.
	for (const id of ['changes', 'export'] as const) for (const [name, value] of Object.entries(answers[id].body)) if (Array.isArray(value)) answers[id].body[name] = value.slice(0, 1);
	for (const { body } of Object.values(answers)) if (Array.isArray(body.items) && !('total' in body)) body.items = body.items.slice(0, 2);

	// Other ids and another day each time, so what is written down has its own.
	const known = new Map<string, string>([[theirs.id, SHOWN]]);
	const uuid = (real: string) => {
		if (!known.has(real)) {
			const h = createHash('sha1').update(`tractatus ${known.size}`).digest('hex');
			known.set(real, `${h.slice(0, 8)}-${h.slice(8, 12)}-4${h.slice(13, 16)}-a${h.slice(17, 20)}-${h.slice(20, 32)}`);
		}
		return known.get(real)!;
	};
	let minutes = 0;
	const moments = new Map<string, string>();
	const moment = (real: string, rest: string) => {
		if (!moments.has(real)) moments.set(real, new Date(Date.UTC(2026, 3, 23, 9, 12 + 7 * minutes++, 41)).toISOString().slice(0, 19));
		return moments.get(real)! + rest;
	};
	for (const id of ids) {
		answers[id].body = JSON.parse(
			JSON.stringify(answers[id].body)
				.replace(/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/g, uuid)
				.replace(/(\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d)((?:\.\d+)?(?:Z|[+-]\d\d:\d\d))/g, (all, real, rest) => (real.startsWith(TODAY) ? moment(real, rest) : all))
				.replaceAll(TOMORROW, '2026-04-23')
				.replaceAll(TODAY, '2026-04-23')
				.replaceAll(YESTERDAY, '2026-04-22')
		);
	}
	if (process.env.WRITE) writeFileSync(FILE, `{\n${ids.map((id) => `${JSON.stringify(id)}: ${JSON.stringify(answers[id])}`).join(',\n')}\n}\n`);
}, 120_000);

/** Names and kinds, without what is in them. */
function shape(value: any): unknown {
	if (Array.isArray(value)) return [...new Set(value.map((v) => JSON.stringify(shape(v))))].sort();
	if (value === null || typeof value !== 'object') return value === null ? 'null' : typeof value;
	return Object.fromEntries(Object.keys(value).sort().map((k) => [k, shape(value[k])]));
}

it('answers as the documentation says it does', () => {
	expect(existsSync(FILE)).toBe(true);
	const shown = JSON.parse(readFileSync(FILE, 'utf8'));
	expect(Object.keys(shown).sort()).toEqual(Object.keys(ENDPOINTS).sort());
	for (const id of Object.keys(ENDPOINTS) as EndpointId[]) {
		expect([id, shown[id].status, shape(shown[id].body)]).toEqual([id, answers[id].status, shape(answers[id].body)]);
	}
});

const LOOKS = {
	text: (v) => typeof v === 'string', number: (v) => typeof v === 'number', boolean: (v) => typeof v === 'boolean',
	date: (v) => /^\d{4}-\d\d-\d\d$/.test(v), time: (v) => !Number.isNaN(Date.parse(v)) && v.length > 10, id: (v) => /^[0-9a-f-]{36}$/.test(v), link: (v) => URL.canParse(v),
	words: (v) => Array.isArray(v) && v.every((w) => typeof w === 'string'), numbers: (v) => Array.isArray(v) && v.every((n) => typeof n === 'number'),
	object: (v) => typeof v === 'object' && !Array.isArray(v), objects: (v) => Array.isArray(v) && v.every((o) => typeof o === 'object')
} satisfies Partial<Record<Kind, (value: any) => boolean>>;

it('sends only what is described, and nothing described is missing', () => {
	const seen = new Map<ThingId, Set<string>>(Object.keys(THINGS).map((id) => [id as ThingId, new Set()]));
	const check = (value: any, thing: ThingId, where: string) => {
		for (const [name, inside] of Object.entries<any>(value)) {
			const place = `${where} ${thing}.${name}`;
			const property = THINGS[thing].fields[name];
			expect(property, `${place} is not described`).toBeDefined();
			seen.get(thing)!.add(name);
			const [kind, , of] = property;
			if (inside === null) {
				expect(kind.endsWith('?'), `${place} can be null`).toBe(true);
				continue;
			}
			expect(LOOKS[kind.replace('?', '') as keyof typeof LOOKS](inside), `${place} should be ${kind}, and is ${JSON.stringify(inside)}`).toBe(true);
			if (of) for (const one of Array.isArray(inside) ? inside : [inside]) check(one, of, place);
		}
	};
	const feed = (items: any[], where: string) => items.forEach((item) => check(item, item.kind === 'log' ? 'entry' : 'essay', where));
	for (const [id, e] of Object.entries(ENDPOINTS) as [EndpointId, Endpoint][]) {
		const { body } = answers[id];
		if (e.gives) for (const one of e.many ? body.items : [body]) check(one, e.gives, id);
		if (id === 'myFeed' || id === 'feed') feed(body.items, id);
		if (id === 'search') body.items.forEach((item: any) => check(item, 'essay', id));
	}
	for (const [id, names] of seen) expect([id, Object.keys(THINGS[id].fields).filter((name) => !names.has(name))]).toEqual([id, []]);
});
