import { cachePublicly } from '$lib/load';
import type { PageLoad } from './$types';

export const load: PageLoad = (event) => cachePublicly(event, 3600);
