import { prefersReducedMotion } from 'svelte/motion';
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
		const eye = document.querySelector('.logo button')?.getBoundingClientRect();
		const root = document.documentElement;
		if (!document.startViewTransition || !eye?.width || prefersReducedMotion.current) {
			root.classList.add('theme-transitioning');
			this.#paint();
			setTimeout(() => root.classList.remove('theme-transitioning'), 300);
		} else {
			const [x, y] = [eye.x + eye.width / 2, eye.y + eye.height / 2];
			root.style.setProperty('--eye-at', `${x}px ${y}px`);
			root.style.setProperty('--eye-reach', `${Math.hypot(Math.max(x, innerWidth - x), Math.max(y, innerHeight - y))}px`);
			root.classList.add('revealing');
			const turn = ++this.#turns;
			// A second press before it is over ends the first one early.
			const reveal = document.startViewTransition(() => this.#paint());
			reveal.ready.catch(() => {});
			void reveal.finished.finally(() => turn === this.#turns && root.classList.remove('revealing'));
		}
		try {
			localStorage.setItem(KEY, String(this.light));
		} catch {
			/* the choice lasts for this page only */
		}
		void setLauncherIcon(this.light ? 'light' : 'dark');
	}

	#turns = 0;

	#paint(): void {
		document.documentElement.classList.toggle('dark', !this.light);
		document.querySelector<HTMLMetaElement>('meta[name=theme-color]')!.content = this.light ? '#fbfaf7' : '#000000';
		document.querySelector<HTMLLinkElement>('#favicon')!.href = this.light ? '/icon-light.svg' : '/icon-dark.svg';
		void syncChrome();
	}
}

export const theme = new Theme();
