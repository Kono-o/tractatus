import { afterEach, expect, it, vi } from 'vitest';
import { copyText } from '../src/lib/clipboard';

afterEach(() => vi.unstubAllGlobals());

it('reports unavailable and synchronously denied clipboard writes as rejections', async () => {
	vi.stubGlobal('navigator', {});
	await expect(copyText('text')).rejects.toThrow('unavailable');
	vi.stubGlobal('navigator', { clipboard: { writeText() { throw new Error('Denied'); } } });
	await expect(copyText('text')).rejects.toThrow('Denied');
});

it('writes during the user gesture without losing the clipboard receiver', async () => {
	const clipboard = { writeText: vi.fn(async function (this: unknown, _text: string) { expect(this).toBe(clipboard); }) };
	vi.stubGlobal('navigator', { clipboard });
	const pending = copyText('words');
	expect(clipboard.writeText).toHaveBeenCalledWith('words');
	await pending;
});
