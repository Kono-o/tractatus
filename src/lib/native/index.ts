/** Everything that differs inside the Android shell. On the website this module does almost nothing. */
import { goto } from '$app/navigation';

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
		else void App.exitApp();
	});
}

/** Status bar and launcher icon follow the theme. */
export async function syncChrome(): Promise<void> {
	if (!isNativeApp()) return;
	const dark = document.documentElement.classList.contains('dark');
	try {
		const { StatusBar, Style } = await import('@capacitor/status-bar');
		// Style names the background it sits on: Dark means light glyphs.
		await StatusBar.setStyle({ style: dark ? Style.Dark : Style.Light });
		await StatusBar.setBackgroundColor({ color: dark ? '#000000' : '#fbfaf7' });
	} catch {
		/* Android 15+ draws edge to edge and ignores the colour */
	}
}

export async function setLauncherIcon(icon: 'light' | 'dark'): Promise<void> {
	if (!isNativeApp()) return;
	try {
		const { registerPlugin } = await import('@capacitor/core');
		await registerPlugin<{ setIcon(o: { icon: string }): Promise<void> }>('IconSwitcher').setIcon({ icon });
	} catch {
		/* cosmetic */
	}
}
