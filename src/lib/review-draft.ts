/** A review being written, kept on this device until it is saved. Per account, so a shared computer keeps them apart. */
export interface ReviewDraft {
	rating: number | null;
	liked: boolean | null;
	reread: boolean;
	review: string;
	spoilers: boolean;
}

const key = (user: string, bookId: string) => `tractatus:review:${user}:${bookId}`;

export function readReviewDraft(user: string | null, bookId: string): ReviewDraft | null {
	if (!user) return null;
	try {
		const d = JSON.parse(localStorage.getItem(key(user, bookId)) ?? 'null') as ReviewDraft | null;
		if (!d || typeof d.review !== 'string') return null;
		// Only draft fields may be restored into a log, even from an earlier app version.
		return {
			review: d.review,
			rating: typeof d.rating === 'number' && d.rating >= 0.5 && d.rating <= 5 && Number.isInteger(d.rating * 2) ? d.rating : null,
			liked: typeof d.liked === 'boolean' ? d.liked : null,
			reread: d.reread === true,
			spoilers: d.spoilers === true
		};
	} catch {
		return null;
	}
}

/** Answers whether the device took it. */
export function keepReviewDraft(user: string | null, bookId: string, draft: ReviewDraft | null): boolean {
	if (!user) return false;
	try {
		if (draft) localStorage.setItem(key(user, bookId), JSON.stringify(draft));
		else localStorage.removeItem(key(user, bookId));
		return true;
	} catch {
		return false;
	}
}

/** An old save or Discard button must not remove a newer draft of the same book. */
export function discardReviewDraft(user: string | null, bookId: string, expected: ReviewDraft | null): void {
	const current = readReviewDraft(user, bookId);
	if (!expected || !current) return;
	if (current.review === expected.review && current.rating === expected.rating && current.liked === expected.liked &&
		current.reread === expected.reread && current.spoilers === expected.spoilers) keepReviewDraft(user, bookId, null);
}

/** Whether any review is waiting here to be finished. */
export function hasReviewDrafts(user: string): boolean {
	try {
		return Object.keys(localStorage).some((name) => name.startsWith(key(user, '')));
	} catch {
		return false;
	}
}
