import { expect, it, vi } from 'vitest';
import { social } from '../src/lib/stores/social.svelte';

const api = vi.hoisted(() => ({ mySocial: vi.fn() }));
vi.mock('$lib/api/queries', () => api);
vi.mock('$lib/api/mutations', () => ({}));
vi.mock('$lib/offline/net.svelte', () => ({ net: { online: false } }));
vi.mock('$lib/stores/light.svelte', () => ({ light: {} }));
vi.mock('$lib/stores/push.svelte', () => ({ push: {} }));
vi.mock('$lib/stores/toasts.svelte', () => ({ toasts: {} }));

it('keeps a privacy change while accepting unrelated news from a stale poll', async () => {
	api.mySocial.mockResolvedValue({ messagesFrom: 'everyone', unread: 3, countsTime: true });
	const poll = social.load('a');
	const finish = social.changingPreference('messagesFrom');
	social.messagesFrom = 'nobody';
	finish();
	await poll;
	expect(social.messagesFrom).toBe('nobody');
	expect(social.unread).toBe(3);
	expect(social.countsTime).toBe(true);
	await social.load('a');
	expect(social.messagesFrom).toBe('everyone');
	await social.load(null);
	expect(social.countsTime).toBe(false);
	expect(social.unread).toBe(0);
});
