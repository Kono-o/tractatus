import { untrack } from 'svelte';
import { errorMessage } from '$lib/api/errors';

const kept = new Map<string, unknown>();
/** What the page on screen has asked for, to be asked for again when it is pulled down. */
const asked = new Set<() => Promise<void>>();
export const refreshResources = () => Promise.all([...asked].map((again) => again()));
/** Whoever signs in next starts with nothing. */
export const forgetResources = (): void => kept.clear();

/**
 * Data that belongs to the signed-in reader, fetched in the browser. Reads again when `key`
 * becomes a different value, keeps the old value on screen while it does, and ignores answers that arrive late.
 * A null key means there is nothing to fetch yet. Call during component setup.
 * Under a name, the last answer outlives the page, which then opens with it.
 */
export function resource<T>(key: () => unknown, read: () => Promise<T>, name = '') {
	let data = $state.raw<T | undefined>(untrack(() => kept.get(name + key())) as T | undefined);
	let error = $state('');
	let loading = $state(true);
	let attempt = $state(0);
	const current = $derived(key());
	let heard: (() => void)[] = [];

	$effect(() => {
		const again = () => new Promise<void>((done) => {
			if (current == null) return done();
			heard.push(done);
			attempt++;
		});
		asked.add(again);
		return () => {
			asked.delete(again);
			heard.forEach((done) => done());
		};
	});

	$effect(() => {
		void attempt;
		if (current == null) {
			data = undefined;
			loading = true;
			return;
		}
		let wanted = true;
		loading = true;
		error = '';
		const place = name + current;
		untrack(read)
			.then((value) => {
				if (!wanted) return;
				data = value;
				if (name) kept.set(place, value);
			})
			.catch((e) => wanted && (error = errorMessage(e)))
			.finally(() => {
				if (!wanted) return;
				loading = false;
				heard.forEach((done) => done());
				heard = [];
			});
		return () => {
			wanted = false;
		};
	});

	return {
		get data() {
			return data;
		},
		set data(value: T | undefined) {
			data = value;
			if (name) kept.set(name + current, value);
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
