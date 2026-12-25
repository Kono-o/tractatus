import { networkInterfaces } from 'node:os';
import { sveltekit } from '@sveltejs/kit/vite';
import { defineConfig } from 'vite';
import pkg from './package.json' with { type: 'json' };

/** First private IPv4, so hot reload reaches a phone that opened the dev server over Wi-Fi. */
const lanHost = Object.values(networkInterfaces())
	.flatMap((nets) => nets ?? [])
	.find((net) => net.family === 'IPv4' && !net.internal && /^(192\.168|10|172\.(1[6-9]|2\d|3[01]))\./.test(net.address))?.address;

export default defineConfig({
	plugins: [sveltekit()],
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
