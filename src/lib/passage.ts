/**
 * Passages: a stretch of an essay or a review that somebody chose, carried in the address after `#q=`
 * and found again by its words. Only letters and numbers count, so a changed quotation mark or a word
 * put in italics since does not lose it.
 */
export const LONGEST = 600;

export const quoteHash = (quote: string | null | undefined): string => (quote ? `#q=${encodeURIComponent(quote.replace(/[\uD800-\uDFFF]/gu, '\uFFFD')).replace(/%20/g, '+').replace(/'/g, '%27')}` : '');
export function quoteIn(hash: string): string | null {
	if (!hash.startsWith('#q=')) return null;
	try {
		return decodeURIComponent(hash.slice(3).replace(/\+/g, ' ')).trim().slice(0, LONGEST).replace(/[\uD800-\uDBFF]$/, '') || null;
	} catch {
		return null;
	}
}

const counts = /[\p{L}\p{N}]/u;
const mark = /\p{M}/u;
/** The letters of a text, and the UTF-16 span of each in the original string. */
function letters(text: string): { plain: string; from: number[]; to: number[] } {
	let plain = '';
	const from: number[] = [];
	const to: number[] = [];
	for (let i = 0; i < text.length; ) {
		const char = String.fromCodePoint(text.codePointAt(i)!);
		let end = i + char.length;
		if (counts.test(char)) {
			// A selection must include the vowel signs or accents belonging to its last letter.
			while (end < text.length) {
				const next = String.fromCodePoint(text.codePointAt(end)!);
				if (!mark.test(next)) break;
				end += next.length;
			}
			for (const small of text.slice(i, end).normalize('NFC').toLowerCase()) {
				plain += small;
				for (let k = 0; k < small.length; k++) {
					from.push(i);
					to.push(end);
				}
			}
		}
		i = end;
	}
	return { plain, from, to };
}

/** Where the passage is in a text: from and up to. */
export function placeOf(text: string, quote: string): [number, number] | null {
	const { plain, from, to } = letters(text);
	const wanted = letters(quote).plain;
	const start = wanted ? plain.indexOf(wanted) : -1;
	return start < 0 ? null : [from[start], to[start + wanted.length - 1]];
}

/** What is not part of the words: the numbers of footnotes, formulas, the names of code. */
const LEFT_OUT = 'sup, .katex, pre, script, style, button';

export function rangeOf(root: Element, quote: string): Range | null {
	const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT, (node) => (node.parentElement?.closest(LEFT_OUT) ? NodeFilter.FILTER_REJECT : NodeFilter.FILTER_ACCEPT));
	const nodes: Text[] = [];
	let text = '';
	const starts: number[] = [];
	while (walker.nextNode()) {
		nodes.push(walker.currentNode as Text);
		starts.push(text.length);
		text += (walker.currentNode as Text).data;
	}
	const place = placeOf(text, quote);
	if (!place) return null;
	const spot = (offset: number): [Text, number] => {
		let i = starts.length - 1;
		while (i > 0 && starts[i] >= offset) i--;
		return [nodes[i], offset - starts[i]];
	};
	const range = document.createRange();
	let first = nodes.length - 1;
	while (first > 0 && starts[first] > place[0]) first--;
	range.setStart(nodes[first], place[0] - starts[first]);
	range.setEnd(...spot(place[1]));
	return range;
}

/** Goes to a passage and marks it for a while. False when it is not there. */
export function show(root: Element, quote: string): boolean {
	const range = rangeOf(root, quote);
	if (!range) return false;
	for (const node of [range.startContainer, range.endContainer]) {
		for (let parent = node.parentElement; parent; parent = parent.parentElement) {
			if (parent instanceof HTMLDetailsElement) parent.open = true;
		}
	}
	const reduced = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
	scrollTo({ top: Math.max(0, scrollY + range.getBoundingClientRect().top - innerHeight * 0.3), behavior: reduced ? 'instant' : 'smooth' });
	if (typeof CSS !== 'undefined' && CSS.highlights && typeof Highlight === 'function') {
		CSS.highlights.set('passage', new Highlight(range));
	} else {
		getSelection()?.removeAllRanges();
		getSelection()?.addRange(range);
	}
	return true;
}
export const forget = (): void => void (typeof CSS !== 'undefined' && CSS.highlights?.delete('passage'));

/** What is selected inside `root`, as it would be quoted. Null when nothing is, or something outside of it. */
export function selected(root: Element | undefined): { quote: string; range: Range } | null {
	const selection = getSelection();
	if (!root || !selection || selection.isCollapsed || !selection.rangeCount) return null;
	const range = selection.getRangeAt(0);
	if (!root.contains(range.commonAncestorContainer)) return null;
	const ancestor = range.commonAncestorContainer;
	if ((ancestor instanceof Element ? ancestor : ancestor.parentElement)?.closest(LEFT_OUT)) return null;
	const copy = range.cloneContents();
	for (const part of copy.querySelectorAll(LEFT_OUT)) part.remove();
	for (const br of copy.querySelectorAll('br')) br.replaceWith('\n');
	for (const block of copy.querySelectorAll('p, li, h1, h2, h3, h4, h5, h6, blockquote, td')) block.append('\n');
	const quote = tidy(copy.textContent ?? '');
	return counts.test(quote) ? { quote, range } : null;
}
export const tidy = (text: string): string => text.replace(/[ \t\r]+/g, ' ').replace(/ ?\n\s*/g, '\n').trim();

/** The sentences of a rendered text, by paragraph, for choosing one with a finger. */
export function sentences(root: ParentNode): string[][] {
	const out: string[][] = [];
	const split = 'Segmenter' in Intl ? new Intl.Segmenter('en', { granularity: 'sentence' }) : null;
	for (const block of root.querySelectorAll('p, li, h1, h2, h3, h4, h5, h6')) {
		if (block.closest('.footnotes, pre, table') || block.querySelector(':scope p, .katex')) continue;
		const copy = block.cloneNode(true) as Element;
		for (const part of copy.querySelectorAll(`${LEFT_OUT}, ul, ol`)) part.remove();
		for (const br of copy.querySelectorAll('br')) br.replaceWith('\n');
		const text = tidy(copy.textContent ?? '');
		if (!counts.test(text)) continue;
		out.push(split ? [...split.segment(text)].map((s) => s.segment.trim()).filter(Boolean) : text.split(/(?<=[.!?…]["”’)]?)\s+/));
	}
	return out;
}
