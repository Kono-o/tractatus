import { setLauncherIcon, syncChrome } from '$lib/native';

const KEY = 'logoEyeOpen';

/** The logo is the switch: eye closed is night, eye open is day. Night is the default. */
class Theme {
	light = $state(false);

	/** The class is already right (app.html set it before paint); this catches the store up. */
	start(): void {
		this.light = !document.documentElement.classList.contains('dark');
	}

	toggle(): void {
		this.light = !this.light;
		const root = document.documentElement;
		root.classList.add('theme-transitioning');
		root.classList.toggle('dark', !this.light);
		setTimeout(() => root.classList.remove('theme-transitioning'), 300);
		document.querySelector<HTMLMetaElement>('meta[name=theme-color]')!.content = this.light ? '#f8f4eb' : '#000000';
		document.querySelector<HTMLLinkElement>('#favicon')!.href = this.light ? '/icon-light.svg' : '/icon-dark.svg';
		try {
			localStorage.setItem(KEY, String(this.light));
		} catch {
			/* the choice lasts for this page only */
		}
		void syncChrome();
		void setLauncherIcon(this.light ? 'light' : 'dark');
	}
}

export const theme = new Theme();
