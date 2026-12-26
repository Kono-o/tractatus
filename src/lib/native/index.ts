/** Everything that differs inside the Android shell. On the website this module does almost nothing. */
import { goto } from '$app/navigation';
import type { IconId } from '$lib/icons';

export const APP_ID = 'com.tractatus.app';
export const APP_VERSION: string = __APP_VERSION__;

type CapacitorGlobal = { isNativePlatform?: () => boolean };

export function isNativeApp(): boolean {
	if (typeof window === 'undefined') return false;
	return (window as Window & { Capacitor?: CapacitorGlobal }).Capacitor?.isNativePlatform?.() === true;
}

/** `com.tractatus.app://@ada/on-silence` and https links both become an in-app path. */
export function pathFromDeepLink(raw: string): string | null {
	try {
		const url = new URL(raw);
		if (url.protocol === `${APP_ID}:`) {
			const path = raw.slice(raw.indexOf('://') + 3).replace(/^\/+/, '');
			return `/${path}`;
		}
		if (url.protocol === 'https:') return `${url.pathname}${url.search}${url.hash}`;
	} catch {
		/* not a link we understand */
	}
	return null;
}

let started = false;

/** `onBack` returns true when it closed something, so Back dismisses a sheet before it leaves a page. */
export async function startNativeShell(onBack: () => boolean): Promise<void> {
	if (!isNativeApp() || started) return;
	started = true;
	const [{ App }] = await Promise.all([import('@capacitor/app'), syncChrome()]);

	await App.addListener('appUrlOpen', ({ url }) => {
		const path = pathFromDeepLink(url);
		if (path) void goto(path);
	});
	await App.addListener('backButton', ({ canGoBack }) => {
		if (onBack()) return;
		if (canGoBack && location.pathname !== '/') history.back();
		else void App.minimizeApp();
	});
}

interface ChromePlugin {
	setIcon(options: { icon: string }): Promise<void>;
	awake(): Promise<void>;
	setBackground(options: { color: string }): Promise<void>;
}

const loaded: { plugin?: Promise<{ it: ChromePlugin }> } = {};
/** In an object, because a Capacitor plugin answers to `then` as well, and awaiting one never ends. */
const chrome = () => (loaded.plugin ??= import('@capacitor/core').then(({ registerPlugin }) => ({ it: registerPlugin<ChromePlugin>('IconSwitcher') })));

/** The phone's own bars follow the theme. */
export async function syncChrome(): Promise<void> {
	if (!isNativeApp()) return;
	const dark = document.documentElement.classList.contains('dark');
	const color = dark ? '#000000' : '#fbfaf7';
	const [{ SystemBars, SystemBarsStyle }, { StatusBar }, { it }] = await Promise.all([import('@capacitor/core'), import('@capacitor/status-bar'), chrome()]);
	// Each is cosmetic, and not every Android has all of them. The style names the background: Dark means light glyphs.
	await SystemBars.setStyle({ style: dark ? SystemBarsStyle.Dark : SystemBarsStyle.Light }).catch(() => {});
	await StatusBar.setBackgroundColor({ color }).catch(() => {});
	await it.setBackground({ color }).catch(() => {});
}

/** The page can be seen, and the picture the phone shows while an app starts may go. */
export async function wakeUp(): Promise<void> {
	if (isNativeApp()) await (await chrome()).it.awake().catch(() => {});
}

/** Takes hold once the app is left. */
export async function setLauncherIcon(icon: IconId): Promise<void> {
	if (!isNativeApp()) return;
	await (await chrome()).it.setIcon({ icon }).catch(() => {});
}
