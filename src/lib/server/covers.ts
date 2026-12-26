/**
 * Book covers, by way of us. Open Library sends each one through two redirects, which takes seconds,
 * and lets nobody keep it for longer than three hours. What we have fetched once stays at the edge.
 */
export const COVER = /^(\d{1,12})-([SML])\.jpg$/;

/** The last few, for the pictures that go with a link: they are asked for again and again while something is new. */
const kept = new Map<string, Buffer>();

/** Null when there is no such cover. Throws when Open Library does not answer. */
export async function coverFile(name: string): Promise<Buffer | null> {
	const known = kept.get(name);
	if (known) return known;
	const response = await fetch(`https://covers.openlibrary.org/b/id/${name}?default=false`, { signal: AbortSignal.timeout(9000) });
	if (response.status === 404) return null;
	if (!response.ok || !/^image\/jpe?g/.test(response.headers.get('content-type') ?? '')) throw new Error(`Open Library answered ${response.status}`);
	const data = Buffer.from(await response.arrayBuffer());
	// Its other way of saying "no cover" is a picture of a single dot.
	if (data.length <= 500 || data.length > 5_000_000) return null;
	if (kept.size >= 60) kept.delete(kept.keys().next().value!);
	kept.set(name, data);
	return data;
}

/** The same through our own edge, which has most of them. */
export async function nearCover(name: string): Promise<Buffer | null> {
	const known = kept.get(name);
	if (known) return known;
	const site = process.env.VERCEL_PROJECT_PRODUCTION_URL;
	if (site) {
		const response = await fetch(`https://${site}/api/cover/${name}`, { signal: AbortSignal.timeout(6000) }).catch(() => null);
		if (response?.ok && response.headers.get('content-type') === 'image/jpeg') return Buffer.from(await response.arrayBuffer());
		if (response?.status === 404) return null;
	}
	return coverFile(name);
}
