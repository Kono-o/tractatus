import { APPS } from '$lib/apps';

/** Handing things to other apps from the Android build, whose web view cannot do it by itself. */
interface SharingPlugin {
	/** Which of these can take words, and which a picture. */
	apps(options: { among: string[] }): Promise<{ words: string[]; pictures: string[] }>;
	/** Without an app, the phone asks which one. */
	send(options: { app?: string; title?: string; text?: string; picture?: string }): Promise<void>;
	copy(options: { picture: string }): Promise<void>;
}

const loaded: { plugin?: Promise<{ it: SharingPlugin }> } = {};
/** In an object, because a Capacitor plugin answers to `then` as well, and awaiting one never ends. */
export const sharing = () => (loaded.plugin ??= import('@capacitor/core').then(({ registerPlugin }) => ({ it: registerPlugin<SharingPlugin>('Sharing') })));

interface Able {
	words: string[];
	pictures: string[];
}
/** Which apps there are to send things with. Asked before it matters, and each time again, since apps come and go. */
export const onPhone = {
	last: null as Able | null,
	ask: async (): Promise<Able> => (onPhone.last = await sharing().then(({ it }) => it.apps({ among: APPS.map((app) => app.id) })).catch(() => ({ words: [], pictures: [] })))
};
