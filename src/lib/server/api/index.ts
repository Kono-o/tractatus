import { createHash } from 'node:crypto';
import { ApiError } from '$lib/api/errors';
import { createRpc } from '$lib/api/rpc';
import { API_BASE, ENDPOINTS, KEY_PREFIX } from '$lib/api/v1';
import { only, render, TYPES, withLinks, type Format } from './format';
import { Created, handlers, type Context } from './handlers';
import { openapi } from './openapi';
import { Fail, parse, readBody, route, type Code } from './request';

const MAX_BODY = 2_000_000;
const HEADERS = {
	'access-control-allow-origin': '*',
	'access-control-allow-headers': 'authorization, content-type, if-none-match, x-api-key',
	'access-control-allow-methods': 'GET, POST, PUT, PATCH, DELETE, OPTIONS',
	'access-control-expose-headers': 'etag, retry-after',
	'access-control-max-age': '86400',
	vary: 'authorization, x-api-key'
};

interface Session {
	key: string | null;
	/** The key came in the address, where it ends up in histories and logs. */
	inAddress: boolean;
	username: string | null;
	db: Context['db'];
}

/** Whatever the database said that is not an answer. */
function raise(e: unknown): never {
	if (!(e instanceof ApiError)) throw e;
	if (/Too many exports/.test(e.detail)) throw new Fail('rate_limited', 'Ten exports an hour is the most there is. Try again later.');
	if (e.kind === 'offline' || e.kind === 'config' || /unreadable response/.test(e.detail)) throw new Fail('unavailable', 'The database is not answering. Try again in a moment.');
	throw e;
}

interface Envelope {
	ok: boolean;
	error?: Code | 'exists';
	message?: string;
	field?: string;
	[more: string]: unknown;
}
/** Answers from the database that say no become failures; the rest lose their envelope. */
function open(result: unknown): any {
	if (typeof result !== 'object' || result === null || !('ok' in result)) return result;
	const { ok, ...rest } = result as Envelope;
	if (ok) return rest;
	const { error, message = 'That did not work.', field, serverRev, serverTitle, serverContent } = rest as Envelope;
	const current = error === 'conflict' && serverRev !== undefined ? { current: { rev: serverRev, title: serverTitle, content: serverContent } } : undefined;
	throw new Fail(error === 'exists' ? 'conflict' : (error ?? 'server'), message, field, current);
}

function connect(fetcher: typeof fetch, key: string | null, inAddress: boolean): Session {
	const rpc = createRpc(fetcher);
	if (!key) return { key, inAddress, username: null, db: async (fn, args = {}) => open(await rpc(fn, args).catch(raise)) };

	interface Job { fn: string; args: Record<string, unknown>; resolve: (value: any) => void; reject: (reason: unknown) => void }
	let waiting: Job[] = [];
	const session: Session = {
		key, inAddress, username: null,
		db: (fn, args = {}) =>
			new Promise((resolve, reject) => {
				if (waiting.push({ fn, args, resolve, reject }) === 1) queueMicrotask(flush);
			})
	};
	/** What is asked for in one breath goes in one trip. */
	async function flush() {
		const jobs = waiting;
		waiting = [];
		try {
			const answer = open(await rpc('api_call', { p_key: key, p_calls: jobs.map(({ fn, args }) => ({ fn, args })) }).catch(raise));
			if (inAddress && answer.canWrite) throw new Fail('forbidden', 'This key can write, so keep it out of addresses, which get logged and shared. Send it as a header, or make a key that can only read.');
			session.username = answer.username;
			for (const [i, job] of jobs.entries()) {
				try {
					job.resolve(open(answer.results[i]));
				} catch (e) {
					job.reject(e);
				}
			}
		} catch (e) {
			for (const job of jobs) job.reject(e);
		}
	}
	return session;
}

function identify(request: Request, url: URL): [string | null, boolean] {
	const header = request.headers.get('x-api-key') ?? /^Bearer\s+(.+)$/i.exec(request.headers.get('authorization') ?? '')?.[1];
	const key = (header ?? url.searchParams.get('key'))?.trim() || null;
	if (key && !key.startsWith(KEY_PREFIX)) throw new Fail('unauthenticated', `A key starts with ${KEY_PREFIX}. Make one in Settings, under API keys.`);
	return [key, header === undefined || header === null];
}

interface Answer {
	status: number;
	value: unknown;
	format: Format;
	isPrivate: boolean;
}

/** One request, from wherever it came: the web, or a batch. */
async function answer(session: Session, fetcher: typeof fetch, method: string, url: URL, body: string | Record<string, unknown>, type: string, nested = false): Promise<Answer> {
	let path = url.pathname.slice(API_BASE.length).replace(/^\/+|\/+$/g, '');
	const suffix = /\.(json|csv|md|zip)$/.exec(path)?.[1];
	if (suffix) path = path.slice(0, -suffix.length - 1);
	const format = (url.searchParams.get('format') ?? suffix ?? 'json') as Format;

	if (method === 'GET' && path === '') return { status: 200, value: index(url.origin), format: 'json', isPrivate: false };
	if (method === 'GET' && path === 'openapi') return { status: 200, value: openapi(url.origin), format: 'json', isPrivate: false };

	let parts: string[];
	try {
		parts = path.split('/').map(decodeURIComponent);
	} catch {
		throw new Fail('validation', 'That address has a stray % in it. Write it as %25.');
	}
	const { id, endpoint, path: named } = route(method, parts);
	if (nested && id === 'batch') throw new Fail('validation', 'A batch cannot hold another batch.', 'requests');
	if (format !== 'json' && !endpoint.formats?.some((f) => f === format)) {
		throw new Fail('not_acceptable', `This comes as ${['json', ...(endpoint.formats ?? [])].join(' or ')}, not ${format}.`, 'format');
	}
	if (endpoint.access !== 'public' && !session.key) {
		throw new Fail('unauthenticated', `This needs a key. Make one at ${url.origin}/settings#keys and send it as “Authorization: Bearer ${KEY_PREFIX}…”.`);
	}
	if (session.inAddress && session.key && endpoint.access === 'write') throw new Fail('forbidden', 'Writing takes a key in the Authorization header, not in the address.');

	const { key: _, format: __, fields, ...query } = Object.fromEntries(url.searchParams);
	const args = {
		...parse(endpoint.query, query, 'address'),
		...parse(endpoint.body, typeof body === 'string' ? readBody(body, type, endpoint.body) : body, 'body'),
		...parse(endpoint.params, named, 'address')
	};
	if (typeof args.username === 'string') args.username = args.username.replace(/^@/, '').toLowerCase();

	const result = await handlers[id]({
		args,
		db: session.db,
		fetch: fetcher,
		again: async (verb, where, inner) => {
			try {
				const target = new URL(`${API_BASE}/${where.replace(/^\/?(api\/v1\/)?/, '')}`, url.origin);
				if (!target.pathname.startsWith(`${API_BASE}/`)) throw new Fail('not_found', `There is nothing at ${where}.`);
				const { status, value } = await answer(session, fetcher, verb, target, (inner ?? {}) as Record<string, unknown>, '', true);
				return { status, body: value };
			} catch (e) {
				const fail = toFail(e, `${verb} ${where}`);
				return { status: fail.status, body: fail.body };
			}
		}
	});

	const made = result instanceof Created;
	let value = made ? result.value : result;
	// The archive is made of the plain export, and a batch was finished piece by piece.
	if (format !== 'zip' && id !== 'batch') {
		const owner = id.startsWith('user') ? (args.username as string) : session.username;
		value = withLinks(value, url.origin, owner);
	}
	if (fields) value = only(value, fields.split(',').map((f) => f.trim()).filter(Boolean));
	return { status: made ? 201 : 200, value, format, isPrivate: session.key !== null };
}

function toFail(e: unknown, what: string): Fail {
	if (e instanceof Fail) return e;
	const id = crypto.randomUUID().slice(0, 8);
	const { message, stack } = e instanceof Error ? e : { message: String(e), stack: undefined };
	console.error(JSON.stringify({ source: 'server', id, message, detail: e instanceof ApiError ? e.detail : undefined, stack, route: what }));
	return new Fail('server', `Something went wrong on our side. If it keeps happening, quote ${id}.`);
}

function index(origin: string) {
	return {
		name: 'Tractatus API',
		documentation: `${origin}/developers`,
		openapi: `${origin}${API_BASE}/openapi.json`,
		endpoints: Object.values(ENDPOINTS).map((e) => ({ method: e.method, url: `${origin}${API_BASE}${e.path}`, does: e.title, key: e.access === 'public' ? 'none' : e.access }))
	};
}

export async function handle(request: Request, url: URL, fetcher: typeof fetch): Promise<Response> {
	const { method } = request;
	if (method === 'OPTIONS') return new Response(null, { status: 204, headers: HEADERS });
	try {
		const [key, inAddress] = identify(request, url);
		const body = method === 'GET' || method === 'HEAD' ? '' : await request.text();
		if (body.length > MAX_BODY) throw new Fail('validation', 'That is more than fits in one request (2 MB).');
		const { status, value, format, isPrivate } = await answer(connect(fetcher, key, inAddress), fetcher, method === 'HEAD' ? 'GET' : method, url, body, request.headers.get('content-type') ?? '');

		const content = render(value, format);
		const etag = `"${createHash('sha1').update(content).digest('base64url')}"`;
		const headers: Record<string, string> = { ...HEADERS, 'content-type': TYPES[format], etag };
		if (method !== 'GET' && method !== 'HEAD') headers['cache-control'] = 'no-store';
		else headers['cache-control'] = isPrivate ? 'private, no-cache' : 'public, max-age=0, s-maxage=30, stale-while-revalidate=300';
		if (format === 'zip') headers['content-disposition'] = `attachment; filename="tractatus-${new Date().toISOString().slice(0, 10)}.zip"`;
		if (method === 'GET' && request.headers.get('if-none-match')?.split(/,\s*/).some((tag) => tag.replace(/^W\//, '') === etag)) return new Response(null, { status: 304, headers });
		return new Response(content, { status, headers });
	} catch (e) {
		const fail = toFail(e, `${method} ${url.pathname}`);
		return new Response(JSON.stringify(fail.body, null, 2) + '\n', {
			status: fail.status,
			headers: {
				...HEADERS, 'content-type': TYPES.json, 'cache-control': 'no-store',
				...(fail.status === 429 ? { 'retry-after': '60' } : {}),
				...(fail.status === 401 ? { 'www-authenticate': 'Bearer' } : {}),
				...(typeof fail.details?.allow === 'string' ? { allow: fail.details.allow } : {})
			}
		});
	}
}
