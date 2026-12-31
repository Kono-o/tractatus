import { fileURLToPath } from 'node:url';
import { svelte } from '@sveltejs/vite-plugin-svelte';
import { defineConfig } from 'vitest/config';

const local = (path: string) => fileURLToPath(new URL(path, import.meta.url));

export default defineConfig({
	plugins: [svelte()],
	define: { __APP_VERSION__: '"0.0.0"' },
	resolve: {
		conditions: ['browser'],
		alias: { $lib: local('./src/lib'), '$app/environment': local('./tests/support/environment.ts'), '$app/navigation': local('./tests/support/navigation.ts') }
	},
	// Styles are left out of tests, except where one is read as text.
	test: { include: ['tests/**/*.test.ts'], css: { include: /\.css\?raw$/ }, testTimeout: 30_000, hookTimeout: 60_000 }
});
