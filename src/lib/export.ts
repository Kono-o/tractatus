import { strToU8, zipSync } from 'fflate';
import type { DataExport } from '$lib/api/schema';
import { isAddress } from '$lib/address';
import { fileName } from '$lib/editor/files';

/** Spreadsheets run a cell that starts like a formula, so such text is made plainly text. */
function cell(value: unknown): string {
	if (value === null || value === undefined) return '';
	let text = String(value);
	if (typeof value === 'string' && /^(?:[\t\r\n]|['\s]*[=+\-@])/.test(text)) text = `'${text}`;
	return /[",\n\r]/.test(text) ? `"${text.replaceAll('"', '""')}"` : text;
}

export function csv<T extends object>(rows: T[], columns: [string, (row: T) => unknown][]): string {
	const lines = [columns.map(([name]) => cell(name)), ...rows.map((row) => columns.map(([, read]) => cell(read(row))))];
	// The BOM is what makes Excel read it as UTF-8.
	return `\uFEFF${lines.map((line) => line.join(',')).join('\r\n')}\r\n`;
}

export function essayFile(e: Omit<DataExport['essays'][number], 'slug'>): string {
	const front = [
		`title: ${JSON.stringify(e.title)}`,
		...(e.summary ? [`description: ${JSON.stringify(e.summary)}`] : []),
		...(e.cover ? [`cover: ${JSON.stringify(e.cover.url)}`] : []),
		...(e.tags?.length ? [`tags: ${JSON.stringify(e.tags)}`] : []),
		`published: ${e.isPublic}`,
		...(e.publishedAt ? [`date: ${e.publishedAt}`] : []),
		`created: ${e.createdAt}`,
		`updated: ${e.updatedAt}`
	];
	return `---\n${front.join('\n')}\n---\n\n${e.content}\n`;
}

/** Everything an account holds, in formats other programs read. The diary borrows Goodreads' column names. */
export function archive(data: DataExport): Uint8Array<ArrayBuffer> {
	const files: Record<string, Uint8Array> = {
		'everything.json': strToU8(JSON.stringify(data, null, 2)),
		'diary.csv': strToU8(
			csv(data.diary, [
				['Title', (l) => l.title],
				['Author', (l) => l.bookAuthor],
				['My Rating', (l) => l.rating],
				['Date Read', (l) => l.endDate],
				['Date Started', (l) => l.startDate],
				['My Review', (l) => l.review],
				['Loved', (l) => (l.liked ? 'yes' : '')],
				['Reread', (l) => (l.reread ? 'yes' : '')],
				['Open Library ID', (l) => l.bookId]
			])
		),
		'shelf.csv': strToU8(
			csv(data.shelf, [
				['Title', (b) => b.title],
				['Author', (b) => b.bookAuthor],
				['Year Published', (b) => b.firstPublishYear],
				['Date Added', (b) => b.addedAt.slice(0, 10)],
				['Open Library ID', (b) => b.bookId]
			])
		)
	};
	if (data.time?.length) files['time.csv'] = strToU8(csv(data.time, [['Day', (t) => t.day], ['Doing', (t) => t.kind], ['Seconds', (t) => t.seconds]]));
	if (data.read?.length)
		files['essays-read.csv'] = strToU8(csv(data.read, [['Title', (e) => e.title], ['Author', (e) => `@${e.author}`], ['Year', (e) => e.year], ['Seconds', (e) => e.seconds], ['Finished', (e) => (e.finished ? 'yes' : '')]]));
	const used = new Set<string>();
	const next = new Map<string, number>();
	for (const essay of data.essays) {
		const folder = essay.isPublic ? 'essays' : 'drafts';
		const safeSlug = isAddress(essay.slug) && /^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(essay.slug);
		const base = fileName(safeSlug ? essay.slug : essay.title).slice(0, -3);
		let path = `${folder}/${base}.md`;
		const key = path;
		let n = next.get(key) ?? 2;
		while (used.has(path)) path = `${folder}/${base}-${n++}.md`;
		next.set(key, n);
		used.add(path);
		files[path] = strToU8(essayFile(essay));
	}
	return zipSync(files) as Uint8Array<ArrayBuffer>;
}
