import { copyText } from '$lib/clipboard';
import { clothHtml } from './embeds';
import { players } from './players';

/** Delegated handler for the copy buttons inside rendered HTML. */
function copyCode(event: MouseEvent): void {
	const button = (event.target as HTMLElement).closest<HTMLButtonElement>('.code-block-copy');
	if (!button) return;
	const text = button.closest('.code-block-wrap')?.querySelector('code')?.textContent ?? '';
	if (!text) return;
	void copyText(text)
		.then(() => {
			button.classList.add('is-copied');
			button.setAttribute('aria-label', 'Copied');
			setTimeout(() => {
				button.classList.remove('is-copied');
				button.setAttribute('aria-label', 'Copy code');
			}, 1600);
		})
		.catch(() => {});
}

function uncover(event: Event): void {
	const words = (event.target as Element).closest<HTMLElement>('.spoiler:not(.is-open)');
	if (!words || (event instanceof KeyboardEvent && event.key !== 'Enter' && event.key !== ' ')) return;
	// A link underneath is for the next press, once it can be seen.
	event.preventDefault();
	words.classList.add('is-open');
	for (const name of ['role', 'tabindex', 'aria-label']) words.removeAttribute(name);
}

/** Pictures from elsewhere do not say their shape beforehand. Once they are here, a row of them can be made equally tall. */
function evenOut(event: Event | HTMLImageElement): void {
	const image = event instanceof Event ? event.target : event;
	if (!(image instanceof HTMLImageElement) || !image.naturalWidth) return;
	image.closest<HTMLElement>('.gallery > figure')?.style.setProperty('--share', String(image.naturalWidth / image.naturalHeight));
}

/** A book whose picture is not to be had gets a cloth binding instead. Open Library answers some with a single dot. */
function rebind(event: Event | HTMLImageElement): void {
	const image = event instanceof Event ? event.target : event;
	if (!(image instanceof HTMLImageElement) || !image.matches('.tome img') || !image.complete || image.naturalWidth > 4) return;
	const says = image.closest('.link-card')?.querySelector('.says');
	image.insertAdjacentHTML('beforebegin', clothHtml(says?.querySelector('b')?.textContent ?? '', says?.querySelector('span')?.textContent ?? ''));
	image.remove();
}

/** What answers to being pressed in a rendered essay. The text is only passed so that another one starts afresh. */
export const alive = (theme: 'light' | 'dark', _html: string) => (root: HTMLElement) => {
	const stop = players(root, theme);
	const pressed = (event: MouseEvent) => (copyCode(event), uncover(event));
	root.addEventListener('click', pressed);
	root.addEventListener('keydown', uncover);
	root.addEventListener('load', evenOut, true);
	root.addEventListener('load', rebind, true);
	root.addEventListener('error', rebind, true);
	root.querySelectorAll<HTMLImageElement>('.gallery img').forEach(evenOut);
	root.querySelectorAll<HTMLImageElement>('.tome img').forEach(rebind);
	return () => {
		stop();
		root.removeEventListener('click', pressed);
		root.removeEventListener('keydown', uncover);
		root.removeEventListener('load', evenOut, true);
		root.removeEventListener('load', rebind, true);
		root.removeEventListener('error', rebind, true);
	};
};
