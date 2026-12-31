const KEY = 'tractatus:searches';

/** The last few searches, on this device only. */
class Recent {
	items = $state.raw<string[]>([]);
	#read = false;

	load(): void {
		if (this.#read) return;
		this.#read = true;
		try {
			const saved: unknown = JSON.parse(localStorage.getItem(KEY) ?? '[]');
			if (Array.isArray(saved)) this.items = [...new Set(saved.filter((s) => typeof s === 'string' && s.trim()))].slice(0, 8);
		} catch {
			/* a nicety */
		}
	}
	add(query: string): void {
		const text = query.trim();
		if (text.length < 2) return;
		this.load();
		// Typing "dune mes" on the way to "dune messiah" is one search.
		this.#write([text, ...this.items.filter((s) => !text.toLowerCase().startsWith(s.toLowerCase()) && s.toLowerCase() !== text.toLowerCase())].slice(0, 8));
	}
	clear = () => this.#write([]);

	#write(items: string[]): void {
		this.items = items;
		try {
			localStorage.setItem(KEY, JSON.stringify(items));
		} catch {
			/* a nicety */
		}
	}
}

export const recent = new Recent();
