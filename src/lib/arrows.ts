/**
 * Up and Down walk from a search box through its results and back; Enter in the box takes the first
 * one, unless the results are still on their way (`data-busy`). Typing anywhere goes to the box.
 */
export function arrows(node: HTMLElement): () => void {
	function onkeydown(event: KeyboardEvent) {
		if (event.isComposing || event.ctrlKey || event.metaKey || event.altKey) return;
		const box = node.querySelector<HTMLInputElement>('input[type=search]');
		const items = [...node.querySelectorAll<HTMLElement>('[data-item]')];
		const at = items.indexOf(document.activeElement as HTMLElement);
		const inBox = document.activeElement === box;
		if (!inBox && at < 0) return;
		if (event.key === 'ArrowDown') items[Math.min(at + 1, items.length - 1)]?.focus();
		else if (event.key === 'ArrowUp' && !inBox) (items[at - 1] ?? box)?.focus();
		else if (event.key === 'Enter' && inBox) {
			if (node.dataset.busy !== 'true') items[0]?.click();
		} else if (!inBox && (event.key === 'Backspace' || (event.key.length === 1 && event.key !== ' '))) return box?.focus();
		else return;
		event.preventDefault();
	}
	node.addEventListener('keydown', onkeydown);
	return () => node.removeEventListener('keydown', onkeydown);
}
