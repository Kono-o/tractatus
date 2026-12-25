import type { CapacitorConfig } from '@capacitor/cli';

/**
 * Native shell config. Web assets come from `npm run build:capacitor` (adapter-static → build/).
 *
 * Live reload during native dev (optional):
 *   CAPACITOR_DEV_SERVER_URL=http://YOUR_LAN_IP:5173 npm run cap:sync
 */
const devServerUrl = process.env.CAPACITOR_DEV_SERVER_URL;

const config: CapacitorConfig = {
	appId: 'com.tractatus.app',
	appName: 'Tractatus',
	webDir: 'build',
	server: {
		androidScheme: 'https',
		...(devServerUrl ? { url: devServerUrl, cleartext: devServerUrl.startsWith('http://') } : {}),
	},
	plugins: {
		StatusBar: {
			style: 'DARK',
			backgroundColor: '#000000',
		},
	},
};

export default config;