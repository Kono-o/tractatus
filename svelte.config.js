import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { loadEnv } from 'vite';
import adapterVercel from '@sveltejs/adapter-vercel';
import adapterStatic from '@sveltejs/adapter-static';

const capacitor = process.env.CAPACITOR === '1';
const dev = process.argv.includes('dev');

/** The theme script in app.html is ours, so the policy names it by hash. */
const themeScript = /<script>([\s\S]*?)<\/script>/.exec(readFileSync(new URL('./src/app.html', import.meta.url), 'utf8'))?.[1] ?? '';
const hash = (/** @type {string} */ text) => /** @type {const} */ (`sha256-${createHash('sha256').update(text).digest('base64')}`);
/** What Svelte puts on server-rendered images, to replay a load or error that beat hydration. */
const REPLAY = 'this.__e=event';

/** Who may play something inside an essay. The same list as `FRAME_HOSTS` in src/lib/markdown/embeds.ts; a test compares them. */
const FRAMES = /** @type {any[]} */ ([
	'www.youtube-nocookie.com', 'player.vimeo.com', 'www.loom.com', 'www.tiktok.com', 'open.spotify.com', 'embed.music.apple.com', 'embed.podcasts.apple.com',
	'w.soundcloud.com', 'widget.deezer.com', 'embed.tidal.com', 'platform.twitter.com', 'www.instagram.com', 'archive.org', 'codepen.io', 'www.figma.com'
].map((host) => `https://${host}`));

const { PUBLIC_SUPABASE_URL = '' } = loadEnv('production', process.cwd(), 'PUBLIC_');
const supabase = /** @type {any} */ (URL.canParse(PUBLIC_SUPABASE_URL) ? [new URL(PUBLIC_SUPABASE_URL).origin] : []);

/** @type {import('@sveltejs/kit').Config} */
const config = {
	compilerOptions: {
		runes: ({ filename }) => (filename.split(/[/\\]/).includes('node_modules') ? undefined : true)
	},
	kit: {
		// The website notices a new release and loads it at the next page change. The app carries its own files.
		version: { pollInterval: capacitor ? 0 : 10 * 60_000 },
		serviceWorker: { register: !capacitor },
		adapter: capacitor ? adapterStatic({ fallback: 'index.html', strict: false }) : adapterVercel({ runtime: 'nodejs22.x' }),
		// The check is for sites that know their readers by a cookie. Ours has none, and it would turn away
		// anyone who calls the API with a plain `curl -d`.
		csrf: { trustedOrigins: ['*'] },
		// Hashes, not nonces: public pages are cached at the edge, where a nonce would be reused.
		// The Android shell injects its own bridge script, so it goes without.
		csp: capacitor
			? undefined
			: {
					mode: 'hash',
					directives: {
						'default-src': ['self'],
						'script-src': ['self', hash(themeScript)],
						'script-src-attr': ['unsafe-hashes', hash(REPLAY)],
						'style-src': ['self', 'unsafe-inline'],
						'img-src': ['self', 'https:', 'data:', 'blob:'],
						'media-src': ['self', 'https:', 'blob:'],
						'frame-src': FRAMES,
						'font-src': ['self', 'data:'],
						'connect-src': ['self', ...supabase, ...(dev ? ['ws:'] : [])],
						'object-src': ['none'],
						'base-uri': ['self'],
						'form-action': ['self'],
						'frame-ancestors': ['none']
					}
				}
	}
};

export default config;
