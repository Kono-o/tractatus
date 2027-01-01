/**
 * A throwaway Supabase on localhost: the real migrations in an in-memory Postgres, the RPC
 * endpoint, and enough of the auth API to sign up and in. Nothing here can reach production.
 *
 *   npm run dev:mock        # this server, plus the app pointed at it
 *
 * Sign in as ada, bertrand or gottlob with the password "password".
 */
import { createServer, type IncomingMessage } from 'node:http';
import { pathToFileURL } from 'node:url';
import { createDb } from '../tests/support/db.ts';
import { newSecret, totp } from '../tests/support/totp.ts';

const PORT = Number(process.env.MOCK_PORT ?? 54321);
const db = await createDb();
let queue: Promise<unknown> = Promise.resolve();
/** PGlite is one connection. */
const serial = <T>(run: () => Promise<T>): Promise<T> => {
	const next = queue.then(run, run);
	queue = next.catch(() => {});
	return next;
};

const b64 = (value: object) => Buffer.from(JSON.stringify(value)).toString('base64url');
const token = (id: string, session: string, aal: string) => `${b64({ alg: 'HS256', typ: 'JWT' })}.${b64({ sub: id, role: 'authenticated', session_id: session, aal, exp: Math.floor(Date.now() / 1000) + 3600 })}.mock`;
const claims = (request: IncomingMessage): { sub?: string; session_id?: string; aal?: string } => {
	try {
		return JSON.parse(Buffer.from(request.headers.authorization!.split('.')[1], 'base64url').toString());
	} catch {
		return {};
	}
};

async function userBy(column: 'id' | 'email', value: string) {
	const { rows } = await db.pg.query<{ id: string; email: string; created_at: Date }>(`select id, email, created_at from auth.users where ${column} = $1`, [value]);
	const row = rows[0];
	if (!row) return undefined;
	const { rows: factors } = await db.pg.query(`select id, friendly_name, factor_type, status, created_at, updated_at from auth.mfa_factors where user_id = $1 order by created_at`, [row.id]);
	return { ...(factors.length && { factors }), id: row.id, email: row.email, aud: 'authenticated', role: 'authenticated', created_at: row.created_at, app_metadata: { provider: 'email' }, user_metadata: {}, identities: [{ id: row.id, provider: 'email' }] };
}
/** The session is its own refresh token. */
const tokens = (user: { id: string }, session: string, aal = 'aal1') => ({ access_token: token(user.id, session, aal), refresh_token: session, token_type: 'bearer', expires_in: 3600, expires_at: Math.floor(Date.now() / 1000) + 3600, user });
async function begin(user: { id: string }, agent = '') {
	const { rows } = await db.pg.query<{ id: string }>('insert into auth.sessions (user_id, user_agent) values ($1, $2) returning id', [user.id, agent]);
	return tokens(user, rows[0].id);
}

/** In the database, as Supabase does, because a recovery code changes it there. */
const setPassword = (id: string, password: string) =>
	db.pg.query(`update auth.users set encrypted_password = extensions.crypt($2, extensions.gen_salt('bf', 4)) where id = $1`, [id, password]);
const passwordMatches = async (id: string, password: string) =>
	(await db.pg.query<{ ok: boolean }>(`select encrypted_password = extensions.crypt($2, encrypted_password) as ok from auth.users where id = $1`, [id, password ?? ''])).rows[0]?.ok === true;

async function seed() {
	const people: Record<string, string> = {};
	for (const name of ['ada', 'bertrand', 'gottlob']) people[name] = await person(name);
	const essay = (who: string, title: string, content: string, isPublic = true) =>
		db.rpc(people[who], 'save_essay', { p_id: null, p_title: title, p_content: content, p_is_public: isPublic, p_expected_rev: null, p_client_id: crypto.randomUUID() });
	const prose = (n: number) =>
		Array.from({ length: n }, (_, i) => `Paragraph ${i + 1}. The world is everything that is the case, and what is the case is the existence of states of affairs. A picture is a fact, and a thought is a sentence with a sense.`).join('\n\n');
	for (let i = 1; i <= 18; i++) await essay(i % 2 ? 'bertrand' : 'gottlob', `Notes on denoting, part ${i}`, prose(1 + (i % 5)));
	await essay('ada', 'An unfinished thought', prose(2), false);
	await essay(
		'ada',
		'On the limits of language',
		`The limits of my language mean the limits of **my world**. What we *cannot* speak about we must pass over in silence.[^1]

> Whereof one cannot speak, thereof one must be silent.

## Pictures

We picture facts to ourselves. ==A picture is a model of reality.== See [the text](https://www.gutenberg.org/ebooks/5740).

- A name means an object
- A proposition has a sense
  - and only one

${prose(3)}

## Truth functions

Inline $\\neg (p \\land q)$ and on its own line:

$$
[\\bar p, \\bar\\xi, N(\\bar\\xi)]
$$

\`\`\`js
const nand = (p, q) => !(p && q);
\`\`\`

| p | q | p | 
|---|---|---|
| T | F | T |

${prose(4)}

## Silence

- [x] Read the preface
- [ ] Understand it

${prose(3)}

[^1]: Proposition 7, the last one.`
	);
	// Everything an essay can hold, for looking at.
	const pictures = {
		night: 'https://upload.wikimedia.org/wikipedia/commons/thumb/e/ea/Van_Gogh_-_Starry_Night_-_Google_Art_Project.jpg/1280px-Van_Gogh_-_Starry_Night_-_Google_Art_Project.jpg',
		wave: 'https://upload.wikimedia.org/wikipedia/commons/thumb/a/a5/Tsunami_by_hokusai_19th_century.jpg/1280px-Tsunami_by_hokusai_19th_century.jpg',
		harbour: 'https://upload.wikimedia.org/wikipedia/commons/thumb/5/54/Claude_Monet%2C_Impression%2C_soleil_levant.jpg/1280px-Claude_Monet%2C_Impression%2C_soleil_levant.jpg'
	};
	await essay(
		'ada',
		'Pictures of facts',
		`Two songs and a film to look at pictures by, and ||nobody dies at the end||.

https://open.spotify.com/track/4uLU6hMCjMI75M1A2tKUQC

![The wave](${pictures.wave} "The great wave, about 1831"){.wide}

> [!tip] Before you go
> Take the *late* train. It is empty after nine.

> [!warning]
> The third room is closed on Mondays.

> [!toggle]- What was in the third room
> Mostly chairs.

![](${pictures.night})
![](${pictures.harbour})

https://www.youtube.com/watch?v=aqz-KE-bpKQ

::: card
![](${pictures.wave})
[The Great Wave off Kanagawa](https://en.wikipedia.org/wiki/The_Great_Wave_off_Kanagawa "A woodblock print by Hokusai, made late in 1831.")
:::

::: card
![](https://covers.openlibrary.org/b/id/14444933-M.jpg)
[Beyond Good and Evil](/book/OL98174W "Friedrich Nietzsche")
:::

Then home.`,
		false
	);
	const books: [string, string, string, string | null, number][] = [
		['OL98174W', 'Beyond Good and Evil', 'Friedrich Nietzsche', 'https://covers.openlibrary.org/b/id/14444933-M.jpg', 4],
		['OL99844W', 'Critique of Pure Reason', 'Immanuel Kant', 'https://covers.openlibrary.org/b/id/8462052-M.jpg', 4.5],
		['OL1410380W', 'Philosophical Investigations', 'Ludwig Wittgenstein', 'https://covers.openlibrary.org/b/id/397102-M.jpg', 5],
		['OL608737W', 'The Foundations of Arithmetic', 'Gottlob Frege', null, 3.5]
	];
	let month = 1;
	for (const who of ['bertrand', 'ada']) {
		for (const [id, title, author, cover, rating] of books) {
			await db.rpc(people[who], 'save_reading_log', {
				p_id: null, p_book_id: id, p_title: title, p_author: author, p_cover_url: cover, p_rating: rating, p_liked: rating > 4 || null, p_reread: month % 3 === 0,
				p_review: month % 4 ? 'Shorter than I remembered and much angrier. The last page still lands exactly as it should, and I had forgotten how funny the middle is.' : '',
				p_start_date: null, p_end_date: `${month % 5 === 0 ? 2025 : 2026}-0${1 + (month % 8)}-1${month % 9}`
			});
			month++;
		}
	}
	for (const [id, title, author, cover, year] of [['OL35989W', 'Ethics', 'Baruch Spinoza', 103390, 1677], ['OL77609W', 'Being and Time', 'Martin Heidegger', 15221434, 1927], ['OL1183657W', 'The World as Will and Representation', 'Arthur Schopenhauer', null, 1818]] as const)
		await db.rpc(people.ada, 'add_to_shelf', { p_book_id: id, p_title: title, p_author: author, p_cover_i: cover, p_first_publish_year: year });

	// A little company.
	const { rows: [essayRow] } = await db.pg.query<{ id: string }>(`select id from essays where slug = 'on-the-limits-of-language'`);
	const { rows: [logRow] } = await db.pg.query<{ id: string }>(`select id from reading_logs where user_id = $1 limit 1`, [people.ada]);
	await db.rpc(people.ada, 'save_profile', {
		p_bio: 'Reads slowly. Writes about logic, language and the silence after both.', p_link: 'example.com/ada',
		p_favorites: JSON.stringify(books.map(([bookId, title, bookAuthor, coverUrl]) => ({ bookId, title, bookAuthor, coverUrl })))
	});
	for (const [who, whom] of [['bertrand', 'ada'], ['gottlob', 'ada'], ['ada', 'bertrand']]) await db.rpc(people[who], 'set_follow', { p_username: whom, p_on: true });
	for (const who of ['bertrand', 'gottlob']) await db.rpc(people[who], 'set_like', { p_kind: 'essay', p_id: essayRow.id, p_on: true });
	await db.rpc(people.bertrand, 'set_like', { p_kind: 'log', p_id: logRow.id, p_on: true });
	const { comment } = await db.rpc(people.bertrand, 'add_comment', { p_kind: 'essay', p_id: essayRow.id, p_body: 'Is the last proposition itself one of the things we must pass over in silence?' });
	for (const who of ['ada', 'gottlob']) await db.rpc(people[who], 'set_comment_like', { p_id: comment.id, p_on: true });
	await db.rpc(people.ada, 'set_comment_pin', { p_id: comment.id, p_on: true });
	await db.rpc(people.ada, 'add_comment', { p_kind: 'essay', p_id: essayRow.id, p_parent_id: comment.id, p_body: 'Yes. You throw the ladder away after you have climbed it.' });
	await db.rpc(people.gottlob, 'add_comment', { p_kind: 'essay', p_id: essayRow.id, p_body: 'I am not sure I followed section two.' });

	// What the newer pages show: tags, a book under way, lists, a goal, something saved, something to hide.
	await db.rpc(people.ada, 'save_essay_details', { p_id: essayRow.id, p_tags: ['Philosophy', 'Language'], p_summary: '' });
	const cover = (who: string, id: string, url: string, colors: string[]) => db.rpc(people[who], 'save_essay_cover', { p_id: id, p_cover: JSON.stringify({ url, x: 50, y: 40, colors }) });
	await cover('ada', essayRow.id, pictures.night, ['#0b2a6a', '#1f5fc0', '#7fb0d8', '#f0d890', '#d8a030']);
	const { rows: notes } = await db.pg.query<{ id: string; user_id: string }>(`select id, user_id from essays where is_public and id <> $1 order by created_at limit 8`, [essayRow.id]);
	for (const [i, note] of notes.entries()) await db.rpc(note.user_id, 'save_essay_details', { p_id: note.id, p_tags: i % 2 ? ['logic', 'philosophy'] : ['logic'], p_summary: '' });
	const { rows: latest } = await db.pg.query<{ id: string; user_id: string }>(`select id, user_id from essays where slug in ('notes-on-denoting-part-18', 'notes-on-denoting-part-16')`);
	for (const [i, { id, user_id }] of latest.entries()) await db.rpc(user_id, 'save_essay_cover', { p_id: id, p_cover: JSON.stringify({ url: i ? pictures.wave : pictures.harbour, x: 50, y: 50 }) });
	await db.rpc(people.ada, 'set_bookmark', { p_id: notes[0].id, p_on: true });
	await db.rpc(people.ada, 'set_reading_goal', { p_year: new Date().getFullYear(), p_goal: 12 });
	const log = (who: string, extra: object) =>
		db.rpc(people[who], 'save_reading_log', { p_id: null, p_cover_url: null, p_rating: null, p_liked: null, p_reread: false, p_review: '', p_start_date: '2026-06-01', p_end_date: null, ...extra });
	await log('ada', { p_book_id: 'OL1445824W', p_title: 'The Ego and Its Own', p_author: 'Max Stirner', p_page: 120, p_page_count: 379 });
	await log('gottlob', { p_book_id: 'OL608737W', p_title: 'The Foundations of Arithmetic', p_author: 'Gottlob Frege', p_rating: 3, p_end_date: '2026-06-09', p_review: 'Russell writes him a letter, and all of arithmetic falls over.', p_spoilers: true });
	const listed = books.map(([bookId, title, bookAuthor, coverUrl], i) => ({ bookId, title, bookAuthor, coverUrl, note: i ? '' : 'Start here. It is short.' }));
	const ladders = await db.rpc(people.ada, 'save_list', { p_id: null, p_title: 'Ladders to throw away', p_description: 'Climb them first.', p_ranked: true, p_public: true, p_books: listed });
	await db.rpc(people.ada, 'save_list', { p_id: null, p_title: 'To lend out', p_description: '', p_ranked: false, p_public: false, p_books: listed.slice(0, 1) });

	// Some conversations: a group, somebody known, and a stranger who asks.
	const say = async (who: string, chat: string, body: string, refs: object[] = [], reply: string | null = null) =>
		(await db.rpc(people[who], 'send_message', { p_chat: chat, p_id: crypto.randomUUID(), p_body: body, p_refs: JSON.stringify(refs), p_reply_to: reply })).message.id as string;
	const chat = async (who: string, whom: string[], title = '', group = false) => (await db.rpc(people[who], 'start_chat', { p_people: whom, p_title: title, p_group: group })).chat.id as string;
	const pair = await chat('ada', ['bertrand']);
	const asked = await say('ada', pair, 'Did you get to the end of the Investigations?');
	const twice = await say('bertrand', pair, 'Twice. I still think he owes us an argument.', [], asked);
	await db.rpc(people.ada, 'set_message_like', { p_id: twice, p_on: true });
	await say('bertrand', pair, 'This is the line I keep going back to.', [{ kind: 'essay', id: essayRow.id, quote: 'What we cannot speak about we must pass over in silence.' }]);
	await say('ada', pair, 'Then read this one next.', [{ kind: 'book', ...listed[0], note: undefined }]);
	const club = await chat('bertrand', ['ada', 'gottlob'], 'Reading group', true);
	const plan = await say('bertrand', club, 'First ten sections by Sunday?');
	await say('gottlob', club, 'My review from the last time, for whoever is new.', [{ kind: 'log', id: logRow.id }]);
	// One of everything that can be sent, alone and with others.
	await say('ada', club, '', [{ kind: 'essay', id: notes[2].id }]);
	const drawn = await say('bertrand', club, 'With a picture by @ada.', [{ kind: 'essay', id: essayRow.id }]);
	for (const [who, id] of [['ada', plan], ['gottlob', plan], ['ada', drawn]]) await db.rpc(people[who], 'set_message_like', { p_id: id, p_on: true });
	await say('ada', club, '', [{ kind: 'list', id: ladders.id }]);
	await say('gottlob', club, '', [{ kind: 'reader', id: people.ada }]);
	await say('ada', club, 'You threw the ladder away.', [{ kind: 'comment', id: comment.id }]);
	await say('bertrand', club, 'Pick one of these.', listed.slice(0, 4).map((book) => ({ kind: 'book', ...book, note: undefined })));
	await say('ada', club, '', [{ kind: 'essay', id: notes[1].id }, { kind: 'list', id: ladders.id }, { kind: 'reader', id: people.bertrand }]);
	await say('gottlob', await chat('gottlob', ['ada']), 'I read your essay on language. May I send you a question about section two?');
}
/** An account whose password is "password". */
async function person(name: string) {
	const id = await db.user(name);
	await setPassword(id, 'password');
	return id;
}
// MOCK_WORLD names a module that fills the database instead, as the README's pictures do.
if (process.env.MOCK_WORLD) await (await import(pathToFileURL(process.env.MOCK_WORLD).href)).default(db, person);
else await seed();

// PUSH_TO is the /api/push of a running site, with PUSH_SECRET as it has it. Then notifications arrive as they do in production.
const { PUSH_TO, PUSH_SECRET } = process.env;
if (PUSH_TO)
	await db.pg.exec(`create schema net; create table net.waiting (body jsonb);
		create function net.http_post(url text, body jsonb default '{}', params jsonb default '{}', headers jsonb default '{}', timeout_milliseconds integer default 5000)
		returns bigint language sql as $$ insert into net.waiting values (body) returning 1::bigint $$;
		insert into push_target (url, token) values ('https://localhost/api/push', repeat('x', 40));`);
async function push() {
	if (!PUSH_TO) return;
	const { rows } = await db.pg.query<{ body: object }>('delete from net.waiting returning body');
	for (const { body } of rows)
		void fetch(PUSH_TO, { method: 'POST', headers: { authorization: `Bearer ${PUSH_SECRET}`, 'content-type': 'application/json' }, body: JSON.stringify(body) }).then(async (r) => console.log('push', r.status, await r.text()), (e) => console.error('push', e.message));
}

async function handle(request: IncomingMessage, body: Record<string, any>): Promise<[number, unknown]> {
	const url = new URL(request.url!, 'http://mock');
	const { sub: me, session_id: session, aal } = claims(request);
	const agent = request.headers['user-agent'];
	const fn = /^\/rest\/v1\/rpc\/([a-z_]+)$/.exec(url.pathname)?.[1];
	if (fn) {
		try {
			return [200, (await db.rpc(me ?? null, fn, body, session, aal)) ?? null];
		} catch (e: any) {
			console.error(fn, e.message);
			return [e.code === '42501' ? 403 : Number(/^PT(\d{3})$/.exec(e.code)?.[1] ?? 400), { code: e.code, message: e.message }];
		}
	}
	switch (`${request.method} ${url.pathname}`) {
		case 'POST /auth/v1/signup': {
			if (await userBy('email', body.email)) return [422, { code: 'user_already_exists', msg: 'User already registered' }];
			const id = await db.user(body.data.username, body.email);
			await setPassword(id, body.password);
			return [200, await begin((await userBy('id', id))!, agent)];
		}
		case 'POST /auth/v1/token': {
			if (body.refresh_token) {
				const { rows } = await db.pg.query<{ user_id: string; aal: string }>(`update auth.sessions set refreshed_at = now() at time zone 'utc' where id = $1 returning user_id, aal`, [body.refresh_token]);
				if (!rows[0]) return [400, { code: 'refresh_token_not_found', msg: 'Invalid Refresh Token: Refresh Token Not Found' }];
				return [200, tokens((await userBy('id', rows[0].user_id))!, body.refresh_token, rows[0].aal)];
			}
			const user = await userBy('email', body.email);
			if (!user || !(await passwordMatches(user.id, body.password))) return [400, { code: 'invalid_credentials', msg: 'Invalid login credentials' }];
			return [200, await begin(user, agent)];
		}
		case 'GET /auth/v1/user':
		case 'PUT /auth/v1/user': {
			const user = me && (await userBy('id', me));
			if (me && !user) return [403, { code: 'user_not_found', msg: 'User not found' }];
			if (!user) return [401, { msg: 'invalid token' }];
			if (!(await db.pg.query('select 1 from auth.sessions where id = $1', [session])).rows.length) return [403, { code: 'session_not_found', msg: 'Session from session_id claim in JWT does not exist' }];
			if (body.password && aal !== 'aal2' && user.factors?.some((f: any) => f.status === 'verified')) return [401, { code: 'insufficient_aal', msg: 'AAL2 session is required to update email or password when MFA is enabled.' }];
			if (body.password) await setPassword(user.id, body.password);
			return [200, user];
		}
		case 'POST /auth/v1/logout': {
			const scope = url.searchParams.get('scope') ?? 'global';
			await db.pg.query(`delete from auth.sessions where user_id = $1 and case $3 when 'local' then id = $2 when 'others' then id <> $2 else true end`, [me, session, scope]);
			return [204, null];
		}
		case 'POST /auth/v1/factors': {
			const secret = newSecret();
			const { rows } = await db.pg.query<{ id: string }>(`insert into auth.mfa_factors (user_id, friendly_name, secret) values ($1, $2, $3) returning id`, [me, body.friendly_name ?? '', secret]);
			return [200, { id: rows[0].id, type: 'totp', friendly_name: body.friendly_name, totp: { qr_code: '<svg xmlns="http://www.w3.org/2000/svg"/>', secret, uri: `otpauth://totp/x?secret=${secret}` } }];
		}
	}
	const [, factor, what] = /^\/auth\/v1\/factors\/([0-9a-f-]{36})(?:\/(challenge|verify))?$/.exec(url.pathname) ?? [];
	if (factor && me) {
		const { rows: [row] } = await db.pg.query<{ secret: string; status: string }>('select secret, status from auth.mfa_factors where id = $1 and user_id = $2', [factor, me]);
		if (!row) return [404, { code: 'mfa_factor_not_found', msg: 'Factor not found' }];
		if (what === 'challenge') return [200, { id: crypto.randomUUID(), type: 'totp', expires_at: Math.floor(Date.now() / 1000) + 300 }];
		if (what === 'verify') {
			// A code may be a step late, as it may there.
			if (![0, 30_000].some((late) => totp(row.secret, Date.now() - late) === body.code)) return [422, { code: 'mfa_verification_failed', msg: 'Invalid TOTP code entered' }];
			await db.pg.query(`update auth.mfa_factors set status = 'verified' where id = $1`, [factor]);
			await db.pg.query(`update auth.sessions set aal = 'aal2' where id = $1`, [session]);
			await db.pg.query(`delete from auth.sessions where user_id = $1 and aal <> 'aal2'`, [me]);
			return [200, tokens((await userBy('id', me))!, session!, 'aal2')];
		}
		if (request.method === 'DELETE') {
			if (row.status === 'verified' && aal !== 'aal2') return [422, { code: 'insufficient_aal', msg: 'AAL2 required to unenroll verified factor' }];
			await db.pg.query('delete from auth.mfa_factors where id = $1', [factor]);
			return [200, { id: factor }];
		}
	}
	return [404, { message: `mock: no ${request.method} ${url.pathname}` }];
}

createServer(async (request, response) => {
	const cors = { 'access-control-allow-origin': '*', 'access-control-allow-headers': '*, authorization', 'access-control-allow-methods': '*' };
	if (request.method === 'OPTIONS') return response.writeHead(204, cors).end();
	let text = '';
	for await (const chunk of request) text += chunk;
	const [status, value] = await serial(() => handle(request, text ? JSON.parse(text) : {})).catch((e): [number, unknown] => [500, { message: String(e) }]);
	await serial(push);
	response.writeHead(status, { ...cors, 'content-type': 'application/json' }).end(status === 204 ? undefined : JSON.stringify(value));
}).listen(PORT, '127.0.0.1', () => console.log(`mock Supabase on http://127.0.0.1:${PORT}`));
