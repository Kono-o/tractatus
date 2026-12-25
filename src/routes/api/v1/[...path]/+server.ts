import { handle } from '$lib/server/api';
import type { RequestHandler } from './$types';

/** Every call goes through one table, in src/lib/api/v1.ts. */
const run: RequestHandler = ({ request, url, fetch }) => handle(request, url, fetch);

export const GET = run;
export const fallback = run;
