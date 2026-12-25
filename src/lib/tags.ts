/** As the database spells them: lower case, words joined by dashes, 30 characters. It has the last word. */
export const cleanTag = (raw: string): string =>
	raw
		.normalize('NFKD')
		.replace(/[\u0300-\u036f]/g, '')
		.toLowerCase()
		.replace(/['‘’"“”]/g, '')
		.replaceAll('ß', 'ss')
		.replaceAll('æ', 'ae')
		.replaceAll('œ', 'oe')
		.replace(/[^a-z0-9]+/g, '-')
		.slice(0, 31)
		.replace(/^-+|-+$/g, '')
		.slice(0, 30)
		.replace(/-+$/, '');

export const MAX_TAGS = 5;
