import { expect, it, vi } from 'vitest';

vi.mock('$lib/api/auth.svelte', () => ({ auth: {} }));
vi.mock('$lib/api/supabase', () => ({ rpc: () => {} }));
const { missing } = await import('../src/lib/unfinished');

const whole = { avatarUrl: 'https://a.example/b.jpg', favorites: [{ bookId: 'OL1W', title: 'Ethics', bookAuthor: null, coverUrl: null }], goal: 12, followingCount: 1 };
const june = new Date('2026-06-10');

it('asks for nothing when all of it is there', () => expect(missing(whole, { hasRecoveryCode: true }, june)).toEqual([]));
it('asks only for what is missing', () => {
	expect(missing({ ...whole, favorites: [] }, { hasRecoveryCode: true }, june)).toEqual(['books']);
	expect(missing({ ...whole, avatarUrl: null, goal: null }, { hasRecoveryCode: false }, june)).toEqual(['you', 'goal', 'recovery']);
});
it('does not come back for company alone, or for a goal in December', () => {
	expect(missing({ ...whole, followingCount: 0, goal: null }, { hasRecoveryCode: true }, new Date('2026-12-27'))).toEqual([]);
	expect(missing({ ...whole, followingCount: 0, favorites: [] }, { hasRecoveryCode: true }, june)).toEqual(['books', 'people']);
	expect(missing({ ...whole, followingCount: 0, favorites: [] }, { hasRecoveryCode: false }, june)).toEqual(['books', 'people', 'recovery']);
});
