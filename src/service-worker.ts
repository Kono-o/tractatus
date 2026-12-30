/// <reference types="@sveltejs/kit" />
/// <reference no-default-lib="true"/>
/// <reference lib="esnext" />
/// <reference lib="webworker" />
import { build, files, version } from '$service-worker';
import { ICON_CACHE, notificationIcon } from '$lib/notification-icon';
import type { News } from '$lib/push';

/**
 * Lets the website open without a connection. Pages come from the network whenever it answers and
 * from the last visit when it does not. They are rendered without knowing who asked, so nothing
 * personal is ever stored here. What is read from the database is kept in `$lib/offline`.
 */
const worker = self as unknown as ServiceWorkerGlobalScope;
const ASSETS = `assets-${version}`;
const PAGES = `pages-${version}`;
const MAX_PAGES = 60;
/** Where somebody may begin. From any of these the app finds its own way to the rest. */
const DOORS = ['/', '/books', '/diary', '/shelf', '/write', '/write/new', '/lists', '/stats', '/saved', '/messages', '/notifications', '/settings', '/search'];
const known = new Set([...build, ...files]);

worker.addEventListener('install', (event) => {
	event.waitUntil(
		caches
			.open(ASSETS)
			.then((cache) => cache.addAll(['/offline', ...build.filter((path) => path.endsWith('.css'))]))
			.then(() => worker.skipWaiting())
	);
});

worker.addEventListener('activate', (event) => {
	event.waitUntil(
		caches
			.keys()
			.then((keys) => Promise.all(keys.filter((key) => key !== ICON_CACHE && key !== ASSETS && key !== PAGES).map((key) => caches.delete(key))))
			.then(() => worker.clients.claim())
	);
});

/** Everything the app is made of, once the page that asked has nothing else to do. Two at a time. */
async function keep(): Promise<void> {
	const [assets, pages] = await Promise.all([caches.open(ASSETS), caches.open(PAGES)]);
	const [had, seen] = await Promise.all([assets.keys(), pages.keys()]);
	const paths = new Set([...had, ...seen].map(({ url }) => new URL(url).pathname));
	// Fonts of other alphabets are fetched by whoever needs them.
	const left = [...build.filter((path) => /\.(js|css)$/.test(path) || /latin-(?!ext)[^/]*\.woff2$|KaTeX_(Main|Math|Size)/.test(path)), ...DOORS].filter((path) => !paths.has(path));
	const fetchAll = async () => {
		for (let path = left.shift(); path; path = left.shift()) {
			try {
				const response = await fetch(path, { credentials: 'same-origin' });
				if (response.ok && !response.redirected) await (DOORS.includes(path) ? pages : assets).put(path, response);
			} catch {
				// The next visit tries again.
				return;
			}
		}
	};
	await Promise.all([fetchAll(), fetchAll()]);
}
worker.addEventListener('message', (event) => {
	if (event.data?.type === 'keep') event.waitUntil(keep());
});

async function asset(request: Request): Promise<Response> {
	const cache = await caches.open(ASSETS);
	const hit = await cache.match(request);
	if (hit) return hit;
	const response = await fetch(request);
	if (response.ok) void cache.put(request, response.clone());
	return response;
}

async function document(request: Request): Promise<Response> {
	const cache = await caches.open(PAGES);
	try {
		// Asked past the browser's own cache, which may answer with a page its author has just taken
		// down. A navigation cannot be copied with options, so it is rebuilt; redirects go back unread.
		const response = await fetch(request.url, { headers: request.headers, credentials: 'same-origin', cache: 'no-cache', redirect: 'manual' });
		if (response.status === 404) await cache.delete(request);
		if (response.ok) {
			await cache.put(request, response.clone());
			const keys = await cache.keys();
			await Promise.all(keys.slice(0, -MAX_PAGES).map((key) => cache.delete(key)));
		}
		return response;
	} catch {
		// An address may say more than which page it is: where in it, or what is chosen there.
		return (await cache.match(request)) ?? (await cache.match(request, { ignoreSearch: true })) ?? (await caches.match('/offline')) ?? Response.error();
	}
}

worker.addEventListener('fetch', (event) => {
	const { request } = event;
	const url = new URL(request.url);
	if (request.method !== 'GET' || url.origin !== worker.location.origin) return;
	if (known.has(url.pathname)) event.respondWith(asset(request));
	else if (request.mode === 'navigate' && !url.pathname.startsWith('/api/') && !url.pathname.endsWith('.xml')) event.respondWith(document(request));
});

type Kept = { path: string; lines?: string[] };

/** Whoever is looking at Tractatus sees it there. Everyone else is told by the system. */
async function tell(news: News): Promise<void> {
	const open = await worker.clients.matchAll({ type: 'window', includeUncontrolled: true });
	const looking = open.filter((client) => client.visibilityState === 'visible' && client.focused);
	if (looking.length) return looking.forEach((client) => client.postMessage({ type: 'news', news }));
	// A conversation is one notification, with the last few things that were said.
	const [before] = news.channel === 'messages' ? await worker.registration.getNotifications({ tag: news.tag }) : [];
	const lines = [...((before?.data as Kept | undefined)?.lines ?? []), news.body].slice(-4);
	await worker.registration.showNotification(news.title, {
		body: lines.join('\n'),
		tag: news.tag,
		renotify: news.channel === 'messages',
		...await notificationIcon().catch(() => ({ icon: '/icon-192.png', badge: '/badge_shut.png' })),
		data: { path: news.path, lines } satisfies Kept
	} as NotificationOptions);
}

// Two quick pushes must not both append to the same stale conversation.
let pending = Promise.resolve();
worker.addEventListener('push', (event) => {
	if (!event.data) return;
	const news = event.data.json() as News;
	pending = pending.catch(() => {}).then(() => tell(news));
	event.waitUntil(pending);
});

worker.addEventListener('notificationclick', (event) => {
	event.notification.close();
	const { path } = event.notification.data as Kept;
	event.waitUntil(
		worker.clients.matchAll({ type: 'window' }).then(async ([client]) => {
			// An open tab goes there by itself, without loading everything again.
			if (!client) return void (await worker.clients.openWindow(path));
			await client.focus();
			client.postMessage({ type: 'open', path });
		})
	);
});
