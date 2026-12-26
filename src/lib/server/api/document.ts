import answers from '$lib/api/answers.json';
import { PARTS } from '$lib/api/docs';
import { BASICS, EXAMPLES, KEYS, type Topic } from '$lib/api/guides';
import { THINGS, one, type Property } from '$lib/api/things';
import { API_BASE, exampleUrl, type EndpointId, type Field } from '$lib/api/v1';

const fence = (text: string, tongue: string) => `\`\`\`${tongue === 'curl' ? 'sh' : tongue === 'http' ? '' : tongue.toLowerCase()}\n${text}\n\`\`\``;

const sent = (fields: Record<string, Field>) =>
	Object.entries(fields).map(([name, f]) => `- \`${name}\` (${f.type}${f.required ? ', required' : ''}): ${f.about}${f.values ? ` One of ${f.values.map((v) => `\`${v}\``).join(', ')}.` : ''}`);
const received = (fields: Record<string, Property>) =>
	Object.entries(fields).map(([name, [kind, about, of]]) => `- \`${name}\` (${kind.replace('?', '')}${of ? `, ${THINGS[of].name}` : ''}${kind.endsWith('?') ? ', or null' : ''}): ${about}`);
const topic = ({ title, text, code = [], rows }: Topic) =>
	[`### ${title}`, ...text, ...code.map((c) => `${c.name ? `${c.name}:\n\n` : ''}${fence(c.text, c.tongue)}`), ...(rows ? [rows.of.map(([name, about]) => `- ${name}: ${about}`).join('\n')] : [])].join('\n\n');

export function asMarkdown(origin: string): string {
	const base = origin + API_BASE;
	const place = { base, key: 'trt_your_key', user: 'ada' };
	const calls = PARTS.flatMap((part) => [
		`## ${part.name}`,
		part.about,
		...part.calls.map(({ id, endpoint: e }) => {
			const given = Object.entries({ 'In the path': e.params, 'In the address': e.query, 'In the body': e.body }).filter(([, fields]) => fields && Object.keys(fields).length) as [string, Record<string, Field>][];
			const thing = e.gives && THINGS[e.gives];
			return [
				`### ${e.title}`,
				`\`${e.method} ${e.path}\`, ${e.access === 'public' ? 'needs no key' : e.access === 'read' ? 'any key' : 'a key that can change things'}`,
				...(e.about ? [e.about] : []),
				...given.map(([where, fields]) => `${where}:\n\n${sent(fields).join('\n')}`),
				`Example: \`${e.method} ${exampleUrl('', e)}\`${e.example ? ` with \`${JSON.stringify(e.example)}\`` : ''}`,
				`Comes back: ${[thing && (e.many ? `a page of ${thing.many}.` : `${one(thing)}.`), e.says, e.formats && `Also as ${e.formats.map((f) => `\`.${f}\``).join(' or ')}.`].filter(Boolean).join(' ')}`,
				fence(JSON.stringify(answers[id as EndpointId].body), 'json')
			].join('\n\n');
		}),
		...Object.values(THINGS).filter((t) => t.part === part.name).map((t) => `### What is in ${one(t)}\n\n${t.about}\n\n${received(t.fields).join('\n')}`)
	]);
	return `${[
		'# The Tractatus API',
		`Tractatus is a place to publish essays and keep a diary of books. This API reads and changes everything in an account. All calls start with ${base}. The same as pages: ${origin}/developers. For generators: ${base}/openapi.json`,
		'## Keys',
		...KEYS(place).map(topic),
		'## How it behaves',
		...BASICS(place).map(topic),
		...calls,
		'## Things to make',
		...EXAMPLES(place).map(topic)
	].join('\n\n').replaceAll('](/', `](${origin}/`)}\n`;
}
