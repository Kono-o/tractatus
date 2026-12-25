/** Self-update for the sideloaded Android build, from this project's GitHub releases. */
import { APP_VERSION, isNativeApp } from '$lib/native';

const RELEASES = 'https://api.github.com/repos/Kono-o/tractatus/releases/latest';
const APK_PATH = 'updates/tractatus-update.apk';
const DISMISSED_KEY = 'tractatus:update-dismissed';

export interface Update {
	version: string;
	notes: string;
	url: string;
	size: number;
}

interface UpdaterPlugin {
	installApk(options: { path: string }): Promise<void>;
}

export function isNewer(a: string, b: string): boolean {
	const parts = (v: string) => v.replace(/^v/i, '').split('.').map((n) => Number.parseInt(n, 10) || 0);
	const [x, y] = [parts(a), parts(b)];
	for (let i = 0; i < Math.max(x.length, y.length); i++) {
		if ((x[i] ?? 0) !== (y[i] ?? 0)) return (x[i] ?? 0) > (y[i] ?? 0);
	}
	return false;
}

/** A newer release the reader has not already waved away, or null. */
export async function findUpdate(): Promise<Update | null> {
	if (!isNativeApp()) return null;
	try {
		const response = await fetch(RELEASES, { headers: { Accept: 'application/vnd.github+json' } });
		if (!response.ok) return null;
		const release = await response.json();
		const asset = release.assets?.find((a: { name: string }) => a.name.toLowerCase().endsWith('.apk'));
		const version = String(release.tag_name ?? '').replace(/^v/i, '');
		if (!asset || release.draft || release.prerelease || !isNewer(version, APP_VERSION)) return null;
		if (localStorage.getItem(DISMISSED_KEY) === version) return null;
		return { version, notes: release.body ?? '', url: asset.browser_download_url, size: asset.size };
	} catch {
		return null;
	}
}

export const dismissUpdate = (version: string) => localStorage.setItem(DISMISSED_KEY, version);

/**
 * Downloads natively: release files are served without CORS headers, so the WebView's own fetch can
 * never read them, and it would have to hold the whole APK in memory as base64.
 */
export async function installUpdate(update: Update, onProgress: (fraction: number) => void): Promise<void> {
	const [{ Filesystem, Directory }, { registerPlugin }] = await Promise.all([
		import('@capacitor/filesystem'),
		import('@capacitor/core')
	]);
	const listener = await Filesystem.addListener('progress', ({ bytes }) => onProgress(Math.min(1, bytes / update.size)));
	try {
		await Filesystem.downloadFile({ url: update.url, path: APK_PATH, directory: Directory.Cache, recursive: true, progress: true });
		const { size } = await Filesystem.stat({ path: APK_PATH, directory: Directory.Cache });
		if (update.size && size !== update.size) throw new Error('The download was incomplete. Try again.');
	} finally {
		await listener.remove();
	}
	try {
		await registerPlugin<UpdaterPlugin>('Updater').installApk({ path: APK_PATH });
	} catch (error) {
		if (String(error).includes('permission_required')) {
			throw new Error('Allow installs from Tractatus in the screen that just opened, then try again.');
		}
		throw error;
	}
}
