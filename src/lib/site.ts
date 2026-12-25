import { isNativeApp } from '$lib/native';

/** Where shared links from the Android app point; the app's own origin is not a public address. */
const PUBLIC_ORIGIN = 'https://tractatus-opal.vercel.app';

export const siteOrigin = () => (isNativeApp() ? PUBLIC_ORIGIN : location.origin);
