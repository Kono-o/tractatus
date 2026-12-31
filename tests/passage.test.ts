import { expect, test } from 'vitest';
import { LONGEST, placeOf, quoteHash, quoteIn } from '$lib/passage';

test('a shared quote survives literal plus signs, emoji and punctuation', () => {
	const quote = "A + B's 📖 #1";
	expect(quoteIn(quoteHash(quote))).toBe(quote);
	expect(quoteIn('#q=%ff')).toBeNull();
});
test('links tolerate lone surrogates and never truncate halfway through a pair', () => {
	expect(quoteIn(quoteHash('x\ud800'))).toBe('x�');
	const prefix = 'a'.repeat(LONGEST - 1);
	expect(quoteIn(quoteHash(prefix + '📖'))).toBe(prefix);
});
test('matches preserve accents, vowel signs and UTF-16 offsets', () => {
	expect(placeOf('📖 Cafe\u0301!', 'CAFÉ')).toEqual([3, 8]);
	expect(placeOf('कि की', 'की')).toEqual([3, 5]);
	expect(placeOf('📖', '...')).toBeNull();
});
