import { auth } from '$lib/api/auth.svelte';
import { followingFeed, getEssay, getFeed, myBookmarks, myChats, myEssay, myEssays, myNotices } from '$lib/api/queries';
import { publicRpc } from '$lib/api/rpc';
import { net } from './net.svelte';

/**
 * Puts by what a reader most likely wants on a train: the essays they saved, the ones they are writing,
 * and the lists those are found in. A few times a day, one after the other, when nothing else is going on.
 */
const KEY = 'tractatus:stocked';
const EVERY = 6 * 60 * 60_000;
const SAVED = 12;
const OWN = 6;

export async function stock(): Promise<void> {
	const { userId, username } = auth;
	if (!userId || !username || !net.online || (navigator as Navigator & { connection?: { saveData?: boolean } }).connection?.saveData) return;
	try {
		const [who, at] = (localStorage.getItem(KEY) ?? '').split(' ');
		if (who === userId && Date.now() - Number(at) < EVERY) return;
		localStorage.setItem(KEY, `${userId} ${Date.now()}`);
	} catch {
		return;
	}
	const call = publicRpc(fetch);
	const still = () => auth.userId === userId && net.online;
	const quietly = <T>(read: () => Promise<T>) => (still() ? read().catch(() => null) : Promise.resolve(null));
	await quietly(() => getFeed(call, { kind: 'essay', limit: 15 }));
	await quietly(() => followingFeed());
	await quietly(() => myChats());
	await quietly(() => myNotices());
	const saved = await quietly(() => myBookmarks());
	for (const item of (saved?.items ?? []).slice(0, SAVED)) if (item.kind === 'essay') await quietly(() => getEssay(call, item.author.username, item.slug));
	const own = await quietly(() => myEssays(username));
	for (const { id } of (own?.items ?? []).slice(0, OWN)) await quietly(() => myEssay(id));
}
