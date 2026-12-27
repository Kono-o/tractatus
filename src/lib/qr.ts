import { encode } from 'uqr';

/** Drawn as dots, with the three corners whole, since those are what a camera looks for. One path, in a box of `size`. */
export function qr(text: string): { size: number; path: string } {
	const { data, size } = encode(text, { ecc: 'M', border: 0 });
	const corner = (x: number, y: number) => (x < 7 || x >= size - 7) && y < 7 || (x < 7 && y >= size - 7);
	let path = '';
	for (let y = 0; y < size; y++)
		for (let x = 0; x < size; x++) if (data[y][x] && !corner(x, y)) path += `M${x + 0.05} ${y + 0.5}a.45 .45 0 1 0 .9 0a.45 .45 0 1 0 -.9 0`;
	const box = (x: number, y: number, side: number, r: number) =>
		`M${x + r} ${y}h${side - 2 * r}a${r} ${r} 0 0 1 ${r} ${r}v${side - 2 * r}a${r} ${r} 0 0 1 ${-r} ${r}h${2 * r - side}a${r} ${r} 0 0 1 ${-r} ${-r}v${2 * r - side}a${r} ${r} 0 0 1 ${r} ${-r}z`;
	for (const [x, y] of [[0, 0], [size - 7, 0], [0, size - 7]]) path += box(x, y, 7, 1.8) + box(x + 1, y + 1, 5, 1.1) + box(x + 2, y + 2, 3, 0.8);
	return { size, path };
}

/** What authenticator apps read. The name in it is the one people know, not the address Supabase has for them. */
export const otpauth = (username: string, secret: string) => `otpauth://totp/Tractatus:${encodeURIComponent(`@${username}`)}?secret=${secret}&issuer=Tractatus`;
