import { untrack } from 'svelte';
import { errorMessage } from '$lib/api/errors';

/**
 * Data that belongs to the signed-in reader, fetched in the browser. Reads again when `key`
 * changes, keeps the old value on screen while it does, and ignores answers that arrive late.
 * A null key means there is nothing to fetch yet. Call during component setup.
 */
export function resource<T>(key: () => unknown, read: () => Promise<T>) {
	let data = $state.raw<T | undefined>();
	let error = $state('');
	let loading = $state(true);
	let attempt = $state(0);

	$effect(() => {
		void attempt;
		if (key() == null) {
			data = undefined;
			loading = true;
			return;
		}
		let current = true;
		loading = true;
		error = '';
		untrack(read)
			.then((value) => current && (data = value))
			.catch((e) => current && (error = errorMessage(e)))
			.finally(() => current && (loading = false));
		return () => {
			current = false;
		};
	});

	return {
		get data() {
			return data;
		},
		set data(value: T | undefined) {
			data = value;
		},
		get error() {
			return error;
		},
		get loading() {
			return loading;
		},
		reload() {
			attempt++;
		}
	};
}
