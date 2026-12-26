import { redirect } from '@sveltejs/kit';
import { cachePublicly } from '$lib/load';
import { isNativeApp } from '$lib/native';
import type { LayoutLoad } from './$types';

export const load: LayoutLoad = (event) => {
	// The app has no documentation of its own. What there is to do about the API in it is in Settings.
	if (isNativeApp()) redirect(307, '/settings#keys');
	cachePublicly(event, 600);
};
