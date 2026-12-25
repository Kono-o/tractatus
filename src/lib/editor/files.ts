/** Reads a text file somebody wants to go on writing. The front matter other tools (and our export) add is not text. */
export function fromFile(source: string): { title: string; content: string } {
	let content = source.replace(/^\uFEFF/, '').replace(/\r\n?/g, '\n');
	let title = '';
	const front = /^---\n([\s\S]*?)\n---(?:\n|$)/.exec(content);
	if (front && /^[\w-]+:/m.test(front[1])) {
		content = content.slice(front[0].length);
		const raw = /^title:[ \t]*(.+)$/im.exec(front[1])?.[1].trim() ?? '';
		try {
			title = raw.startsWith('"') ? String(JSON.parse(raw)) : raw.replace(/^'([\s\S]*)'$/, '$1').replaceAll("''", "'");
		} catch {
			title = raw;
		}
	}
	content = content.trim();
	const heading = /^# +(.+?)(?: +#+)?(?:\n+|$)/.exec(content);
	if (heading && (!title || title === heading[1])) {
		title = heading[1];
		content = content.slice(heading[0].length);
	}
	return { title: title.replace(/\s+/g, ' ').slice(0, 200), content: content.trim() };
}

export const fileName = (title: string): string =>
	`${
		title
			.normalize('NFKD')
			.replace(/[\u0300-\u036f]/g, '')
			.toLowerCase()
			.replace(/[^\p{L}\p{N}]+/gu, '-')
			.replace(/^-+|-+$/g, '')
			.slice(0, 80) || 'untitled'
	}.md`;
