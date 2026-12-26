import { redirect } from '@sveltejs/kit';
import { browser } from '$app/environment';
import { cachePublicly } from '$lib/load';
import { isNativeApp } from '$lib/native';
import type { Update } from '$lib/native/updater';
import type { PageLoad } from './$types';

export type Release = Omit<Update, 'notes'>;

export const load: PageLoad = async (event) => {
	// Whoever reads this in the app has it.
	if (isNativeApp()) redirect(307, '/settings#about');
	cachePublicly(event, 600);
	const release = event.fetch('/api/release').then((r): Promise<Release> | null => (r.ok ? r.json() : null), () => null);
	// The page can do without: the button then leads to GitHub's own page.
	return { release: browser ? release : await release };
};
