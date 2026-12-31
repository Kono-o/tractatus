import { siteOrigin } from '$lib/site';

/** A writer's face, and whom to thank for the picture where that has to be said. */
export interface Portrait {
	name: string;
	src: string;
	credit: string | null;
}
const asked = new Map<string, Promise<Portrait[]>>();

/** Those there are of these. Nobody has to know when there are none, or no connection. */
export function portraitsOf(names: string[]): Promise<Portrait[]> {
	if (!names.length) return Promise.resolve([]);
	const query = String(new URLSearchParams(names.map((name) => ['name', name])));
	const before = asked.get(query);
	if (before) return before;
	// Share only pending requests. The endpoint already caches complete results for a week
	// and gives partial results a short lifetime so the next visit can recover.
	const answer = fetch(`${siteOrigin()}/api/portraits?${query}`, { signal: AbortSignal.timeout(12_000) })
		.then(async (response): Promise<Portrait[]> => {
			if (!response.ok) return [];
			const rows: unknown = await response.json();
			if (!Array.isArray(rows)) return [];
			return rows.filter((row): row is Portrait =>
				typeof row?.name === 'string' && typeof row.src === 'string' && !!row.src &&
				(row.credit === null || typeof row.credit === 'string')
			);
		})
		.catch(() => [])
		.finally(() => asked.delete(query));
	asked.set(query, answer);
	return answer;
}
