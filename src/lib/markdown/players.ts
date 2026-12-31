import { embedOf } from './embeds';

const FRAME = { allow: 'autoplay; encrypted-media; fullscreen; picture-in-picture; clipboard-write', sandbox: 'allow-scripts allow-same-origin allow-popups allow-popups-to-escape-sandbox allow-presentation allow-forms' };

/** Posts say how tall they turned out, each in its own words. */
function heightIn(data: unknown): number | null {
	try {
		const said = typeof data === 'string' ? JSON.parse(data) : data;
		const height = said?.['twttr.embed']?.params?.[0]?.height ?? (said?.type === 'MEASURE' ? said.details?.height : null);
		return typeof height === 'number' && height > 60 && height < 4000 ? height : null;
	} catch {
		return null;
	}
}

function frame(box: HTMLElement, src: string, name: string): HTMLIFrameElement {
	const player = document.createElement('iframe');
	player.title = name;
	player.allow = FRAME.allow;
	player.referrerPolicy = 'strict-origin-when-cross-origin';
	player.setAttribute('sandbox', FRAME.sandbox);
	player.addEventListener('load', () => box.classList.add('is-ready'), { once: true });
	player.src = src;
	box.append(player);
	return player;
}

/**
 * Puts the real thing in place of each link. Nothing is asked of another site until a video is
 * pressed, or a player comes near the screen.
 */
export function players(root: HTMLElement, theme: 'light' | 'dark'): () => void {
	const undo: (() => void)[] = [];
	const near = new IntersectionObserver(
		(entries) => {
			for (const { isIntersecting, target } of entries) {
				if (!isIntersecting) continue;
				near.unobserve(target);
				start(target as HTMLElement);
			}
		},
		{ rootMargin: '400px' }
	);
	const frames = new Map<Window, HTMLElement>();
	function start(box: HTMLElement) {
		const embed = embedOf(box.dataset.embed ?? '');
		if (!embed || box.querySelector('iframe')) return;
		const player = frame(box, embed.src.replace('{theme}', theme), embed.name);
		if (player.contentWindow) frames.set(player.contentWindow, box);
	}
	function measured(event: MessageEvent) {
		const box = frames.get(event.source as Window);
		if (!box) return;
		if (!box.isConnected) {
			frames.delete(event.source as Window);
			return;
		}
		const height = box.classList.contains('embed--post') ? heightIn(event.data) : null;
		if (height) box.style.setProperty('--height', `${Math.ceil(height)}px`);
	}
	function press(event: MouseEvent) {
		if (event.button || event.ctrlKey || event.metaKey || event.shiftKey || !(event.target instanceof Element)) return;
		const box = event.target.closest<HTMLElement>('.embed--video');
		if (!box || !root.contains(box)) return;
		event.preventDefault();
		start(box);
	}
	for (const box of root.querySelectorAll<HTMLElement>('.embed--player, .embed--post')) near.observe(box);
	root.addEventListener('click', press);
	window.addEventListener('message', measured);
	undo.push(() => near.disconnect(), () => root.removeEventListener('click', press), () => window.removeEventListener('message', measured));
	return () => {
		undo.forEach((f) => f());
		root.querySelectorAll('.embed iframe').forEach((f) => f.remove());
		root.querySelectorAll('.embed.is-ready').forEach((b) => b.classList.remove('is-ready'));
	};
}
