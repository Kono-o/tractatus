import { readFileSync } from 'node:fs';
import { expect, it, vi } from 'vitest';

vi.mock('$app/navigation', () => ({ goto: vi.fn() }));
const { pathFromDeepLink } = await import('../src/lib/native');

const SITE = 'https://tractatus-opal.vercel.app';

it.each([
	[`${SITE}/`, '/'],
	[SITE, '/'],
	[`${SITE}/@ada/on-silence?from=x#p3`, '/@ada/on-silence?from=x#p3'],
	[`${SITE}/%40ada/list/six`, '/%40ada/list/six'],
	['http://tractatus-opal.vercel.app/book/OL1W', '/book/OL1W'],
	['com.tractatus.app://@ada/on-silence', '/@ada/on-silence'],
	['com.tractatus.app://', '/'],
	// What only feed readers read opens the page it is of.
	[`${SITE}/@ada/feed.xml`, '/@ada'],
	[`${SITE}/@ada/feed.xml?x=1`, '/@ada?x=1'],
	// Another site must not come in through ours.
	[`${SITE}//evil.example/x`, '/evil.example/x'],
	['com.tractatus.app:////evil.example', '/evil.example'],
	['javascript:alert(1)', null],
	['not a link', null]
])('%s', (link, path) => expect(pathFromDeepLink(link)).toBe(path));

/** What the phone gives to the app and what it leaves to the browser. */
const manifest = readFileSync(new URL('../android/app/src/main/AndroidManifest.xml', import.meta.url), 'utf8');
const filter = /<intent-filter android:autoVerify="true">[\s\S]*?<\/intent-filter>/.exec(manifest)![0];
const taken = [...filter.matchAll(/android:(path|pathPrefix)="([^"]+)"/g)].map(([, kind, path]) => (kind === 'path' ? (at: string) => at === path : (at: string) => at.startsWith(path)));
const opensHere = (path: string) => taken.some((takes) => takes(path));

it('every page of the app opens in the app', () => {
	for (const path of ['/', '/@ada', '/@ada/on-silence', '/@ada/book/OL1W', '/@ada/list/six', '/book/OL1W', '/books', '/author/OL1A', '/tag/logic', '/search', '/diary', '/shelf', '/lists', '/lists/new', '/saved', '/messages', '/messages/0b9f', '/notifications', '/settings', '/write', '/keys', '/about', '/privacy', '/terms']) expect(opensHere(path), path).toBe(true);
});

it('what only the website has stays in the browser', () => {
	for (const path of ['/developers', '/developers/books', '/developers.md', '/api/v1/books', '/app', '/feed.xml', '/sitemap.xml', '/.well-known/assetlinks.json']) expect(opensHere(path), path).toBe(false);
});

it('the website names the app that may have its links', () => {
	const [{ target }] = JSON.parse(readFileSync(new URL('../static/.well-known/assetlinks.json', import.meta.url), 'utf8'));
	expect(target.package_name).toBe('com.tractatus.app');
	expect(target.sha256_cert_fingerprints[0]).toMatch(/^([0-9A-F]{2}:){31}[0-9A-F]{2}$/);
	expect(filter).toContain(`android:host="${new URL(SITE).host}"`);
});
