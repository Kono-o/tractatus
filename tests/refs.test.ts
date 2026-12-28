import { describe, expect, it, vi } from 'vitest';

vi.mock('$lib/api/supabase', () => ({ rpc: vi.fn() }));
vi.mock('$lib/api/avatar', () => ({ send: vi.fn() }));
import type { Ref } from '../src/lib/api/schema';
import { bits, cardOf, laidOut, linkRef, linksIn, refHref } from '../src/lib/refs';

const author = { userId: 'u', username: 'ada', avatarUrl: null, avatarSeed: null };
const video = 'https://youtu.be/dQw4w9WgXcQ';

describe('links in what somebody wrote', () => {
	it('end where the sentence goes on', () => {
		expect(linksIn('See https://a.test/x, (https://b.test/y) and https://c.test/z_(1).')).toEqual(['https://a.test/x', 'https://b.test/y', 'https://c.test/z_(1)']);
	});
	it('are left out at the end when a card says the same', () => {
		const card = { ...linkRef('https://a.test/x'), title: 'A page' };
		expect(laidOut('Look: https://a.test/x', [card])).toEqual({ words: 'Look:', things: [card] });
		expect(laidOut('https://a.test/x is good', [card]).words).toBe('https://a.test/x is good');
		expect(laidOut('Look: https://a.test/x', []).words).toBe('Look: https://a.test/x');
	});
	it('are played here if they can be, card or not', () => {
		expect(laidOut(`Listen ${video}`, [])).toEqual({ words: 'Listen', things: [linkRef(video)] });
		expect(laidOut(`${video} ${video}`, [linkRef(video)]).things).toHaveLength(1);
	});
	it('stand beside names', () => {
		expect(bits('@ada see https://a.test/x.').map((b) => [b.text, b.href])).toEqual([['@ada', '/@ada'], [' see ', undefined], ['a.test/x', 'https://a.test/x'], ['.', undefined]]);
	});
});

describe('something pointed at', () => {
	const essay: Ref = { kind: 'essay', id: 'e', title: 'One', slug: 'one', excerpt: 'It begins.', wordCount: 3, cover: null, author, quote: 'It ends.' };
	const comment: Ref = { kind: 'comment', id: 'c', body: 'No.', author, title: 'One', slug: 'one', bookId: null, owner: 'bob' };
	it('leads to the passage, or to the comment', () => {
		expect([essay, comment, { kind: 'essay', gone: true } as const].map(refHref)).toEqual(['/@ada/one#q=It+ends.', '/@bob/one#comment-c', null]);
	});
	it('becomes a card in an essay', () => {
		expect(cardOf(essay)).toEqual({ href: '/@ada/one#q=It+ends.', title: 'One', description: 'It ends.', image: null });
		expect(cardOf(comment)).toMatchObject({ title: '@ada on One', description: 'No.' });
		expect(cardOf({ kind: 'list', gone: true })).toBeNull();
	});
});
