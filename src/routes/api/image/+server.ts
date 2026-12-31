import { createHash } from 'node:crypto';
import { json } from '@sveltejs/kit';
import type { Result } from '$lib/api/schema';
import { SMALL } from '$lib/pictures';
import { publicBase, put, remove, storageConfigured } from '$lib/server/r2';
import { headers, identify, readCapped, refuse, sniff } from '$lib/server/uploads';
import type { RequestHandler } from './$types';

/** Vercel stops at 4.5 MB. The browser shrinks photographs long before that. */
const MAX_BYTES = 4 * 1024 * 1024;

export const OPTIONS: RequestHandler = () => new Response(null, { status: 204, headers });

const bytesOf = async (part: FormDataEntryValue | null) => (part instanceof File ? new Uint8Array(await part.arrayBuffer()) : null);
const side = (part: FormDataEntryValue | null) => {
	const n = Number(part);
	return Number.isInteger(n) && n > 0 && n < 20_000 ? n : null;
};

/**
 * A picture for an essay, with a small copy for small places. It is named after its own bytes, so
 * sending the same one again stores nothing new.
 */
export const POST: RequestHandler = async ({ request, fetch }) => {
	if (!storageConfigured()) return refuse(501, 'This site does not store pictures yet. Use the address of one instead.');
	if (Number(request.headers.get('content-length')) > MAX_BYTES + 10_000) return refuse(413, 'That picture is larger than 4 MB.');
	const user = await identify(request, fetch);
	if (!user) return refuse(401, 'Your session expired. Sign in again.');

	let bytes: Uint8Array | null | undefined;
	let small: Uint8Array | null = null;
	let [width, height]: (number | null)[] = [null, null];
	if (request.headers.get('content-type')?.toLowerCase().startsWith('multipart/form-data')) {
		const raw = await readCapped(request, MAX_BYTES + 10_000);
		if (raw === undefined) return refuse(400, 'The upload was interrupted. Try again.');
		if (!raw) return refuse(413, 'That picture is larger than 4 MB.');
		const form = await new Response(raw, { headers: { 'content-type': request.headers.get('content-type')! } }).formData().catch(() => null);
		[bytes, small] = [await bytesOf(form?.get('full') ?? null), await bytesOf(form?.get('small') ?? null)];
		[width, height] = [side(form?.get('width') ?? null), side(form?.get('height') ?? null)];
	} else {
		bytes = await readCapped(request, MAX_BYTES); // Apps from before there were small copies.
		if (bytes === undefined) return refuse(400, 'The upload was interrupted. Try again.');
		if (!bytes) return refuse(413, 'That picture is larger than 4 MB.');
	}
	if (!bytes?.length) return refuse(400, 'No picture arrived. Try again.');
	if (bytes.length + (small?.length ?? 0) > MAX_BYTES) return refuse(413, 'That picture is larger than 4 MB.');
	const kind = sniff(bytes);
	if (!kind) return refuse(415, 'Use a JPEG, PNG, WebP or GIF picture.');
	if (small && (sniff(small)?.ext !== kind.ext || !width || !height)) small = null;

	const name = createHash('sha256').update(bytes).digest('hex').slice(0, 24) + (width && height ? `-${width}x${height}${small ? 's' : ''}` : '');
	const key = `images/${user.id}/${name}.${kind.ext}`;
	const smallKey = `images/${user.id}/${name}-${SMALL}.${kind.ext}`;
	// Counted first: the count is what limits how much one account can store.
	const counted = await user.rpc<Result<{ known: boolean }>>('record_upload', { p_key: key, p_bytes: bytes.length + (small?.length ?? 0) }).catch(() => null);
	if (!counted?.ok) return refuse(counted?.error === 'rate_limited' ? 429 : counted ? 400 : 502, counted?.message ?? 'The picture could not be saved. Try again.');
	try {
		// Sent even if it is known: it costs no room, and mends one that never arrived.
		const writes = await Promise.allSettled([put(key, bytes, kind.type), small && put(smallKey, small, kind.type)]);
		const failure = writes.find(write => write.status === 'rejected');
		if (failure) throw failure.reason;
	} catch (e) {
		console.error('image upload failed', e);
		if (!counted.known) await Promise.allSettled([remove(key), ...(small ? [remove(smallKey)] : [])]);
		return refuse(502, 'The picture could not be saved. Try again.');
	}
	const gone = (await user.rpc<string[] | null>('sweep_uploads').catch(() => [])) ?? [];
	await Promise.allSettled(gone.flatMap((old) => [remove(old), ...(/\dx\d+s\.\w+$/.test(old) ? [remove(old.replace(/(\.\w+)$/, `-${SMALL}$1`))] : [])]));
	return json({ ok: true, url: `${publicBase()}/${key}` }, { headers });
};
