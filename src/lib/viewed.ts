/** Allow a brief, uninterrupted look before acknowledging a message or notification. */
export function whenViewed(row: Element, acknowledge: () => void): () => void {
	let visible = false;
	let done = false;
	let timer: ReturnType<typeof setTimeout>;
	function schedule() {
		clearTimeout(timer);
		if (done || !visible || document.visibilityState !== 'visible') return;
		timer = setTimeout(() => {
			if (!row.isConnected || document.visibilityState !== 'visible') return;
			if (document.querySelector('dialog[open]')) return schedule();
			done = true;
			acknowledge();
		}, 500);
	}
	const observer = new IntersectionObserver((entries) => {
		const last = entries.at(-1);
		visible = !!last?.isIntersecting && last.intersectionRect.height > 0;
		schedule();
	}, { threshold: [0, 0.01] });
	observer.observe(row);
	document.addEventListener('visibilitychange', schedule);
	return () => {
		done = true;
		clearTimeout(timer);
		observer.disconnect();
		document.removeEventListener('visibilitychange', schedule);
	};
}
