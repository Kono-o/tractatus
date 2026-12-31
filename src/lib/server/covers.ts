/**
 * Book covers, by way of us. Open Library sends each one through two redirects, which takes seconds,
 * and lets nobody keep it for longer than three hours. What we have fetched once stays at the edge.
 */
export const COVER = /^(\d{1,12})-([SML])\.jpg$/;

/** The last few, for the pictures that go with a link: they are asked for again and again while something is new. */
const kept = new Map<string, Buffer>();

const MAX_IMAGE = 5_000_000;
const MAX_CACHE = 32_000_000;
let bytes = 0;
const fetching = new Map<string, Promise<Buffer | null>>();

async function picture(name: string, response: Response): Promise<Buffer | null> {
	if (!response.ok || !/^image\/jpe?g(?:;|$)/i.test(response.headers.get('content-type') ?? '')) {
		await response.body?.cancel().catch(() => {});
		if (response.status === 404) return null;
		throw new Error(`Cover service answered ${response.status}`);
	}
	if (Number(response.headers.get('content-length')) > MAX_IMAGE) {
		await response.body?.cancel().catch(() => {});
		return null;
	}
	const reader = response.body?.getReader();
	if (!reader) return null;
	const chunks: Uint8Array[] = [];
	let size = 0;
	try {
		for (;;) {
			const { done, value } = await reader.read();
			if (done) break;
			size += value.byteLength;
			if (size > MAX_IMAGE) {
				await reader.cancel().catch(() => {});
				return null;
			}
			chunks.push(value);
		}
	} finally {
		reader.releaseLock();
	}
	// A single dot is the catalogue's other way of saying there is no cover.
	if (size <= 500) return null;
	const cached = kept.get(name);
	if (cached) return cached;
	const data = Buffer.concat(chunks, size);
	while (kept.size >= 60 || bytes + size > MAX_CACHE) {
		const oldest = kept.keys().next().value!;
		bytes -= kept.get(oldest)!.length;
		kept.delete(oldest);
	}
	kept.set(name, data);
	bytes += size;
	return data;
}

function load(name: string, edge: boolean): Promise<Buffer | null> {
	if (!COVER.test(name)) return Promise.resolve(null);
	const known = kept.get(name);
	if (known) return Promise.resolve(known);
	// An edge lookup can call this very process's direct cover route.
	const key = edge && process.env.VERCEL_PROJECT_PRODUCTION_URL ? `edge:${name}` : name;
	const pending = fetching.get(name) ?? fetching.get(key);
	if (pending) return pending;
	const task = download(name, edge).finally(() => fetching.delete(key));
	fetching.set(key, task);
	return task;
}

async function download(name: string, edge: boolean): Promise<Buffer | null> {
	const site = process.env.VERCEL_PROJECT_PRODUCTION_URL;
	if (edge && site) {
		try {
			const response = await fetch(`https://${site}/api/cover/${name}`, { signal: AbortSignal.timeout(6000) });
			return await picture(name, response);
		} catch {
			return coverFile(name);
		}
	}
	const response = await fetch(`https://covers.openlibrary.org/b/id/${name}?default=false`, { signal: AbortSignal.timeout(9000) });
	return picture(name, response);
}

/** Null when there is no such cover. Throws when Open Library does not answer. */
export const coverFile = (name: string) => load(name, false);
/** The same through our own edge, which has most of them. */
export const nearCover = (name: string) => load(name, true);
