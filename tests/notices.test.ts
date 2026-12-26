import { describe, expect, it } from 'vitest';
import type { Notice } from '../src/lib/api/schema';
import { company, gather } from '../src/lib/notices';

let id = 0;
const notice = (kind: Notice['kind'], who: string, slug: string | null = 'one', read = true): Notice => ({
	id: String(++id), kind, actor: { userId: who, username: who, avatarSeed: null, avatarUrl: null } as Notice['actor'],
	title: slug, slug, bookId: null, owner: 'ada', body: kind === 'comment' ? 'Well said.' : null, createdAt: '2026-06-01T00:00:00Z', read
});

describe('gather', () => {
	it('tells the likes of one thing once', () => {
		const [likes, other, ...rest] = gather([notice('like', 'bertrand'), notice('like', 'gottlob', 'two'), notice('like', 'gottlob', 'one', false), notice('like', 'bertrand')]);
		expect(rest).toEqual([]);
		expect(likes.actor.username).toBe('bertrand');
		expect(likes.others.map((p) => p.username)).toEqual(['gottlob']);
		expect(likes.read).toBe(false);
		expect(other.others).toEqual([]);
	});
	it('keeps what was said, and forgets a second follow', () => {
		const news = gather([notice('follow', 'gottlob', null), notice('comment', 'gottlob'), notice('comment', 'gottlob'), notice('follow', 'gottlob', null), notice('follow', 'ada', null)]);
		expect(news.map((n) => n.kind)).toEqual(['follow', 'comment', 'comment', 'follow']);
	});
	it('names the company', () => {
		expect(gather([notice('like', 'a')]).map(company)).toEqual(['']);
		expect(gather([notice('like', 'a'), notice('like', 'b')]).map(company)).toEqual([' and @b']);
		expect(gather(['a', 'b', 'c'].map((who) => notice('like', who))).map(company)).toEqual([' and 2 others']);
	});
});
