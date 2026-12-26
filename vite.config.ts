import { networkInterfaces } from 'node:os';
import { sveltekit } from '@sveltejs/kit/vite';
import { defineConfig, type Plugin } from 'vite';
import pkg from './package.json' with { type: 'json' };

/** First private IPv4, so hot reload reaches a phone that opened the dev server over Wi-Fi. */
const lanHost = Object.values(networkInterfaces())
	.flatMap((nets) => nets ?? [])
	.find((net) => net.family === 'IPv4' && !net.internal && /^(192\.168|10|172\.(1[6-9]|2\d|3[01]))\./.test(net.address))?.address;

/** The API is explained on the website. The app only leads there, so it does not carry the pages. */
const withoutDocs: Plugin = {
	name: 'without-docs',
	enforce: 'pre',
	load: (id) => (/\/src\/routes\/developers\/.+\.svelte$/.test(id) ? '<!-- on the website -->' : /\/src\/routes\/developers\/\[part\]\/\+page\.ts$/.test(id) ? 'export {};' : null)
};

export default defineConfig({
	plugins: [...(process.env.CAPACITOR === '1' ? [withoutDocs] : []), sveltekit()],
	define: { __APP_VERSION__: JSON.stringify(pkg.version) },
	server: {
		host: '0.0.0.0',
		port: 5173,
		strictPort: true,
		allowedHosts: true,
		...(lanHost ? { hmr: { host: lanHost, port: 5173, clientPort: 5173 } } : {})
	},
	preview: { host: '0.0.0.0', port: 5173, strictPort: true, allowedHosts: true }
});
