import { describe, expect, it } from 'vitest';
import { between, LID, SHUT, UNDER } from '../src/lib/eye';
import { isNewer, pathOf, readRelease } from '../src/lib/native/updater';
import { GET } from '../src/routes/api/release/+server';

const release = (over: object = {}) => ({
	tag_name: 'v2.1.0',
	body: 'What changed',
	draft: false,
	prerelease: false,
	assets: [
		{ name: 'notes.txt', browser_download_url: 'https://example.com/notes.txt', size: 3 },
		{ name: 'tractatus-v2.1.0.apk', browser_download_url: 'https://example.com/a.apk', size: 1234, digest: `sha256:${'a'.repeat(64)}` }
	],
	...over
});

describe('finding a newer version', () => {
	it('compares numbers, not letters', () => {
		expect(isNewer('2.10.0', '2.9.9')).toBe(true);
		expect(isNewer('v2.0.1', '2.0.0')).toBe(true);
		expect(isNewer('2.0', '2.0.0')).toBe(false);
		expect(isNewer('1.9.9', '2.0.0')).toBe(false);
	});

	it('reads the app out of a release', () => {
		expect(readRelease(release(), '2.0.0')).toEqual({ version: '2.1.0', notes: 'What changed', url: 'https://example.com/a.apk', size: 1234, sha256: 'a'.repeat(64) });
	});

	it('leaves alone what is not finished, not newer, or has no app in it', () => {
		for (const over of [{ draft: true }, { prerelease: true }, { assets: [] }, { tag_name: 'v2.0.0' }, { tag_name: undefined }]) expect(readRelease(release(over), '2.0.0')).toBeNull();
		expect(readRelease(null, '2.0.0')).toBeNull();
	});

	it('takes a release without a checksum, and trusts no strange one', () => {
		const assets = [{ name: 'a.APK', browser_download_url: 'u', size: 1, digest: 'md5:abc' }];
		expect(readRelease(release({ assets }), '2.0.0')?.sha256).toBeNull();
	});

	it('skips unusable downloads and rejects invalid tags', () => {
		const apk = release().assets[1];
		for (const tag_name of ['v9.x', 'v9.0.0-beta', 'v9/../../2']) expect(readRelease(release({ tag_name }), '1')).toBeNull();
		for (const assets of [{}, [null], [{ ...apk, size: 0 }], [{ ...apk, browser_download_url: '' }]]) {
			expect(readRelease(release({ assets }), '1')).toBeNull();
		}
		expect(readRelease(release({ assets: [null, {}, apk] }), '1')?.size).toBe(1234);
	});

	it('cannot be talked into another folder', () => {
		expect(pathOf({ version: '../../9', notes: '', url: '', size: 1, sha256: null })).toBe('updates/tractatus-....9.apk');
	});
});

describe('the eye between shut and open', () => {
	it('starts and ends on the drawn lids', () => {
		const numbers = (path: string) => path.match(/-?[\d.]+/g)!.map(Number);
		for (const lid of [LID, UNDER]) {
			numbers(between(SHUT, lid, 0)).forEach((n, i) => expect(n).toBeCloseTo(numbers(SHUT)[i], 2));
			numbers(between(SHUT, lid, 1)).forEach((n, i) => expect(n).toBeCloseTo(numbers(lid)[i], 2));
		}
	});
});

describe('the newest app, for the website', () => {
	const ask = async (answer: Response | Error) => GET({ fetch: async () => { if (answer instanceof Error) throw answer; return answer; } } as never);

	it('is told apart from its notes and kept at the edge', async () => {
		const response = await ask(Response.json(release()));
		expect(await response.json()).toEqual({ version: '2.1.0', url: 'https://example.com/a.apk', size: 1234, sha256: 'a'.repeat(64) });
		expect(response.headers.get('cache-control')).toContain('s-maxage');
	});

	it('is not made up, or kept, when GitHub does not answer', async () => {
		for (const answer of [new Error('timed out'), new Response('', { status: 403 }), Response.json(release({ assets: [] }))]) {
			const response = await ask(answer);
			expect(response.status).toBe(502);
			expect(response.headers.get('cache-control')).toBe('no-store');
		}
	});
});
