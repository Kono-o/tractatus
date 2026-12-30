import { flushSync } from 'svelte';
import { prefersReducedMotion } from 'svelte/motion';
import { customIcon, eventOn, planOf, type EventId, type Look } from '$lib/icons';
import { rememberIcon, renderIcon } from '$lib/notification-icon';
import { isNativeApp, setLauncherIcon, syncChrome } from '$lib/native';
import { snapSkies } from '$lib/sky';
import { prefs } from './prefs.svelte';

const KEY = 'logoEyeOpen';
const PHONE = '(prefers-color-scheme: light)';

/** The logo is the switch: eye closed is night, eye open is day. Night is the default. */
class Theme {
	light = $state(false);
	/** `auto` goes by what the phone or computer is set to. */
	mode = $state<'dark' | 'light' | 'auto'>('dark');

	/** The class is already right (app.html set it before paint); this catches the store up. */
	start(): void {
		this.light = !document.documentElement.classList.contains('dark');
		this.mode = this.light ? 'light' : 'dark';
		try {
			if (localStorage.getItem(KEY) === 'auto') this.mode = 'auto';
		} catch {
			/* night it is */
		}
		// The light behind the page began with night, and should not be seen turning to day.
		if (this.light) snapSkies();
		// The phone may have changed over while the app was closed, and there are new holidays to tell it about.
		this.wear();
		let timer: ReturnType<typeof setTimeout>;
		const refresh = () => {
			clearTimeout(timer);
			const now = new Date();
			this.#today = eventOn(now);
			const next = new Date(now.getFullYear(), now.getMonth(), now.getDate() + 1);
			timer = setTimeout(refresh, next.getTime() - now.getTime());
		};
		refresh();
		document.addEventListener('visibilitychange', () => { if (!document.hidden) refresh(); });
		matchMedia(PHONE).addEventListener('change', ({ matches }) => this.mode === 'auto' && this.#turn(matches));
	}

	toggle(): void {
		this.choose(this.light ? 'dark' : 'light');
	}

	choose(mode: Theme['mode']): void {
		this.mode = mode;
		try {
			localStorage.setItem(KEY, mode === 'auto' ? 'auto' : String(mode === 'light'));
		} catch {
			/* the choice lasts for this page only */
		}
		this.#turn(mode === 'auto' ? matchMedia(PHONE).matches : mode === 'light');
	}

	#turns = 0;

	/** Everything changes in the same instant, and that instant is uncovered from the eye outwards. */
	#turn(light: boolean): void {
		if (light === this.light) return;
		const root = document.documentElement;
		const eye = document.querySelector('.logo button')?.getBoundingClientRect();
		const turn = ++this.#turns;
		// Nothing fades in its own time meanwhile.
		root.classList.add('snapping');
		const settle = () => turn === this.#turns && root.classList.remove('snapping', 'revealing');
		if (!document.startViewTransition || !eye?.width || prefersReducedMotion.current) {
			this.#paint(light);
			void root.offsetWidth;
			requestAnimationFrame(settle);
		} else {
			const [x, y] = [eye.x + eye.width / 2, eye.y + eye.height / 2];
			root.style.setProperty('--eye-at', `${x}px ${y}px`);
			root.style.setProperty('--eye-reach', `${Math.hypot(Math.max(x, innerWidth - x), Math.max(y, innerHeight - y))}px`);
			root.classList.add('revealing');
			// A second press before it is over ends the first one early.
			const reveal = document.startViewTransition(() => this.#paint(light));
			reveal.ready.catch(() => {});
			void reveal.finished.finally(settle);
		}
		// The phone's own bar lies next to the eye, which the change comes from by day and goes to by night.
		setTimeout(() => void syncChrome(), light || prefersReducedMotion.current ? 0 : 380);
		if (prefs.icons.dark !== prefs.icons.light) this.wear(light);
	}

	/** What the app looks like on the home screen while this theme is on. */
	get look(): Look {
		return prefs.icons[this.light ? 'light' : 'dark'];
	}
	#today = $state<EventId | null>(null);
	/** What it is dressed for today. */
	get event(): EventId | null {
		return prefs.holidays ? this.#today : null;
	}

	#revision = 0;
	/** Tells the phone what to show on the home screen. */
	wear(light = this.light): void {
		const look = prefs.icons[light ? 'light' : 'dark'];
		if (!isNativeApp()) return void rememberIcon(look, prefs.holidays).catch(() => {});
		const revision = ++this.#revision;
		const apply = (image?: string) => {
			if (revision === this.#revision) void setLauncherIcon(planOf(look, prefs.holidays), image);
		};
		if (customIcon(look)) void renderIcon(look).then(apply, () => apply());
		else apply();
	}

	#paint(light: boolean): void {
		this.light = light;
		document.documentElement.classList.toggle('dark', !light);
		document.querySelector<HTMLMetaElement>('meta[name=theme-color]')!.content = light ? '#fbfaf7' : '#000000';
		document.querySelector<HTMLLinkElement>('#favicon')!.href = light ? '/tab-light.svg' : '/tab-dark.svg';
		flushSync();
		snapSkies();
	}
}

export const theme = new Theme();
