import { afterEach, expect, test, vi } from 'vitest';
import { uploadImage, uploadCover } from '$lib/api/images';
import { send } from '$lib/api/avatar';

vi.mock('$lib/api/supabase', () => ({ accessToken: async () => 'test' }));
vi.mock('$lib/site', () => ({ siteOrigin: () => 'https://example.test' }));
afterEach(() => { vi.unstubAllGlobals(); });

test('a GIF over the limit is rejected before decoding any frames', async () => {
	const decode = vi.fn();
	vi.stubGlobal('createImageBitmap', decode);
	await expect(uploadImage({ type: 'image/gif', size: 4194305 } as File)).rejects.toThrow('4 MB');
	expect(decode).not.toHaveBeenCalled();
});

test('nonfinite crop offsets cannot turn into a blank cover', async () => {
	await expect(uploadCover({} as ImageBitmap, { x: NaN, y: 0, width: 1600, height: 900 })).rejects.toThrow('prepared');
});

test('an upload response belongs to the account that sent it', async () => {
	let current = true;
	vi.stubGlobal('fetch', async () => {
		current = false;
		return Response.json({ ok: true, avatarUrl: 'old' });
	});
	await expect(send('/api/avatar', 'POST', undefined, () => current)).rejects.toThrow('session expired');
});

test('a malformed success flag cannot be treated as a saved picture', async () => {
	vi.stubGlobal('fetch', async () => Response.json({ ok: 'false' }));
	await expect(send('/api/image', 'POST')).rejects.toThrow('did not work');
});
