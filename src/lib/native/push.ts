import type { Address, Leave, News, Way } from '$lib/push';

interface PushPlugin {
	allowed(): Promise<{ leave: Leave }>;
	ask(): Promise<{ leave: Leave }>;
	address(options: { key: string }): Promise<Address>;
	leave(): Promise<{ endpoint?: string }>;
	clear(options: { tag?: string }): Promise<void>;
	settings(): Promise<void>;
	addListener(event: 'news', run: (news: News) => void): Promise<unknown>;
}

/** In an object for the reason `chrome` in index.ts gives. */
const plugin = () => import('@capacitor/core').then(({ registerPlugin }) => (loaded ??= { it: registerPlugin<PushPlugin>('Push') }));
let loaded: { it: PushPlugin } | undefined;

/** The phone's own notifications, which come through Google Play services. See PushPlugin.java. */
export const onAndroid: Way = {
	allowed: async () => (await (await plugin()).it.allowed()).leave,
	ask: async () => (await (await plugin()).it.ask()).leave,
	address: async (key) => (await plugin()).it.address({ key }),
	leave: async () => (await (await plugin()).it.leave()).endpoint ?? null,
	clear: async (tag) => (await plugin()).it.clear({ tag }),
	settings: async () => (await plugin()).it.settings(),
	heard: (run) => void plugin().then(({ it }) => it.addListener('news', run))
};
