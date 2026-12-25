import { expect, test } from 'vitest';
import { looksLikeMarkdown } from '../src/lib/editor/paste';

test.each(['# Title', 'a **bold** word', '- one\n- two', '1. a\n2. b', '```js\nx\n```', '[a](https://x.y)', '> quoted', '- [ ] todo', 'a ==mark== b'])('markdown: %j', (text) => {
	expect(looksLikeMarkdown(text)).toBe(true);
});
test.each(['Plain words.', '2 * 3 * 4 = 24', 'a - b', '#hashtag', 'if x == y and y == z', 'an [aside] (really)', '- a lone dash'])('prose: %j', (text) => {
	expect(looksLikeMarkdown(text)).toBe(false);
});
