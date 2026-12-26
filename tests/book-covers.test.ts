import { afterEach, describe, expect, it, vi } from 'vitest';
import { usualCover } from '../src/lib/api/books';
import { faceOf, far, setFace } from '../src/lib/covers';
import { sheetOf } from '../src/lib/server/sheet';
import { GET } from '../src/routes/api/cover/[file]/+server';

const ask = (file: string) => GET({ params: { file } } as Parameters<typeof GET>[0]) as Promise<Response>;
const picture = (size: number, type = 'image/jpeg') => new Response(new Uint8Array(size), { headers: { 'content-type': type } });
afterEach(() => vi.unstubAllGlobals());

describe('our copy of a cover', () => {
	it('is fetched once, and may be kept for good', async () => {
		const fetch = vi.fn(async () => picture(4000));
		vi.stubGlobal('fetch', fetch);
		const [first, second] = [await ask('101-M.jpg'), await ask('101-M.jpg')];
		expect(fetch).toHaveBeenCalledTimes(1);
		expect(fetch).toHaveBeenCalledWith('https://covers.openlibrary.org/b/id/101-M.jpg?default=false', expect.anything());
		expect(first.headers.get('cache-control')).toContain('immutable');
		expect((await second.arrayBuffer()).byteLength).toBe(4000);
	});
	it('says so when there is none, and does not keep that for long', async () => {
		for (const answer of [new Response(null, { status: 404 }), picture(43)]) {
			vi.stubGlobal('fetch', async () => answer);
			const response = await ask('102-M.jpg');
			expect(response.status).toBe(404);
			expect(response.headers.get('cache-control')).not.toContain('immutable');
		}
	});
	it('sends them to where covers come from when that does not answer', async () => {
		for (const fails of [async () => Promise.reject(new Error('slow')), async () => new Response('', { status: 503 }), async () => picture(4000, 'text/html')]) {
			vi.stubGlobal('fetch', fails);
			const response = await ask('103-L.jpg');
			expect([response.status, response.headers.get('location'), response.headers.get('cache-control')]).toEqual([307, 'https://covers.openlibrary.org/b/id/103-L.jpg', 'no-store']);
		}
	});
	it('fetches nothing but covers', async () => {
		const fetch = vi.fn();
		vi.stubGlobal('fetch', fetch);
		for (const file of ['', '../x', '1-M.png', '1-X.jpg', '1-M.jpg?x', 'a-M.jpg', '1-M.jpg/../2-M.jpg']) expect((await ask(file)).status, file).toBe(404);
		expect(fetch).not.toHaveBeenCalled();
	});
});

describe('which cover a book has', () => {
	const by = (id: number | null) => ({ coverUrl: id && `https://covers.openlibrary.org/b/id/${id}-M.jpg` }) as { coverUrl: string | null };
	it('is the one most readers have', () => {
		expect(usualCover([])).toBeNull();
		expect(usualCover([by(null)])).toBeNull();
		expect(usualCover([by(7), by(8), by(null), by(8)])).toBe(8);
		expect(usualCover([by(7), by(8)])).toBe(7);
	});
	it('stays the one that was pressed', () => {
		setFace('OL1W', 'https://tractatus.test/api/cover/55-M.jpg');
		expect(faceOf('OL1W')).toBe('https://covers.openlibrary.org/b/id/55-L.jpg');
		setFace('OL1W', 'https://covers.openlibrary.org/b/id/56-S.jpg');
		expect(faceOf('OL1W')).toBe('https://covers.openlibrary.org/b/id/56-L.jpg');
		for (const nothing of [null, undefined, 'https://elsewhere.test/a.jpg']) setFace('OL2W', nothing);
		expect(faceOf('OL2W')).toBeUndefined();
		expect(far('https://elsewhere.test/a.jpg')).toBeNull();
	});
});

describe('the sheet on a picture that goes with a link', () => {
	it('is as large as asked, solid, and the same every time', () => {
		const [one, same, other] = ['ada', 'ada', 'bertrand'].map((seed) => sheetOf(seed, 120, 60));
		expect(one.data.length).toBe(120 * 60 * 4);
		expect(Buffer.compare(Buffer.from(one.data), Buffer.from(same.data))).toBe(0);
		expect(Buffer.compare(Buffer.from(one.data), Buffer.from(other.data))).not.toBe(0);
		for (let i = 3; i < one.data.length; i += 4) if (one.data[i] !== 255) throw new Error(`a hole at ${i}`);
	});
});
