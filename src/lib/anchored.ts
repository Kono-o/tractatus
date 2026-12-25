/** Puts a small panel beside a spot in the text, inside what the keyboard leaves of the screen. */
export const anchored = (rect: DOMRect | null, side: 'above' | 'below') => (node: HTMLElement) => {
	if (!rect) return;
	const view = window.visualViewport;
	const [left, top] = [view?.offsetLeft ?? 0, view?.offsetTop ?? 0];
	const [width, height] = [view?.width ?? innerWidth, view?.height ?? innerHeight];
	const gap = 8;
	const above = rect.top - node.offsetHeight - gap;
	const below = rect.bottom + gap;
	const fitsAbove = above >= top + gap;
	const fitsBelow = below + node.offsetHeight <= top + height - gap;
	const y = side === 'above' ? (fitsAbove || !fitsBelow ? above : below) : fitsBelow || !fitsAbove ? below : above;
	const x = side === 'above' ? rect.left + rect.width / 2 - node.offsetWidth / 2 : rect.left;
	node.style.left = `${Math.max(left + gap, Math.min(x, left + width - node.offsetWidth - gap))}px`;
	node.style.top = `${Math.max(top + gap, Math.min(y, top + height - node.offsetHeight - gap))}px`;
	node.style.visibility = 'visible';
};
