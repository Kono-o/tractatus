/** Calls the app uses that browsers from before 2024 lack. A phone that never updates its WebView is one of those. */
export function fillIn(url: { canParse?: unknown } = URL, map: { groupBy?: unknown } = Map, list: { toReversed?: unknown } = Array.prototype, signal: { timeout?: unknown } = AbortSignal): void {
	signal.timeout ??= (ms: number) => {
		const controller = new AbortController();
		setTimeout(() => controller.abort(new DOMException('Request timed out', 'TimeoutError')), ms);
		return controller.signal;
	};
	url.canParse ??= (address: string | URL, base?: string | URL) => {
		try {
			return !!new URL(address, base);
		} catch {
			return false;
		}
	};
	map.groupBy ??= <T, K>(items: Iterable<T>, key: (item: T, at: number) => K) => {
		const groups = new Map<K, T[]>();
		let at = 0;
		for (const item of items) {
			const name = key(item, at++);
			const group = groups.get(name);
			if (group) group.push(item);
			else groups.set(name, [item]);
		}
		return groups;
	};
	if (!list.toReversed)
		// Not enumerable, or every `for … in` over a list would find it.
		Object.defineProperty(list, 'toReversed', { configurable: true, writable: true, value(this: unknown[]) { return [...this].reverse(); } });
}
