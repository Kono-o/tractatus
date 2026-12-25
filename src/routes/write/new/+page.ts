import { redirect } from '@sveltejs/kit';
import { uuid } from '$lib/id';

export const ssr = false;

/** A new essay has its address from the first keystroke, so a reload finds the device copy. */
export const load = () => redirect(307, `/write/${uuid()}?new`);
