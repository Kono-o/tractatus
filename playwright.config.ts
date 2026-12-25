import { defineConfig } from '@playwright/test';

const env = { PUBLIC_SUPABASE_URL: 'http://127.0.0.1:54321', PUBLIC_SUPABASE_ANON_KEY: 'mock' };

/** The production build against the throwaway backend in scripts/mock-supabase.ts. */
export default defineConfig({
	testDir: 'tests/e2e',
	globalSetup: './tests/e2e/only-mock.ts',
	timeout: 45_000,
	expect: { timeout: 10_000 },
	forbidOnly: Boolean(process.env.CI),
	retries: process.env.CI ? 1 : 0,
	// One in-memory database serves every test.
	workers: 1,
	reporter: process.env.CI ? [['github'], ['html', { open: 'never' }]] : 'list',
	use: {
		baseURL: 'http://localhost:4173',
		channel: process.env.CI ? undefined : 'chrome',
		serviceWorkers: 'block',
		trace: 'retain-on-failure'
	},
	projects: [
		{ name: 'desktop', use: { viewport: { width: 1280, height: 800 } } },
		{ name: 'phone', use: { viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true } }
	],
	webServer: [
		{ command: 'node scripts/mock-supabase.ts', port: 54321, reuseExistingServer: !process.env.CI },
		{ command: 'npx vite build && npx vite preview --port 4173', port: 4173, env, timeout: 180_000, reuseExistingServer: !process.env.CI }
	]
});
