import { fileURLToPath } from 'node:url';
import { svelte } from '@sveltejs/vite-plugin-svelte';
import { defineConfig } from 'vitest/config';

const local = (path: string) => fileURLToPath(new URL(path, import.meta.url));

export default defineConfig({
	plugins: [svelte()],
	define: { __APP_VERSION__: '"0.0.0"' },
	resolve: {
		conditions: ['browser'],
		alias: { $lib: local('./src/lib'), '$app/navigation': local('./tests/support/navigation.ts') }
	},
	test: { include: ['tests/**/*.test.ts'], testTimeout: 30_000, hookTimeout: 60_000 }
});
