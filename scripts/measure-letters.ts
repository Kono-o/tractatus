/**
 * How wide every letter is in the faces on the backs of books, so that spine.ts can set a title without
 * a browser to ask. Writes src/lib/letters.json. Run it again when a face is changed.
 */
import { readFileSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';

const { parse } = createRequire(import.meta.url)('@shuding/opentype.js') as { parse(data: ArrayBuffer): any };
const FILES = {
	serif: 'src/lib/server/fonts/title-latin.woff',
	sans: 'src/lib/server/fonts/sans-latin.woff',
	narrow: 'src/lib/server/fonts/back-narrow.woff',
	didone: 'src/lib/server/fonts/back-didone.woff',
	round: 'src/lib/server/fonts/back-round.woff',
	slab: 'src/lib/server/fonts/back-slab.woff',
	old: 'src/lib/server/fonts/back-old.woff',
	fat: 'src/lib/server/fonts/back-fat.woff'
};
const out = Object.entries(FILES).map(([name, file]) => {
	const data = readFileSync(file);
	const font = parse(data.buffer.slice(data.byteOffset, data.byteOffset + data.byteLength));
	const em = font.unitsPerEm;
	const share = (n: number) => Math.round((n / em) * 1000);
	const widths = Array.from({ length: 95 }, (_, i) => share(font.charToGlyph(String.fromCharCode(32 + i)).advanceWidth));
	const top = (letter: string) => share(font.charToGlyph(letter).getMetrics().yMax);
	return `\t${JSON.stringify(name)}: ${JSON.stringify({ cap: top('H'), small: top('x'), up: share(font.ascender), down: share(-font.descender), widths })}`;
});
writeFileSync('src/lib/letters.json', `{\n${out.join(',\n')}\n}\n`);
