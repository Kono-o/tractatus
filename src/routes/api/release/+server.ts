import { json } from '@sveltejs/kit';
import { findRelease } from '$lib/native/updater';
import type { RequestHandler } from './$types';

/** The newest Android app. GitHub counts who asks and how often, so the edge asks for everyone. */
export const GET: RequestHandler = async ({ fetch }) => {
	const found = await findRelease(fetch).catch(() => null);
	if (!found) return json({ message: 'GitHub is not answering.' }, { status: 502, headers: { 'cache-control': 'no-store' } });
	const { version, url, size, sha256 } = found;
	return json({ version, url, size, sha256 }, { headers: { 'cache-control': 'public, max-age=0, s-maxage=600, stale-while-revalidate=86400' } });
};
