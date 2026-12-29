/** What things on the slides of a year are made of. Both are tiles drawn by scripts/textures.ts, as strong as they are to be seen. */
export type Material = 'paper' | 'cloth';
const SIZE = { paper: 384, cloth: 144 };
/** To fill a shape with in a drawing, over its colour, as `url(#id)`. Whoever sets the drawing says where the tile is, with `woven`. */
export function made(id: string, of: Material, x = 0, y = 0, times = 1): string {
	const size = `width="${SIZE[of] * times}" height="${SIZE[of] * times}"`;
	return `<pattern id="${id}" patternUnits="userSpaceOnUse" x="${x}" y="${y}" ${size}><image href="%${of}%" ${size}/></pattern>`;
}
export const woven = (drawing: string, tiles: Record<Material, string>) => drawing.replace(/%(paper|cloth)%/g, (_, of: Material) => tiles[of]);
