/// <reference types="@sveltejs/kit" />
/// <reference no-default-lib="true"/>
/// <reference lib="esnext" />
/// <reference lib="webworker" />
import { build, files, version } from '$service-worker';

/**
 * Lets the website open without a connection. Pages come from the network whenever it answers and
 * from the last visit when it does not. They are rendered without knowing who asked, so nothing
 * personal is ever stored here. API calls are left alone.
 */
const worker = self as unknown as ServiceWorkerGlobalScope;
const ASSETS = `assets-${version}`;
const PAGES = `pages-${version}`;
const MAX_PAGES = 60;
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
			.then((keys) => Promise.all(keys.filter((key) => key !== ASSETS && key !== PAGES).map((key) => caches.delete(key))))
			.then(() => worker.clients.claim())
	);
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
		return (await cache.match(request)) ?? (await caches.match('/offline')) ?? Response.error();
	}
}

worker.addEventListener('fetch', (event) => {
	const { request } = event;
	const url = new URL(request.url);
	if (request.method !== 'GET' || url.origin !== worker.location.origin) return;
	if (known.has(url.pathname)) event.respondWith(asset(request));
	else if (request.mode === 'navigate' && !url.pathname.startsWith('/api/') && !url.pathname.endsWith('.xml')) event.respondWith(document(request));
});
