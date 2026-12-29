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
	const answer = fetch(`${siteOrigin()}/api/portraits?${query}`, { signal: AbortSignal.timeout(12_000) })
		.then((response): Promise<Portrait[]> => (response.ok ? response.json() : Promise.reject(new Error(`${response.status}`))))
		.catch(() => (asked.delete(query), []));
	asked.set(query, answer);
	return answer;
}
