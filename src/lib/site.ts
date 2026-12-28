import { isNativeApp } from '$lib/native';

/** Where shared links from the Android app point; the app's own origin is not a public address. */
export const PUBLIC_ORIGIN = 'https://tractatus-opal.vercel.app';

/**
 * PUBLIC_ORIGIN/app as a QR code of 29 by 29, without its three corners. Each run of dots is a line to
 * draw with round ends. Made from `qrencode -m 0 -l M`; a new address needs a new one.
 */
export const APP_CODE =
	'M11 0h1M14 0h0M16 0h3M10 1h0M15 1h0M17 1h0M8 2h2M12 2h0M15 2h0M18 2h0M20 2h0M8 3h0M11 3h1M15 3h2M19 3h0M8 4h5M16 4h0M19 4h1M8 5h0M10 5h0M12 5h5M20 5h0M8 6h0M10 6h0M12 6h0M14 6h0M16 6h0M18 6h0M20 6h0M8 7h0M10 7h0M13 7h0M15 7h0M18 7h0M0 8h0M2 8h4M10 8h0M12 8h0M14 8h1M17 8h0M22 8h4M1 9h3M7 9h0M11 9h0M16 9h0M18 9h2M22 9h2M28 9h0M0 10h1M4 10h0M6 10h1M11 10h1M15 10h1M23 10h0M0 11h1M3 11h1M7 11h1M11 11h1M14 11h0M16 11h0M21 11h0M24 11h1M27 11h0M0 12h1M5 12h2M9 12h1M17 12h0M20 12h0M25 12h1M0 13h2M5 13h0M8 13h1M11 13h0M13 13h1M19 13h5M28 13h0M0 14h2M5 14h3M11 14h4M17 14h1M20 14h1M23 14h3M0 15h0M2 15h0M4 15h1M8 15h0M10 15h0M12 15h1M15 15h0M18 15h2M24 15h0M27 15h0M0 16h0M4 16h2M8 16h1M11 16h1M14 16h3M19 16h0M25 16h1M0 17h3M5 17h0M7 17h1M11 17h0M16 17h0M18 17h2M22 17h2M26 17h0M28 17h0M0 18h0M3 18h3M8 18h1M11 18h1M15 18h0M17 18h1M20 18h0M26 18h0M0 19h0M2 19h1M5 19h0M9 19h1M12 19h0M14 19h1M20 19h1M24 19h0M27 19h0M0 20h0M4 20h0M6 20h1M12 20h0M15 20h2M19 20h5M26 20h2M8 21h0M10 21h4M16 21h0M18 21h0M20 21h0M24 21h4M10 22h6M19 22h1M22 22h0M24 22h2M8 23h1M11 23h0M13 23h0M15 23h0M20 23h0M24 23h0M8 24h0M10 24h1M14 24h1M17 24h0M20 24h4M26 24h0M8 25h0M10 25h0M12 25h1M16 25h4M23 25h0M25 25h3M8 26h0M12 26h3M22 26h5M11 27h1M16 27h0M18 27h2M24 27h1M27 27h0M8 28h0M11 28h1M14 28h0M17 28h2M23 28h3';

/** The API is explained on the website only. From the app this opens the browser. */
export const apiDocs = (at = ''): { href: string; target?: string; rel?: string } => (isNativeApp() ? { href: `${PUBLIC_ORIGIN}/developers${at}`, target: '_blank', rel: 'noopener' } : { href: `/developers${at}` });

export const siteOrigin = () => (isNativeApp() ? PUBLIC_ORIGIN : location.origin);
