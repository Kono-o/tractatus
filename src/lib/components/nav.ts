import BookOpen from '@lucide/svelte/icons/book-open';
import LibraryBig from '@lucide/svelte/icons/library-big';
import Newspaper from '@lucide/svelte/icons/newspaper';
import { auth } from '$lib/api/auth.svelte';
import { profileHref } from '$lib/links';

/** The same three places on every screen. LibraryNav leads to the rooms inside the library. */
export const NAV = [
	{ href: '/', label: 'Feed', icon: Newspaper },
	{ href: '/books', label: 'Books', icon: BookOpen },
	{ href: '/diary', label: 'Library', icon: LibraryBig }
];

const mine = (path: string) =>
	/^\/(diary|shelf|lists|write)(\/|$)/.test(path) || (auth.username !== null && path === profileHref(auth.username));

export const isCurrent = (href: string, path: string) =>
	href === '/'
		? path === '/' || path === '/saved' || path.startsWith('/tag/') || /^\/@[^/]+\/[^/]+$/.test(path)
		: href === '/diary'
			? mine(path)
			: path === href || /^\/(book|author|@[^/]+\/(book|list))\//.test(path);
