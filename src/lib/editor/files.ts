/** Reads a text file somebody wants to go on writing. The front matter other tools (and our export) add is not text. */
export function fromFile(source: string): { title: string; content: string } {
	let content = source.replace(/^\uFEFF/, '').replace(/\r\n?/g, '\n');
	let title = '';
	const front = /^---[ \t]*\n([\s\S]*?)\n(?:---|\.\.\.)[ \t]*(?:\n|$)/.exec(content);
	if (front && /^[\w-]+:/m.test(front[1])) {
		content = content.slice(front[0].length);
		const raw = /^title:[ \t]*(.+)$/im.exec(front[1])?.[1].trim() ?? '';
		try {
			title = raw.startsWith('"') ? String(JSON.parse(raw)) : /^'.*'$/.test(raw) ? raw.slice(1, -1).replaceAll("''", "'") : raw;
		} catch {
			title = raw;
		}
	}
	// A first indented line can be a code block. Strip blank lines only.
	content = content.replace(/^(?:[ \t]*\n)+/, '').trimEnd();
	const heading = /^# +(.+?)(?: +#+)?(?:\n+|$)/.exec(content);
	if (heading && (!title || (title === heading[1] && !/^created:/m.test(front?.[1] ?? '')))) {
		title = heading[1];
		content = content.slice(heading[0].length);
	}
	return { title: Array.from(title.replace(/\s+/g, ' ').trim().slice(0, 400)).slice(0, 200).join(''), content: content.trimEnd() };
}

/** Safe on phones and Windows too, including inside a downloaded archive. */
export function fileName(title: string): string {
	const stem = title.normalize('NFKD').replace(/[\u0300-\u036f]/g, '').toLowerCase()
		.replace(/[^\p{L}\p{N}\p{M}]+/gu, '-').replace(/^-+|-+$/g, '');
	let name = '';
	let bytes = 0;
	for (const ch of stem) {
		const n = ch.codePointAt(0)!;
		bytes += n < 128 ? 1 : n < 2048 ? 2 : n < 65536 ? 3 : 4;
		if (bytes > 230 || name.length + ch.length > 80) break;
		name += ch;
	}
	name = name.replace(/-+$/, '') || 'untitled';
	if (/^(con|prn|aux|nul|com[1-9]|lpt[1-9])$/i.test(name)) name = '_' + name;
	return name + '.md';
}
