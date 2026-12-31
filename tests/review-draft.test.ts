// @vitest-environment happy-dom
import { expect, it } from 'vitest';
import { discardReviewDraft, keepReviewDraft, readReviewDraft } from '../src/lib/review-draft';

it('protects newer review edits and keeps unrelated log fields out of recovered drafts', () => {
	const draft = { review: 'Reading', liked: true, rating: 4.5, spoilers: false, reread: false };
	const legacy = { ...draft, id: 'wrong', page: 7 };
	keepReviewDraft('a', 'book', legacy);
	expect(readReviewDraft('a', 'book')).toEqual(draft);
	expect(readReviewDraft('b', 'book')).toBeNull();
	const newer = { ...draft, spoilers: true };
	keepReviewDraft('a', 'book', newer);
	discardReviewDraft('a', 'book', draft);
	expect(readReviewDraft('a', 'book')).toEqual(newer);
	discardReviewDraft('a', 'book', newer);
	expect(readReviewDraft('a', 'book')).toBeNull();
});
