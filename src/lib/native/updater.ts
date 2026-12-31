/** Where the Android build finds newer versions of itself: this project's releases on GitHub. */
import { APP_VERSION } from '$lib/native';

const RELEASES = 'https://api.github.com/repos/Kono-o/tractatus/releases';
const FOLDER = 'updates';

export interface Update {
	version: string;
	notes: string;
	url: string;
	size: number;
	/** What the file must add up to, as GitHub worked it out. Older releases have none. */
	sha256: string | null;
}

interface UpdaterPlugin {
	state(): Promise<{ canInstall: boolean; silent: boolean; metered: boolean }>;
	openSettings(): Promise<void>;
	install(options: { path: string; sha256: string | null }): Promise<void>;
	installWhenAway(options: { path?: string; sha256?: string | null }): Promise<void>;
}

const loaded: { plugin?: Promise<{ it: UpdaterPlugin }> } = {};
/** Kept in an object: a Capacitor plugin answers to any name, `then` too, so a promise of one never settles. */
export const updater = () => (loaded.plugin ??= import('@capacitor/core').then(({ registerPlugin }) => ({ it: registerPlugin<UpdaterPlugin>('Updater') })));

export function isNewer(a: string, b: string): boolean {
	const parts = (v: string) => v.replace(/^v/i, '').split('.').map((n) => Number.parseInt(n, 10) || 0);
	const [x, y] = [parts(a), parts(b)];
	for (let i = 0; i < Math.max(x.length, y.length); i++) {
		if ((x[i] ?? 0) !== (y[i] ?? 0)) return (x[i] ?? 0) > (y[i] ?? 0);
	}
	return false;
}

/** A release as GitHub describes it, if there is an app in it that is newer than `than`. */
export function readRelease(release: any, than: string): Update | null {
	const version = String(release?.tag_name ?? '').replace(/^v/i, '');
	if (!/^\d+(?:\.\d+){1,2}$/.test(version) || !Array.isArray(release?.assets)) return null;
	const asset = release.assets.find((a: any) => typeof a?.name === 'string' && a.name.toLowerCase().endsWith('.apk') &&
		typeof a.browser_download_url === 'string' && a.browser_download_url.trim() && Number.isSafeInteger(a.size) && a.size > 0);
	if (!asset || release.draft || release.prerelease || !isNewer(version, than)) return null;
	return { version, notes: typeof release.body === 'string' ? release.body : '', url: asset.browser_download_url, size: asset.size, sha256: /^sha256:([0-9a-f]{64})$/i.exec(asset.digest ?? '')?.[1] ?? null };
}

async function ask(path: string, get = fetch): Promise<any> {
	const response = await get(`${RELEASES}/${path}`, { headers: { Accept: 'application/vnd.github+json' }, signal: AbortSignal.timeout(8000) });
	if (!response.ok) throw new Error('GitHub is not answering. Try again in a while.');
	return response.json();
}

/** Whatever is newest, for someone who has none yet. */
export const findRelease = async (get: typeof fetch): Promise<Update | null> => readRelease(await ask('latest', get), '0');
export async function findUpdate(): Promise<Update | null> {
	const release = readRelease(await ask('latest'), '0');
	if (!release) throw new Error('The release is not ready yet. Try again in a while.');
	return isNewer(release.version, APP_VERSION) ? release : null;
}
export async function notesFor(version: string): Promise<string> {
	const release = await ask(`tags/v${version}`);
	if (!release || (release.body !== null && typeof release.body !== 'string')) throw new Error('Release notes are unavailable. Try again later.');
	return release.body ?? '';
}

export const pathOf = (update: Update) => `${FOLDER}/tractatus-${update.version.replace(/[^\w.-]/g, '')}.apk`;

/** Whether all of it is here already, from an earlier start. */
export async function isHere(update: Update): Promise<boolean> {
	const { Filesystem, Directory } = await import('@capacitor/filesystem');
	return Filesystem.stat({ path: pathOf(update), directory: Directory.Cache }).then(({ size }) => size === update.size, () => false);
}

/**
 * Downloads natively: release files are served without CORS headers, so the WebView's own fetch can
 * never read them, and it would have to hold the whole APK in memory as base64.
 */
export async function download(update: Update, onProgress: (fraction: number) => void): Promise<void> {
	const { Filesystem, Directory } = await import('@capacitor/filesystem');
	// `recursive` is ignored on Android, and without its folder the download fails. It may exist already.
	await Filesystem.mkdir({ path: FOLDER, directory: Directory.Cache, recursive: true }).catch(() => {});
	const listener = await Filesystem.addListener('progress', ({ url, bytes }) => url === update.url && onProgress(Math.min(1, bytes / update.size)));
	try {
		await Filesystem.downloadFile({ url: update.url, path: pathOf(update), directory: Directory.Cache, progress: true });
	} finally {
		await listener.remove();
	}
	if (!(await isHere(update))) throw new Error('The download was incomplete. Try again.');
}

/** What was downloaded for versions before this one. */
export async function tidy(): Promise<void> {
	const { Filesystem, Directory } = await import('@capacitor/filesystem');
	await Filesystem.rmdir({ path: FOLDER, directory: Directory.Cache, recursive: true }).catch(() => {});
}
