/** Lower case letters without their marks, digits, and dashes between them, as `slugify` in the database has it. */
export const dashed = (raw: string): string =>
	raw
		.toLowerCase()
		.replaceAll('ß', 'ss')
		.replaceAll('æ', 'ae')
		.replaceAll('œ', 'oe')
		.normalize('NFKD')
		.replace(/[\u0300-\u036f'‘’"“”]/g, '')
		.replace(/[^a-z0-9]+/g, '-')
		.replace(/^-+|-+$/g, '');

export const LONGEST = 60;

/** The address an essay gets when its author does not choose one: `short_address` in the database. Empty when it will be a code. */
export function shortAddress(title: string): string {
	const whole = dashed(title);
	if (whole === 'untitled' || whole.length <= LONGEST) return whole === 'untitled' ? '' : whole;
	return whole
		.slice(0, LONGEST + 1)
		.replace(/-[^-]*$/, '')
		.replace(/(-(a|an|and|as|at|but|by|for|from|in|is|it|its|of|on|or|that|the|to|was|which|with))+$/, '')
		.slice(0, LONGEST);
}

/** A draft has no address yet, only something to tell it apart by. */
export const isAddress = (slug: string): boolean => slug !== '' && !/^draft-[a-z0-9]{8}$/.test(slug);

/** A web address as something to read: without what every one of them has, and without the middle of a long one. */
export function readable(url: string): string {
	const short = url.replace(/^(https?:\/\/)?(www\.)?/i, '').replace(/\/$/, '');
	return short.length > 38 ? `${short.slice(0, 27)}…${short.slice(-8)}` : short;
}
