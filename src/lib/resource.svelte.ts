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
 * becomes a different value, keeps the old value only for the same key, and ignores answers that arrive late.
 * A null key means there is nothing to fetch yet. Call during component setup.
 * Under a name, the last answer outlives the page, which then opens with it.
 */
export function resource<T>(key: () => unknown, read: () => Promise<T>, name = '') {
	const current = $derived(key());
	let data = $derived(current != null && name ? kept.get(name + current) as T | undefined : undefined);
	let error = $state('');
	let loading = $state(true);
	let attempt = $state(0);
	let revision = 0;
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
			error = '';
			heard.splice(0).forEach((done) => done());
			loading = true;
			return;
		}
		let wanted = true;
		loading = true;
		error = '';
		const place = name + current;
		// A local mutation made during this refresh takes precedence over its earlier snapshot.
		const started = revision;
		untrack(async () => read())
			.then((value) => {
				if (!wanted || started !== revision) return;
				data = value;
				if (name) kept.set(place, value);
			})
			.catch((e) => wanted && started === revision && (error = errorMessage(e)))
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
			revision++;
			error = '';
			data = value;
			if (name && current != null) kept.set(name + current, value);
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
