/**
 * Just enough colour for the short examples at /developers, on the server as well. Code in essays gets
 * highlight.js, which knows two hundred languages and weighs accordingly.
 */
export type Ink = 'word' | 'text' | 'number' | 'name' | 'note' | '';
export type Tongue = 'json' | 'curl' | 'JavaScript' | 'Python' | 'yaml' | 'http';

const DOUBLE = String.raw`"(?:\\.|[^"\\])*"`;
const SINGLE = String.raw`'(?:\\.|[^'\\])*'`;
const NUMBER = String.raw`(?<number>(?<![\w.])-?\d+(?:\.\d+)?\b)`;
const RULES: Record<Tongue, string> = {
	json: `(?<name>${DOUBLE}(?=\\s*:))|(?<text>${DOUBLE})|${NUMBER}|(?<word>\\b(?:true|false|null)\\b)`,
	curl: `(?<note>^\\s*#.*)|(?<text>${DOUBLE}|'[^']*')|(?<word>\\b(?:curl|unzip|crontab)\\b)|(?<name>(?<=\\s)--?[a-zA-Z][\\w-]*)`,
	JavaScript: `(?<note>//.*)|(?<text>${DOUBLE}|${SINGLE}|\`(?:\\\\.|[^\`\\\\])*\`)|(?<word>\\b(?:const|let|await|async|for|of|if|else|return|import|from|export|new|while|do|function|throw|true|false|null)\\b)|${NUMBER}|(?<name>\\b\\w+(?=\\())`,
	Python: `(?<note>#.*)|(?<text>f?${DOUBLE}|${SINGLE})|(?<word>\\b(?:import|from|for|in|if|else|not|and|or|while|def|return|with|as|open|print|True|False|None)\\b)|${NUMBER}|(?<name>\\b\\w+(?=\\())`,
	yaml: `(?<note>#.*)|(?<name>^\\s*(?:- )?[\\w-]+(?=:))|(?<text>${DOUBLE}|${SINGLE})|(?<word>\\$\\{\\{[^}]*\\}\\})|${NUMBER}`,
	http: `(?<name>^[\\w-]+(?=:))|(?<word>^HTTP\\S*)|${NUMBER}`
};

/** The text in pieces, each with what it is. Put together again they are the text. */
export function inked(text: string, tongue?: Tongue): [string, Ink][] {
	if (!tongue) return [[text, '']];
	const pieces: [string, Ink][] = [];
	let at = 0;
	for (const match of text.matchAll(new RegExp(RULES[tongue], 'gm'))) {
		if (match.index > at) pieces.push([text.slice(at, match.index), '']);
		const kind = Object.entries(match.groups!).find(([, found]) => found !== undefined)![0] as Ink;
		pieces.push([match[0], kind]);
		at = match.index + match[0].length;
	}
	if (at < text.length) pieces.push([text.slice(at), '']);
	return pieces;
}
