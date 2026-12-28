import type { DataExport } from '$lib/api/schema';
import { THINGS } from '$lib/api/things';
import { archive, csv, essayFile } from '$lib/export';
import { bookHref, editHref, essayHref, listHref, profileHref, reviewHref, sharedYearHref, yearHref } from '$lib/links';
import { Fail } from './request';

type Row = Record<string, any>;
const isRow = (value: unknown): value is Row => typeof value === 'object' && value !== null && !Array.isArray(value);

/** The page a thing has on the website, or null when it has none. `owner` is whose it is when it does not say. */
function pageOf(o: Row, owner: string | null): string | null {
	if ('shared' in o && o.reader) return o.shared && o.year ? sharedYearHref(o.reader.username, o.year) : null;
	if (o.kind === 'year' && 'read' in o) return yearHref(Number(o.title));
	const by: string | null = o.author?.username ?? (typeof o.owner === 'string' ? o.owner : owner);
	if (typeof o.slug === 'string') {
		if ('ranked' in o) return by && listHref(by, o.slug);
		return o.isPublic === false ? editHref(o.id) : by && essayHref(by, o.slug);
	}
	if (typeof o.bookId === 'string') return by && ('review' in o || typeof o.owner === 'string') ? reviewHref(by, o.bookId) : bookHref(o.bookId);
	return typeof o.username === 'string' ? profileHref(o.username) : null;
}

const TABLES = Object.values(THINGS).map((thing) => Object.keys(thing.fields));
const orders = new Map<string, string[]>();
/** The database sorts fields by the length of their names. They go out as the table of whatever it is has them. */
function inOrder(o: Row): Row {
	const names = Object.keys(o);
	const signature = names.join();
	let order = orders.get(signature);
	if (!order) {
		const common = (table: string[]) => names.filter((name) => table.includes(name)).length;
		const table = TABLES.reduce((best, next) => (common(next) > common(best) ? next : best));
		// Two names in common are a coincidence.
		if (common(table) < 3) return o;
		const place = (name: string) => (table.includes(name) ? table.indexOf(name) : table.length);
		orders.set(signature, (order = names.sort((a, b) => place(a) - place(b))));
	}
	return Object.fromEntries(order.map((name) => [name, o[name]]));
}

/** Puts a `url` on everything that has a page, so a program can link to it without knowing how, and the rest in order. */
export function withLinks(value: unknown, origin: string, owner: string | null): unknown {
	if (Array.isArray(value)) return value.map((v) => withLinks(v, origin, owner));
	if (!isRow(value)) return value;
	const out: Row = {};
	for (const [key, v] of Object.entries(value)) out[key] = key === 'author' || key === 'actor' ? v && inOrder(v as Row) : withLinks(v, origin, owner);
	const page = pageOf(value, owner);
	if (page && !('url' in out)) out.url = origin + page;
	// The last page has no next one.
	if (out.hasMore === false && 'nextCursor' in out) out.nextCursor = null;
	return inOrder(out);
}

/** `?fields=title,rating`: the same answer with only those in it. */
export function only(value: unknown, names: string[]): unknown {
	const trim = (o: Row) => {
		const out: Row = {};
		for (const name of names) if (name in o) out[name] = o[name];
		return out;
	};
	if (!isRow(value)) return value;
	if (!Array.isArray(value.items)) return trim(value);
	const known = new Set(value.items.flatMap((item) => (isRow(item) ? Object.keys(item) : [])));
	const unknown = value.items.length ? names.filter((name) => !known.has(name)) : [];
	if (unknown.length) throw new Fail('validation', `There is no ${unknown.join(' or ')} in these. They have ${[...known].join(', ')}.`, 'fields');
	return { ...value, items: value.items.map((item) => (isRow(item) ? trim(item) : item)) };
}

const flat = (value: unknown): unknown => (Array.isArray(value) ? value.map((v) => (isRow(v) ? (v.title ?? '') : v)).join(', ') : isRow(value) ? (value.username ?? value.url ?? null) : value);

export type Format = 'json' | 'csv' | 'md' | 'zip';
export const TYPES: Record<Format, string> = {
	json: 'application/json; charset=utf-8', csv: 'text/csv; charset=utf-8', md: 'text/markdown; charset=utf-8', zip: 'application/zip'
};

export function render(value: unknown, format: Format): string | Uint8Array<ArrayBuffer> {
	const row = value as Row;
	switch (format) {
		case 'csv': {
			const rows: Row[] = row.items;
			const columns = [...new Set(rows.flatMap((r) => Object.keys(r)))];
			return csv(rows, columns.map((name) => [name, (r) => flat(r[name])]));
		}
		case 'md':
			return essayFile(row as DataExport['essays'][number]);
		case 'zip':
			return archive(row as DataExport);
		default:
			return JSON.stringify(value, null, 2) + '\n';
	}
}
