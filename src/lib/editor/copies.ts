import type { CopyStore, LocalCopy } from './session.svelte';

/** Device copies of unsaved work, namespaced by account so a shared computer keeps them apart. */
export function localCopies(userId: string): CopyStore {
	const key = (id: string) => `tractatus:draft:v2:${userId}:${id}`;
	return {
		read(id) {
			try {
				const copy = JSON.parse(localStorage.getItem(key(id)) ?? 'null') as LocalCopy | null;
				return copy && typeof copy.content === 'string' && typeof copy.title === 'string' ? copy : null;
			} catch {
				return null;
			}
		},
		write(copy) {
			try {
				localStorage.setItem(key(copy.id), JSON.stringify(copy));
				return true;
			} catch {
				return false;
			}
		},
		clear(id) {
			try {
				localStorage.removeItem(key(id));
			} catch {
				/* nothing was stored */
			}
		}
	};
}

/** What is on this device and not on the server, or not like this. */
export function keptCopies(userId: string): LocalCopy[] {
	const prefix = `tractatus:draft:v2:${userId}:`;
	const found: LocalCopy[] = [];
	try {
		for (const key of Object.keys(localStorage)) {
			if (!key.startsWith(prefix)) continue;
			const copy = localCopies(userId).read(key.slice(prefix.length));
			if (copy) found.push(copy);
		}
	} catch {
		/* storage unavailable */
	}
	return found.sort((a, b) => b.at - a.at);
}

/** Essays started here that never reached the server. */
export const unsentDrafts = (userId: string): LocalCopy[] => keptCopies(userId).filter((copy) => copy.rev === null);
