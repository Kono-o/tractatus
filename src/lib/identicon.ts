/** A radial printer's ornament. The same geometry is used on screen and in share cards. */
export function identicon(seed: string) {
	let hash = 2166136261;
	for (let i = 0; i < seed.length; i++) hash = Math.imul(hash ^ seed.charCodeAt(i), 16777619);
	hash = (hash ^ (hash >>> 16)) >>> 0;
	const count = 4 + hash % 6;
	const step = 360 / count;
	const offset = hash & 8 ? step / 2 : 0;
	const radius = 6 + ((hash >>> 4) % 5);
	const width = Math.round((hash & 128 ? 50 : 66) / count);
	const tip = 37 + ((hash >>> 8) % 5);
	// Petals start at the inner ring and point upwards from the origin.
	const petals = [
		`M0 -${radius}Q-${width * 2} -24 0 -${tip}Q${width * 2} -24 0 -${radius}Z`,
		`M0 -${radius}L-${width} -27 0 -${tip} ${width} -27Z`,
		`M0 -${radius}C-${width} -19 -${width * 2} -${tip} 0 -${tip}S${width} -19 0 -${radius}Z`,
		`M0 -${radius}Q0 -25 -${width} -${tip}Q0 -${tip - 7} ${width} -${tip}Q0 -25 0 -${radius}Z`
	];
	const path = petals[(hash >>> 11) % petals.length];
	const accent = ['', 'M0 -19L-3 -29L0 -36L3 -29Z', 'M0 -23a4 4 0 1 0 0 -8a4 4 0 1 0 0 8', 'M0 -15L-3 -24L0 -29L3 -24Z'][(hash >>> 13) % 4];
	const angles = Array.from({ length: count }, (_, i) => offset + i * step);
	return { angles, path, accent, halfStep: step / 2, center: radius - 3, inverse: Boolean(hash & 32768) };
}
