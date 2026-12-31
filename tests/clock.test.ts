// @vitest-environment happy-dom
import { beforeEach, expect, it, vi } from 'vitest';
import { finished, forgetTime, sendLeft, sendTime } from '../src/lib/stores/clock';

const api = vi.hoisted(() => ({
	auth: { userId: 'a' },
	social: { countsTime: true },
	noteTime: vi.fn()
}));
vi.mock('$lib/api/auth.svelte', () => api);
vi.mock('$lib/api/mutations', () => api);
vi.mock('$lib/stores/social.svelte', () => api);

beforeEach(() => {
	api.auth.userId = 'a';
	api.social.countsTime = true;
	api.noteTime.mockReset().mockResolvedValue({ ok: true });
	localStorage.clear();
	forgetTime();
	sendLeft();
});

it('never restores an erased entry when an old submission fails', async () => {
	finished('essay');
	api.noteTime.mockRejectedValueOnce(new Error('offline'));
	const sending = sendTime();
	forgetTime();
	await sending;
	await sendTime();
	expect(localStorage.length).toBe(0);
	expect(api.noteTime).toHaveBeenCalledTimes(1);
});

it('keeps a refused batch for the right reader and respects the time preference', async () => {
	finished('essay');
	api.noteTime.mockResolvedValueOnce({ ok: false, error: 'rate_limited' });
	await sendTime();
	api.auth.userId = 'b';
	sendLeft();
	api.auth.userId = 'a';
	api.social.countsTime = false;
	sendLeft();
	expect(api.noteTime).toHaveBeenCalledTimes(1);
	api.social.countsTime = true;
	await sendTime();
	expect(api.noteTime).toHaveBeenCalledTimes(2);
	expect(api.noteTime.mock.calls[1]).toEqual(api.noteTime.mock.calls[0]);
	expect(localStorage.length).toBe(0);
});

it('retains entries past the batch limit for the next send', async () => {
	for (let i = 0; i < 205; i++) finished(String(i));
	await sendTime();
	await sendTime();
	expect(api.noteTime.mock.calls.map(([entries]) => entries.length)).toEqual([200, 5]);
});

it('preserves all 205 entries across a refused batch and a restart between retries', async () => {
	for (let i = 0; i < 205; i++) finished(String(i));
	api.noteTime.mockRejectedValueOnce(new Error('offline'));
	await sendTime();
	const saved = () => JSON.parse(localStorage.getItem('tractatus:time:a')!).entries;
	expect(saved()).toHaveLength(205);
	await sendTime();
	expect(saved()).toHaveLength(5);
	api.auth.userId = 'b';
	sendLeft();
	api.auth.userId = 'a';
	sendLeft();
	expect(api.noteTime.mock.calls.map(([entries]) => entries.length)).toEqual([200, 200, 5]);
	expect(new Set(api.noteTime.mock.calls.slice(1).flatMap(([entries]) => entries.map((entry: { essay: string }) => entry.essay))).size).toBe(205);
});

it('salvages good entries after broken legacy storage and invalid dates', async () => {
	localStorage.setItem('tractatus:time', '{');
	const entry = { day: '2024-02-29', kind: 'reading', seconds: 12 };
	localStorage.setItem('tractatus:time:a', JSON.stringify({ owner: 'a', entries: [null, { ...entry, day: '2025-02-29' }, entry] }));
	await sendTime();
	expect(api.noteTime).toHaveBeenCalledWith([entry]);
});
