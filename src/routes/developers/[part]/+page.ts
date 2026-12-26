import { error } from '@sveltejs/kit';
import { PARTS } from '$lib/api/docs';
import type { EndpointId } from '$lib/api/v1';
import type { PageLoad } from './$types';

export const load: PageLoad = async ({ params }) => {
	const part = PARTS.findIndex((p) => p.slug === params.part);
	if (part < 0) error(404, 'The documentation has no such page.');
	const { default: all } = await import('$lib/api/answers.json');
	const answers = all as unknown as Record<EndpointId, { status: number; body: unknown }>;
	return { part, answers: Object.fromEntries(PARTS[part].calls.map(({ id }) => [id, answers[id]])) };
};
