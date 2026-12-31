import { likeness } from '$lib/api/books';
import { ENDPOINTS, type Endpoint, type EndpointId, type Field } from '$lib/api/v1';

export type Code = 'validation' | 'not_found' | 'unauthenticated' | 'forbidden' | 'rate_limited' | 'limit' | 'conflict' | 'method_not_allowed' | 'not_acceptable' | 'unavailable' | 'server';

const STATUS: Record<Code, number> = {
	validation: 422, not_found: 404, unauthenticated: 401, forbidden: 403, rate_limited: 429, limit: 409, conflict: 409,
	method_not_allowed: 405, not_acceptable: 406, unavailable: 503, server: 500
};

/** Any answer that is not what was asked for. The message is written for whoever is reading the log. */
export class Fail extends Error {
	constructor(
		readonly code: Code,
		message: string,
		readonly field?: string,
		readonly details?: Record<string, unknown>
	) {
		super(message);
	}
	get status() {
		return STATUS[this.code];
	}
	get body() {
		return { error: { code: this.code, message: this.message, ...(this.field ? { field: this.field } : {}), ...this.details } };
	}
}

/** The nearest of `known` to a slip of the finger. */
function nearest(word: string, known: string[]): string | null {
	const best = known.map((k) => [likeness(word.toLowerCase(), k.toLowerCase()), k] as const).sort((a, b) => b[0] - a[0])[0];
	return best && best[0] >= 0.6 ? best[1] : null;
}

export interface Match {
	id: EndpointId;
	endpoint: Endpoint;
	path: Record<string, string>;
}

const TABLE = Object.entries(ENDPOINTS).map(([id, endpoint]) => ({ id: id as EndpointId, endpoint, parts: endpoint.path.slice(1).split('/') }));

function fits(parts: string[], endpoint: Endpoint, given: string[]): Record<string, string> | null {
	if (parts.length !== given.length) return null;
	const found: Record<string, string> = {};
	for (const [i, part] of parts.entries()) {
		if (!part.startsWith('{')) {
			if (part !== given[i]) return null;
			continue;
		}
		const name = part.slice(1, -1);
		const values = endpoint.params?.[name]?.values;
		if (values && !values.includes(given[i])) return null;
		found[name] = given[i];
	}
	return found;
}

/** Which call this is. `parts` are decoded. */
export function route(method: string, parts: string[]): Match {
	const here = TABLE.flatMap(({ id, endpoint, parts: own }) => {
		const path = fits(own, endpoint, parts);
		return path ? [{ id, endpoint, path }] : [];
	});
	const match = here.find((m) => m.endpoint.method === method);
	if (match) return match;
	const asked = `/${parts.join('/')}`;
	if (here.length) {
		const allow = here.map((m) => m.endpoint.method).join(', ');
		throw new Fail('method_not_allowed', `${asked} answers to ${allow}, not ${method}.`, undefined, { allow });
	}
	const near = nearest(asked, [...new Set(TABLE.map((t) => t.endpoint.path))]);
	throw new Fail('not_found', `There is nothing at ${asked}.${near ? ` Did you mean ${near}?` : ''}`);
}

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
export const isId = (text: string) => UUID.test(text);

export const day = (offset = 0) => new Date(Date.now() + offset * 86_400_000).toISOString().slice(0, 10);

/** Date.parse rolls impossible days into the following month. */
function calendarDay(text: string): boolean {
	const date = new Date(text + 'T00:00:00Z');
	return Number.isFinite(date.getTime()) && date.toISOString().slice(0, 10) === text;
}

/** Preserve the last three digits of a Postgres timestamp across JS millisecond conversions. */
function micros(text: string): string {
	return (/\.(\d+)(?:Z|[+-]\d\d:?\d\d)?$/i.exec(text)?.[1] ?? '').padEnd(6, '0').slice(3, 6);
}

export function compareTime(a: string, b: string): number {
	const elapsed = Date.parse(a) - Date.parse(b);
	return elapsed === 0 ? Number(micros(a)) - Number(micros(b)) : elapsed;
}

/** One value from an address, a form or JSON, as what the table says it is. */
function read(name: string, field: Field, raw: unknown): unknown {
	const wrong = (what: string) => new Fail('validation', `${name} should be ${what}.`, name);
	const text = typeof raw === 'string' ? raw.trim() : raw;
	if (field.values) {
		if (typeof text === 'string' && field.values.includes(text)) return text;
		throw wrong(`one of ${field.values.join(', ')}`);
	}
	switch (field.type) {
		case 'text':
			if (typeof raw === 'string') return raw;
			if (typeof raw === 'number') return String(raw);
			throw wrong('text');
		case 'number':
		case 'integer': {
			const n = typeof text === 'string' && text !== '' ? Number(text) : text;
			if (typeof n !== 'number' || !Number.isFinite(n)) throw wrong('a number');
			if (field.type === 'integer' && (!Number.isInteger(n) || Math.abs(n) > 2_147_483_647)) throw wrong('a whole number');
			return n;
		}
		case 'boolean': {
			if (typeof text === 'object') throw wrong('true or false');
			const word = String(text).toLowerCase();
			if (['true', '1', 'yes', 'on'].includes(word)) return true;
			if (['false', '0', 'no', 'off'].includes(word)) return false;
			throw wrong('true or false');
		}
		case 'date':
			if (text === 'today') return day();
			if (text === 'yesterday') return day(-1);
			if (typeof text === 'string' && /^\d{4}-\d\d-\d\d(T|$)/.test(text) && calendarDay(text.slice(0, 10)) && (text.length === 10 || Number.isFinite(Date.parse(text)))) return text.slice(0, 10);
			throw wrong('a date like 2026-04-23, today or yesterday');
		case 'time': {
			// A + in an address is a space by the time it gets here.
			const moment = typeof text === 'string' ? text.replace(/ (\d\d:?\d\d)$/, '+$1') : '';
			const at = Date.parse(moment);
			if (!/^\d{4}-\d\d-\d\d(?:[T ]|$)/i.test(moment) || !calendarDay(moment.slice(0, 10)) || Number.isNaN(at)) throw wrong('a moment like 2026-04-23T18:00:00Z');
			if (/\.\d{4,}(Z|\+00:00)$/.test(moment)) return moment;
			const iso = new Date(at).toISOString();
			const fraction = micros(moment);
			return fraction === '000' ? iso : iso.replace(/Z$/, fraction + 'Z');
		}
		case 'id':
			if (typeof text === 'string' && isId(text)) return text.toLowerCase();
			throw wrong('an id, as it came in an earlier answer');
		case 'book':
			if (typeof text === 'number') return String(text);
			if ((typeof text === 'string' && text) || (text && typeof text === 'object' && !Array.isArray(text))) return text;
			throw wrong('a title, an ISBN or an Open Library id');
		case 'tags': {
			const tags = typeof text === 'string' ? text.split(',').map((t) => t.trim()).filter(Boolean) : text;
			if (Array.isArray(tags) && tags.every((t) => typeof t === 'string')) return tags;
			throw wrong('a list of words');
		}
		case 'books':
			if (Array.isArray(text) && text.every((b) => (typeof b === 'string' && b.trim()) || (b && typeof b === 'object' && !Array.isArray(b)))) return text;
			if (typeof text === 'string' && text) return [text];
			throw wrong('a list of books');
		case 'objects':
			if (Array.isArray(text) && text.length && text.every((o) => o && typeof o === 'object' && !Array.isArray(o))) return text;
			throw wrong('a list of objects');
	}
}

/** Checks what was sent against the table: nothing unknown, nothing missing, everything of its kind. */
export function parse(fields: Record<string, Field> = {}, given: Record<string, unknown>, where: 'body' | 'address'): Record<string, unknown> {
	const known = Object.keys(fields);
	const out: Record<string, unknown> = {};
	for (const [name, raw] of Object.entries(given)) {
		if (!Object.hasOwn(fields, name)) {
			const near = nearest(name, known);
			const rest = near ? `Did you mean ${near}?` : known.length ? `It takes ${known.join(', ')}.` : `It takes nothing in the ${where}.`;
			throw new Fail('validation', `${name} is not something this takes. ${rest}`, name);
		}
		if (raw === undefined || (where === 'address' && raw === '')) continue;
		if (raw === null && !fields[name].required) out[name] = null;
		else out[name] = read(name, fields[name], raw);
	}
	for (const name of known) {
		if (fields[name].required && !(name in out)) throw new Fail('validation', `${name} is missing. ${fields[name].about}`, name);
	}
	return out;
}

/** A body however it was sent: JSON whatever its label says, a form, or a markdown file. */
export function readBody(text: string, type: string, fields: Record<string, Field> = {}): Record<string, unknown> {
	if (!text.trim()) return {};
	if (/^text\/(x-)?markdown/i.test(type) && fields.content) return fromMarkdown(text);
	if (/^\s*[{[]/.test(text)) {
		let value: unknown;
		try {
			value = JSON.parse(text);
		} catch (e) {
			throw new Fail('validation', `The body is not valid JSON: ${e instanceof Error ? e.message : e}`);
		}
		if (value && typeof value === 'object' && !Array.isArray(value)) return value as Record<string, unknown>;
		throw new Fail('validation', 'The body should be one JSON object.');
	}
	if (/^application\/x-www-form-urlencoded/i.test(type)) return Object.fromEntries(new URLSearchParams(text));
	throw new Fail('validation', 'The body should be a JSON object, like {"book": "Dune"}.');
}

/** Front matter as Obsidian, Hugo, Jekyll and our own export write it. What it does not know, it leaves out. */
export function fromMarkdown(file: string): Record<string, unknown> {
	const text = file.replace(/^\uFEFF/, '').replaceAll('\r\n', '\n');
	const front = /^---\n([\s\S]*?)\n---[ \t]*(?:\n|$)/.exec(text);
	const out: Record<string, unknown> = {};
	let content = front ? text.slice(front[0].length) : text;

	const plain = (raw: string) => {
		const value = raw.trim();
		if (/^".*"$/.test(value)) try { return String(JSON.parse(value)); } catch { /* not JSON after all */ }
		return value.replace(/^(['"])(.*)\1$/, '$2');
	};
	for (const [, key, rest, block] of (front?.[1] ?? '').matchAll(/^([\w-]+):[ \t]*(.*)((?:\n[ \t]*- .*)*)/gm)) {
		const name = key.toLowerCase();
		if (name === 'title') out.title = plain(rest);
		else if (name === 'summary' || name === 'description') out.summary ??= plain(rest);
		else if (name === 'cover' || name === 'image') {
			// Elsewhere this is often a file on somebody's disk.
			if (/^https:\/\/\S+$/.test(plain(rest))) out.cover ??= plain(rest);
		} else if (name === 'tags') {
			const items = rest.trim() ? rest.replace(/^\[|\]\s*$/g, '').split(',') : block.split('\n').map((l) => l.replace(/^\s*- /, ''));
			out.tags = items.map((t) => plain(t).replace(/^#/, '')).filter(Boolean);
		} else if (name === 'published' || name === 'ispublic') out.isPublic = plain(rest);
		else if (name === 'draft') out.isPublic ??= plain(rest) === 'false';
	}
	const heading = /^\s*# +(.+?)[ \t#]*(?:\n|$)/.exec(content);
	if (!out.title && heading) {
		out.title = heading[1];
		content = content.slice(heading[0].length);
	}
	return { ...out, content: content.trim() };
}
