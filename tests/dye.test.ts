import jpeg from 'jpeg-js';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { dyeFrom, dyeIn, packed, unpacked, withDye, type Dye } from '../src/lib/dye';
import { fromDye, fromSeed, lightOf, luminance } from '../src/lib/light';
import { marble } from '../src/lib/marble';
import { dyeOf } from '../src/lib/server/faces';
import { DELETE, GET, POST } from '../src/routes/api/avatar/+server';

const BASE = 'https://pictures.test';
const WHO = '11111111-1111-4111-8111-111111111111';
const store = vi.hoisted(() => ({ kept: new Map<string, Uint8Array>(), saved: '' as string | null }));
vi.mock('$env/static/public', () => ({ PUBLIC_SUPABASE_URL: 'https://backend.test', PUBLIC_SUPABASE_ANON_KEY: 'mock' }));
vi.mock('$lib/server/r2', () => ({
	publicBase: () => 'https://pictures.test',
	storageConfigured: () => true,
	put: async (key: string, body: Uint8Array) => (store.kept.set(key, body), `https://pictures.test/${key}`),
	remove: async (key: string) => void store.kept.delete(key)
}));
vi.mock('$lib/server/uploads', async (load) => ({
	...(await load<object>()),
	identify: async () => ({
		id: '11111111-1111-4111-8111-111111111111',
		rpc: async (name: string, args: { p_url: string | null }) => (name === 'my_profile' ? { avatarUrl: store.saved } : ((store.saved = args.p_url), { ok: true, avatarUrl: args.p_url }))
	})
}));
afterEach(() => { vi.unstubAllGlobals(); vi.restoreAllMocks(); });

type Rgb = [number, number, number];
const SIDE = 48;
/** `inside` in a circle in the middle, so large, with `outside` around it. */
const badge = (inside: Rgb, outside: Rgb, size: number, side = SIDE) =>
	Uint8Array.from({ length: side * side * 4 }, (_, i) => {
		const [x, y] = [((i >> 2) % side) + 0.5, Math.floor((i >> 2) / side) + 0.5];
		return i % 4 === 3 ? 255 : (Math.hypot(x / side - 0.5, y / side - 0.5) < size / 2 ? inside : outside)[i % 4];
	});
const rgb = (hex: string) => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16)) as Rgb;
const light = (hex: string) => luminance(rgb(hex));
const grey = (hex: string) => Math.max(...rgb(hex)) - Math.min(...rgb(hex)) < 4;
const file = (pixels: Uint8Array, side = SIDE) => Buffer.from(jpeg.encode({ data: pixels, width: side, height: side }, 92).data);

const [ORANGE, NAVY, GREY]: Rgb[] = [[235, 110, 20], [20, 30, 110], [128, 128, 128]];

describe('the colours of a picture', () => {
	it('are the ones the eye goes to first', () => {
		const [field, shade, , , warm] = dyeFrom(badge(ORANGE, NAVY, 0.75), SIDE)!;
		expect(rgb(field)[0]).toBeGreaterThan(rgb(field)[2] + 80);
		expect(rgb(shade)[2]).toBeGreaterThan(rgb(shade)[0]);
		expect(light(shade)).toBeLessThan(light(field));
		expect(rgb(warm)[0]).toBeGreaterThan(rgb(warm)[2]);
	});
	it('count a small patch of colour for more than much grey', () => {
		const [field, ...rest] = dyeFrom(badge(ORANGE, GREY, 0.5), SIDE)!;
		expect(grey(field)).toBe(false);
		expect(rest.length).toBe(4);
	});
	it('are greys when it has none', () => {
		const dye = dyeFrom(badge([240, 240, 240], [30, 30, 30], 0.6), SIDE)!;
		expect(dye.every(grey)).toBe(true);
		expect(fromDye(dye).every(grey)).toBe(true);
	});
	it('always make a sheet with a light end and a dark one', () => {
		for (let r = 0; r < 256; r += 51) for (let g = 0; g < 256; g += 51) for (let b = 0; b < 256; b += 51) {
			const dye = dyeFrom(badge([r, g, b], [b, r, g], 0.6), SIDE)!;
			for (const hex of dye) expect(hex).toMatch(/^#[0-9a-f]{6}$/);
			expect(light(dye[2]), `${dye}`).toBeGreaterThan(light(dye[1]));
			expect(marble('ada', dye).draw('a')).not.toMatch(/NaN|undefined/);
		}
	});
	it('are none when there is nothing on it', () => {
		expect(dyeFrom(new Uint8Array(SIDE * SIDE * 4), SIDE)).toBeNull();
		expect(dyeOf(Buffer.from('not a picture, though long enough to be one'))).toBeNull();
		// A small file that says it is enormous.
		const vast = file(badge(ORANGE, NAVY, 0.6));
		const at = vast.indexOf(Buffer.from([0xff, 0xc0]));
		vast.writeUInt16BE(60_000, at + 5);
		vast.writeUInt16BE(60_000, at + 7);
		expect(dyeOf(vast)).toBeNull();
	});
	it('go with its address', () => {
		const dye: Dye = ['#112233', '#445566', '#778899', '#aabbcc', '#ddeeff'];
		const url = withDye(`${BASE}/a.jpg?c=old`, dye);
		expect(url).toBe(`${BASE}/a.jpg?c=112233445566778899aabbccddeeff`);
		expect(dyeIn(url)).toEqual(dye);
		expect(unpacked(packed(dye))).toEqual(dye);
		expect(withDye(`${BASE}/a.jpg`, null)).toBe(`${BASE}/a.jpg`);
		for (const none of [null, undefined, '', `${BASE}/a.jpg`, `${BASE}/a.jpg?c=123`, `${BASE}/a.jpg?c=${'z'.repeat(30)}`, `${url}&x=1`]) expect(dyeIn(none), String(none)).toBeNull();
	});
	it('are the light of their page', () => {
		const dye = dyeFrom(badge(ORANGE, NAVY, 0.75), SIDE)!;
		const profile = { userId: 'ada', avatarUrl: withDye(`${BASE}/a.jpg`, dye) };
		expect(lightOf('/[username]', { profile }, 12, dyeIn).mood).toEqual(fromDye(dye));
		expect(lightOf('/[username]', { profile: { userId: 'ada', avatarUrl: null } }, 12, dyeIn).mood).toEqual(fromSeed('ada'));
		expect(lightOf('/[username]/[slug]', { essay: { author: profile } }, 12, dyeIn).mood).toEqual(fromDye(dye));
	});
});

describe('a picture that is uploaded', () => {
	type Event = Parameters<typeof POST>[0];
	const post = (body: Uint8Array) => POST({ request: new Request('https://tractatus.test/api/avatar', { method: 'POST', body: new Uint8Array(body) }), fetch } as Event) as Promise<Response>;

	it('is saved with its colours, and the one before it is thrown away', async () => {
		store.saved = null;
		store.kept.clear();
		vi.spyOn(Date, 'now').mockReturnValue(1700000000000);
		const first = (await (await post(file(badge(ORANGE, NAVY, 0.7)))).json()).avatarUrl as string;
		expect(first).toMatch(new RegExp(`^${BASE}/avatars/${WHO}/1700000000000-[0-9a-f]{8}\\.jpg\\?c=[0-9a-f]{30}$`));
		expect(store.saved).toBe(first);
		const second = (await (await post(file(badge(NAVY, ORANGE, 0.9)))).json()).avatarUrl as string;
		expect(second.split('?')[0]).not.toBe(first.split('?')[0]);
		expect([...store.kept.keys()].map((key) => `${BASE}/${key}`)).toEqual([second.split('?')[0]]);
		await DELETE({ request: new Request('https://tractatus.test/api/avatar', { method: 'DELETE' }), fetch } as Parameters<typeof DELETE>[0]);
		expect([store.saved, store.kept.size]).toEqual([null, 0]);
	});
	it('is saved without them when they cannot be made out', async () => {
		const webp = Buffer.concat([Buffer.from('RIFF\0\0\0\0WEBPVP8 '), Buffer.alloc(40)]);
		expect((await (await post(webp)).json()).avatarUrl).toMatch(/\.webp$/);
	});
});

describe('a picture from before that', () => {
	const ask = (of: string) => GET({ url: new URL(`https://tractatus.test/api/avatar?of=${encodeURIComponent(of)}`) } as Parameters<typeof GET>[0]) as Promise<Response>;

	it('has them told to whoever asks, and is looked at once', async () => {
		const pixels = badge(ORANGE, NAVY, 0.7);
		const fetch = vi.fn(async () => new Response(new Uint8Array(file(pixels))));
		vi.stubGlobal('fetch', fetch);
		const [first, second] = [await ask(`avatars/${WHO}.jpg`), await ask(`avatars/${WHO}.jpg`)];
		expect(fetch).toHaveBeenCalledTimes(1);
		expect(fetch).toHaveBeenCalledWith(`${BASE}/avatars/${WHO}.jpg`, expect.anything());
		expect(first.headers.get('cache-control')).toContain('immutable');
		expect(first.headers.get('access-control-allow-origin')).toBe('*');
		const { c } = await first.json();
		expect(unpacked(c)).toHaveLength(5);
		expect((await second.json()).c).toBe(c);
	});
	it('is asked for again later when storage did not answer', async () => {
		vi.stubGlobal('fetch', async () => new Response('', { status: 503 }));
		const response = await ask(`avatars/${WHO}/7.jpg`);
		expect([response.status, response.headers.get('cache-control')]).toEqual([502, 'no-store']);
	});
	it('is the only thing that is ever fetched', async () => {
		const fetch = vi.fn();
		vi.stubGlobal('fetch', fetch);
		for (const of of ['', 'https://elsewhere.test/a.jpg', `images/${WHO}/a.jpg`, `avatars/${WHO}/../../a.jpg`, `avatars/${WHO}/a.jpg?x`, `avatars/${WHO}/a.jpg@evil.test`, 'avatars/x.jpg']) expect((await ask(of)).status, of).toBe(404);
		expect(fetch).not.toHaveBeenCalled();
	});
});
