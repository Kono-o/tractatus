/** Everything that differs inside the Android shell. On the website this module does almost nothing. */
import { goto } from '$app/navigation';

export const APP_ID = 'com.tractatus.app';
export const APP_VERSION: string = __APP_VERSION__;

type CapacitorGlobal = { isNativePlatform?: () => boolean };

export function isNativeApp(): boolean {
	if (typeof window === 'undefined') return false;
	return (window as Window & { Capacitor?: CapacitorGlobal }).Capacitor?.isNativePlatform?.() === true;
}

/** `com.tractatus.app://@ada/on-silence` and links to the website both become an in-app path. */
export function pathFromDeepLink(raw: string): string | null {
	if (!URL.canParse(raw)) return null;
	const url = new URL(raw);
	const own = url.protocol === `${APP_ID}:`;
	if (!own && !/^https?:$/.test(url.protocol)) return null;
	const path = own ? raw.slice(raw.indexOf('://') + 3) : `${url.pathname}${url.search}${url.hash}`;
	// Two slashes in front would name another site. And a feed is for feed readers: here it is the page it is of.
	return `/${path.replace(/^\/+/, '')}`.replace(/^(\/(?:@|%40)[^/?#]+)\/feed\.xml(?=$|[?#])/i, '$1');
}

let started = false;
let settle = () => {};
/** Done once the link that opened the app has been followed, or it turns out that there was none. */
export const opening = new Promise<void>((done) => (settle = done));

/** `onBack` returns true when it closed something, so Back dismisses a sheet before it leaves a page. `onLink` clears the way for the page of a link. */
export async function startNativeShell(onBack: () => boolean, onLink: () => void): Promise<void> {
	if (!isNativeApp() || started) return;
	started = true;
	void syncChrome();
	const { App } = await import('@capacitor/app');

	let cold = true;
	let going: Promise<void> | undefined;
	await App.addListener('appUrlOpen', ({ url }) => {
		const path = pathFromDeepLink(url);
		if (!path) return;
		onLink();
		// Nothing was open before the link that opened the app, so Back leads out again, to where it was pressed.
		going = goto(path, { replaceState: cold }).catch(() => {});
	});
	await App.addListener('backButton', ({ canGoBack }) => {
		if (onBack()) return;
		// The phone does not count a page that nobody has touched. The page itself does.
		const more = (window as Window & { navigation?: { canGoBack: boolean } }).navigation?.canGoBack ?? canGoBack;
		if (more && location.pathname !== '/') history.back();
		else void App.minimizeApp();
	});
	// The phone answers in order: by the time it says this, it has handed the link over.
	await App.getLaunchUrl().catch(() => {});
	await going;
	cold = false;
	settle();
	// From here on, when Android starts the window over, it comes back to this page and not to the link.
	void links().then(({ it }) => it.followed()).catch(() => {});
}

interface LinksPlugin {
	state(): Promise<{ here: boolean }>;
	followed(): Promise<void>;
	openSettings(): Promise<void>;
}

/** In an object for the reason `chrome` gives below. */
const links = () => import('@capacitor/core').then(({ registerPlugin }) => ({ it: registerPlugin<LinksPlugin>('Links') }));

/** Whether this phone opens links to the website in the app. It does by itself, unless somebody turned it off. */
export const linksHere = async (): Promise<boolean> => !isNativeApp() || links().then(({ it }) => it.state()).then(({ here }) => here, () => true);
export const linkSettings = (): Promise<void> => links().then(({ it }) => it.openSettings()).catch(() => {});

interface ChromePlugin {
	pinIcon(options: { image: string }): Promise<void>;
	setIcon(options: { image?: string; plan: { at: number; icon: string }[] }): Promise<void>;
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

/** Which icon is worn from when on. Takes hold once the app is left. */
export async function setLauncherIcon(plan: { at: number; icon: string }[], image?: string): Promise<void> {
	if (!isNativeApp()) return;
	await (await chrome()).it.setIcon({ plan, image }).catch(() => {});
}

export async function pinIcon(image: string): Promise<void> {
	await (await chrome()).it.pinIcon({ image });
}
