import { afterEach, expect, it, vi } from 'vitest';
import { createRpc } from '../src/lib/api/rpc';
import { net } from '../src/lib/offline/net.svelte';

vi.mock('$env/static/public', () => ({ PUBLIC_SUPABASE_URL: 'https://db.test', PUBLIC_SUPABASE_ANON_KEY: 'anon' }));
afterEach(() => vi.unstubAllGlobals());

it('classifies a disconnect while the body is arriving as offline', async () => {
	const response = new Response('partial');
	vi.spyOn(response, 'text').mockRejectedValue(new TypeError('connection reset'));
	const call = createRpc(async () => response);
	await expect(call('test')).rejects.toMatchObject({ kind: 'offline' });
});

it('keeps the authorization status of an unreadable upstream response', async () => {
	const call = createRpc(async () => new Response('Unauthorized', { status: 401 }));
	await expect(call('test')).rejects.toMatchObject({ kind: 'unauthorized', status: 401 });
});

it('shares health checks and ignores delayed results after losing the network', async () => {
	const device = { onLine: true };
	vi.stubGlobal('navigator', device);
	let release!: () => void;
	const probe = vi.fn().mockReturnValueOnce(new Promise<void>((resolve) => (release = resolve))).mockResolvedValue(undefined);
	vi.stubGlobal('fetch', probe);
	const first = net.check();
	const second = net.check();
	await Promise.resolve();
	expect(probe).toHaveBeenCalledOnce();
	device.onLine = false;
	await net.check();
	release();
	expect(await Promise.all([first, second])).toEqual([false, false]);
	expect(net.online).toBe(false);
	device.onLine = true;
	expect(await net.check()).toBe(true);
	expect(net.online).toBe(true);
});
