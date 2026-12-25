/** What the keys do when the markdown itself is being written. Each answer replaces `from`–`to` with `text`. */
export interface RawEdit {
	from: number;
	to: number;
	text: string;
	/** What is selected afterwards. */
	select: [number, number];
}

const lineStart = (text: string, at: number) => (at ? text.lastIndexOf('\n', at - 1) + 1 : 0);
const lineEnd = (text: string, at: number) => (text.indexOf('\n', at) < 0 ? text.length : text.indexOf('\n', at));
const ITEM = /^(\s*(?:> ?)*)(?:([-*+])|(\d{1,9})([.)]))( +)(\[[ xX]\] )?/;

/** Puts marks around the selection, or takes them off again. */
export function wrap(text: string, from: number, to: number, open: string, close = open): RawEdit {
	const inside = text.slice(from, to);
	if (from >= open.length && text.slice(from - open.length, from) === open && text.slice(to, to + close.length) === close) {
		return { from: from - open.length, to: to + close.length, text: inside, select: [from - open.length, to - open.length] };
	}
	if (inside.length >= open.length + close.length && inside.startsWith(open) && inside.endsWith(close)) {
		const bare = inside.slice(open.length, inside.length - close.length);
		return { from, to, text: bare, select: [from, from + bare.length] };
	}
	return { from, to, text: open + inside + close, select: [from + open.length, to + open.length] };
}

export function link(text: string, from: number, to: number, address = ''): RawEdit {
	const inside = text.slice(from, to);
	const made = `[${inside}](${address})`;
	const at = !inside ? from + 1 : address ? from + made.length : from + inside.length + 3;
	return { from, to, text: made, select: [at, at] };
}

/** Starts each selected line with something, or takes it away if all of them have it. */
export function prefix(text: string, from: number, to: number, mark: string): RawEdit {
	const [start, end] = [lineStart(text, from), lineEnd(text, to)];
	const lines = text.slice(start, end).split('\n');
	const all = lines.every((l) => l.startsWith(mark));
	const heading = /^#+ $/.test(mark);
	const done = lines.map((l) => (all ? l.slice(mark.length) : mark + (heading ? l.replace(/^#+ /, '') : l))).join('\n');
	const shift = done.length - (end - start);
	return { from: start, to: end, text: done, select: from === to ? [Math.max(start, from + shift), Math.max(start, to + shift)] : [start, start + done.length] };
}

/** Goes on with a list or a quote. On an item with nothing in it, ends it. */
export function enter(text: string, at: number): RawEdit | null {
	const start = lineStart(text, at);
	const line = text.slice(start, at);
	const item = ITEM.exec(line);
	const lead = (item ?? /^\s*(?:> ?)+/.exec(line))?.[0];
	if (!lead) return null;
	if (line.length === lead.length && !text.slice(at, lineEnd(text, at)).trim()) return { from: start, to: at, text: '', select: [start, start] };
	const next = item ? `${item[1]}${item[2] ?? `${Number(item[3]) + 1}${item[4]}`}${item[5]}${item[6] ? '[ ] ' : ''}` : lead;
	return { from: at, to: at, text: `\n${next}`, select: [at + next.length + 1, at + next.length + 1] };
}

/** Moves list items in or out. Anywhere else Tab goes on to the next control, as it does on every page. */
export function indent(text: string, from: number, to: number, out: boolean): RawEdit | null {
	const [start, end] = [lineStart(text, from), lineEnd(text, to)];
	const lines = text.slice(start, end).split('\n');
	if (!lines.some((l) => ITEM.test(l))) return null;
	const moved = lines.map((l) => (out ? l.replace(/^( {1,2}|\t)/, '') : l && `  ${l}`));
	const first = moved[0].length - lines[0].length;
	const done = moved.join('\n');
	return { from: start, to: end, text: done, select: [Math.max(start, from + first), Math.max(start, to + done.length - (end - start))] };
}
