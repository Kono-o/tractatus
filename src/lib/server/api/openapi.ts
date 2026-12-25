import { ISSUES, MAKER } from '$lib/maker';
import { API_BASE, ENDPOINTS, GROUPS, type Field } from '$lib/api/v1';

const TYPES: Record<Field['type'], object> = {
	text: { type: 'string' },
	number: { type: 'number' },
	integer: { type: 'integer' },
	boolean: { type: 'boolean' },
	date: { type: 'string', format: 'date' },
	time: { type: 'string', format: 'date-time' },
	id: { type: 'string', format: 'uuid' },
	book: { type: 'string' },
	books: { type: 'array', items: { anyOf: [{ type: 'string' }, { type: 'object' }] } },
	tags: { type: 'array', items: { type: 'string' } },
	objects: { type: 'array', items: { type: 'object' } }
};
const schema = (f: Field) => ({ ...TYPES[f.type], ...(f.values ? { enum: f.values } : {}) });
const parameters = (where: 'path' | 'query', fields: Record<string, Field> = {}) =>
	Object.entries(fields).map(([name, f]) => ({
		name, in: where, required: where === 'path' || f.required === true, description: f.about, schema: schema(f), ...(f.example ? { example: f.example } : {})
	}));

/** For tools that read OpenAPI: client generators, Postman, custom GPTs. */
export function openapi(origin: string) {
	const paths: Record<string, Record<string, object>> = {};
	const failure = { description: 'It did not work. The message says why.', content: { 'application/json': { schema: { $ref: '#/components/schemas/Failure' } } } };
	for (const [id, e] of Object.entries(ENDPOINTS)) {
		const body = Object.entries(e.body ?? {});
		const required = body.filter(([, f]) => f.required).map(([name]) => name);
		(paths[e.path] ??= {})[e.method.toLowerCase()] = {
			operationId: id,
			tags: [e.group],
			summary: e.title,
			...(e.about ? { description: e.about } : {}),
			security: e.access === 'public' ? [{}, { key: [] }] : [{ key: [] }],
			parameters: [
				...parameters('path', e.params),
				...parameters('query', e.query),
				...(e.formats ? [{ name: 'format', in: 'query', required: false, description: 'Another shape to answer in.', schema: { type: 'string', enum: ['json', ...e.formats] } }] : [])
			],
			...(body.length
				? {
						requestBody: {
							required: required.length > 0,
							content: {
								'application/json': {
									schema: {
										type: 'object',
										properties: Object.fromEntries(body.map(([name, f]) => [name, { ...schema(f), description: f.about }])),
										...(required.length ? { required } : {})
									},
									...(e.example ? { example: e.example } : {})
								}
							}
						}
					}
				: {}),
			responses: {
				'200': { description: 'It worked.', content: { 'application/json': { schema: { type: 'object' } } } },
				...(e.method === 'POST' ? { '201': { description: 'It worked, and there is something new.', content: { 'application/json': { schema: { type: 'object' } } } } } : {}),
				default: failure
			}
		};
	}
	return {
		openapi: '3.1.0',
		info: { title: 'Tractatus', version: '1', description: `Your essays, your diary and your shelf, from anywhere. Keys are made in Settings. More at ${origin}/developers.`, contact: { name: MAKER.name, url: ISSUES } },
		servers: [{ url: `${origin}${API_BASE}` }],
		tags: Object.entries(GROUPS).map(([name, description]) => ({ name, description })),
		paths,
		components: {
			securitySchemes: { key: { type: 'http', scheme: 'bearer', description: 'A key from Settings, like trt_…' } },
			schemas: {
				Failure: {
					type: 'object',
					required: ['error'],
					properties: {
						error: {
							type: 'object',
							required: ['code', 'message'],
							properties: { code: { type: 'string' }, message: { type: 'string' }, field: { type: 'string', description: 'Which field it is about.' } }
						}
					}
				}
			}
		}
	};
}
