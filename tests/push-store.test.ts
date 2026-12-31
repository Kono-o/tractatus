// @vitest-environment happy-dom
import { afterEach, expect, it, vi } from 'vitest';
import { push } from '../src/lib/stores/push.svelte';

const api = vi.hoisted(() => ({
	accessToken: vi.fn(),
	savePush: vi.fn(),
	dropPush: vi.fn(),
	inBrowser: { allowed: vi.fn(), ask: vi.fn(), address: vi.fn(), clear: vi.fn(), heard: vi.fn() },
	toasts: { error: vi.fn() }
}));
vi.mock('$lib/api/mutations', () => api);
vi.mock('$lib/api/supabase', () => api);
vi.mock('$lib/push', () => api);
vi.mock('$lib/stores/toasts.svelte', () => api);
vi.mock('$lib/native', () => ({ isNativeApp: () => false }));
vi.mock('$lib/site', () => ({ siteOrigin: () => 'https://example.test' }));

afterEach(() => vi.unstubAllGlobals());

it('routes foreground messages only to the active reader and drops stale registration attempts', async () => {
	vi.stubGlobal('fetch', async () => Response.json({ key: 'server' }));
	const first = vi.fn();
	const second = vi.fn();
	api.inBrowser.allowed.mockResolvedValue('granted');
	api.inBrowser.ask.mockResolvedValue('granted');
	api.inBrowser.clear.mockResolvedValue(undefined);
	await push.follow('a', first);
	const receive = api.inBrowser.heard.mock.calls[0][0];
	receive({ body: 'one' });
	expect(first).toHaveBeenCalledTimes(1);
	api.accessToken.mockResolvedValue(null);
	await push.turnOn();
	expect(push.on).toBe(false);
	expect(api.toasts.error).toHaveBeenCalledOnce();
	api.accessToken.mockResolvedValue('header.' + btoa(JSON.stringify({ session_id: 'a' })) + '.signature');
	let send!: (value: object) => void;
	api.inBrowser.address.mockReturnValue(new Promise((resolve) => (send = resolve)));
	const enabling = push.turnOn();
	await vi.waitFor(() => expect(api.inBrowser.address).toHaveBeenCalledOnce());
	await push.follow(null, first);
	receive({ body: 'signed out' });
	send({ endpoint: 'old' });
	await enabling;
	expect(api.savePush).not.toHaveBeenCalled();
	expect(push.on).toBe(false);
	await push.follow('b', second);
	receive({ body: 'two' });
	expect(first).toHaveBeenCalledTimes(1);
	expect(second).toHaveBeenCalledWith({ body: 'two' });
	expect(api.inBrowser.heard).toHaveBeenCalledOnce();
});
