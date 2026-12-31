import type { CopyStore, LocalCopy } from './session.svelte';

/** Device copies of unsaved work, namespaced by account so a shared computer keeps them apart. */
export function localCopies(userId: string): CopyStore {
	const key = (id: string) => `tractatus:draft:v2:${userId}:${id}`;
	return {
		read(id) {
			try {
				const copy = JSON.parse(localStorage.getItem(key(id)) ?? 'null') as LocalCopy | null;
				if (!copy || typeof copy.content !== 'string' || typeof copy.title !== 'string') return null;
				// The storage key identifies this draft. Older or damaged metadata must not
				// redirect its link to a different essay or throw while formatting the list.
				const at = Number.isFinite(copy.at) && Number.isFinite(new Date(copy.at).getTime()) ? copy.at : 0;
				const rev = Number.isSafeInteger(copy.rev) && copy.rev !== null && copy.rev >= 0 ? copy.rev : null;
				return { id, title: copy.title, content: copy.content, at, rev };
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
