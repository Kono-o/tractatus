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
		return d && typeof d.review === 'string' ? d : null;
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

/** Whether any review is waiting here to be finished. */
export function hasReviewDrafts(user: string): boolean {
	try {
		return Object.keys(localStorage).some((name) => name.startsWith(key(user, '')));
	} catch {
		return false;
	}
}
