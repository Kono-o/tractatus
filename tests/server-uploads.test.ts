import { expect, test, vi } from 'vitest';
import { identify, readCapped } from '$lib/server/uploads';

vi.mock('$lib/api/rpc', () => ({ createRpc: vi.fn(), supabaseKey: 'test', supabaseUrl: 'https://example.test' }));

test('an upload exactly at the limit keeps every byte', async () => {
	const request = new Request('https://example.test', { method: 'POST', body: new Uint8Array([1, 2, 3]) });
	expect(await readCapped(request, 3)).toEqual(new Uint8Array([1, 2, 3]));
	expect(request.body?.locked).toBe(false);
});
test('a streaming upload without a declared length is cancelled on overflow', async () => {
	const cancel = vi.fn();
	const body = new ReadableStream({ pull(controller) { controller.enqueue(new Uint8Array(2)); }, cancel });
	expect(await readCapped({ body } as Request, 3)).toBeNull();
	expect(cancel).toHaveBeenCalledOnce();
	expect(body.locked).toBe(false);
});
test('invalid sessions fail before creating an upload client', async () => {
	const request = new Request('https://example.test', { headers: { authorization: 'Bearer test' } });
	for (const value of [null, {}, { id: 123 }, { id: ' ' }, { id: 'a', factors: {} }, { id: 'b', factors: [null] }]) {
		expect(await identify(request, async () => Response.json(value))).toBeNull();
	}
});

test('a disconnected stream never returns the partial image', async () => {
	let first = true;
	const body = new ReadableStream({ pull(controller) {
		if (first) controller.enqueue(new Uint8Array([1, 2]));
		else controller.error(new Error('Disconnected'));
		first = false;
	} });
	expect(await readCapped({ body } as Request, 100)).toBeUndefined();
	expect(body.locked).toBe(false);
});
