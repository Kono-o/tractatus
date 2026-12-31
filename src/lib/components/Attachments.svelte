<script lang="ts">
	import { untrack } from 'svelte';
	import type { Ref } from '$lib/api/schema';
	import { unfold } from '$lib/motion';
	import { keyOf, linkRef, linksIn, pathOf, refFromLink, refFromPage } from '$lib/refs';
	import { toasts } from '$lib/stores/toasts.svelte';
	import RefCard from './RefCard.svelte';
	import RefPicker from './RefPicker.svelte';

	/** What is attached to something being written. The field, and the button that calls `open`, are the parent's. */
	let { refs = $bindable([]), text = $bindable(''), about = null }: { refs?: Ref[]; /** What is being written. A link in it gets a card. */ text?: string; about?: Ref | null } = $props();
	const MOST = 4;
	let choosing = $state.raw<{ quoting: Ref | null } | null>(null);

	/** The same thing twice is one, unless it is about two passages of it. */
	export function add(ref: Ref): void {
		const same = refs.findIndex((r) => keyOf(r) === keyOf(ref) && (!('quote' in r) || !('quote' in ref) || !r.quote || r.quote === ref.quote));
		if (same >= 0) refs = refs.map((item, i) => i === same ? ref : item);
		else if (refs.length >= MOST) toasts.error('Attach up to four things.');
		else refs = [...refs, ref];
	}
	export const open = (): void => void (choosing = { quoting: null });
	/** Links that were looked at. One whose card was taken away does not get another. */
	const known = new Set<string>();
	/** Still being looked up, and what will come of it. */
	let waiting = $state.raw<[string, Promise<Ref | null>][]>([]);
	/** What is being looked up right now, for whoever sends before it is there. It no longer comes here. */
	export function late(): Promise<Ref[]> | null {
		if (!waiting.length) return null;
		const room = Math.max(0, MOST - refs.length);
		const all = Promise.all(waiting.map(([, found]) => found));
		waiting = [];
		return Promise.race([all, new Promise<(Ref | null)[]>((give) => setTimeout(give, 5000, []))]).then((found) => found.filter((r): r is Ref => r !== null).slice(0, room));
	}
	function look(link: string) {
		known.add(link);
		const own = pathOf(link);
		const found: Promise<Ref | null> = (own ? refFromLink(link) : refFromPage(link)).catch(() => null);
		waiting = [...waiting, [link, found]];
		void found.then((ref) => {
			if (!waiting.some(([, pending]) => pending === found)) return;
			waiting = waiting.filter(([l]) => l !== link);
			if (!ref || refs.length >= MOST || !linksIn(text).includes(link)) return;
			add(ref);
			// A page of ours is said better by its card. A link elsewhere stays in the words, too.
			if (own) text = text.replace(link, '').replace(/ {2,}/g, ' ').trimEnd();
		});
	}
	let before = '';
	$effect(() => {
		const now = text;
		// Pasted, or typed to its end. Not while it is still being typed.
		const whole = Math.abs(now.length - before.length) > 4;
		before = now;
		const links = new Set(linksIn(now));
		for (const link of known) if (!links.has(link)) known.delete(link);
		if (waiting.some(([link]) => !links.has(link))) waiting = waiting.filter(([link]) => links.has(link));
		for (const link of links) {
			if (known.has(link) || refs.length + waiting.length >= MOST) continue;
			if (whole || /\s/.test(now[now.indexOf(link) + link.length] ?? '')) untrack(() => look(link));
		}
	});
	function replace(old: Ref, next: Ref) {
		refs = refs.map((r) => (r === old ? next : r));
	}
</script>

{#if refs.length || waiting.length}
	<ul transition:unfold aria-label="Attached">
		{#each refs as ref (ref)}
			<li transition:unfold><RefCard of={ref} here={Boolean(about && keyOf(about) === keyOf(ref))} onremove={() => (refs = refs.filter((r) => r !== ref))} onquote={() => (choosing = { quoting: ref })} /></li>
		{/each}
		{#each waiting as [link] (link)}<li class="waiting" transition:unfold><RefCard of={linkRef(link)} onremove={() => (waiting = waiting.filter(([l]) => l !== link))} /></li>{/each}
	</ul>
{/if}

{#if choosing}
	{const { quoting } = $derived(choosing)}
	<RefPicker about={quoting ? null : about} {quoting} onpick={(ref) => (quoting ? replace(quoting, ref) : add(ref))} onclose={() => (choosing = null)} />
{/if}


<style>
	ul {
		display: grid;
		gap: 0.375rem;
	}
	.waiting {
		animation: breathe 0.9s ease-in-out infinite alternate;
	}
	@keyframes breathe {
		to { opacity: 0.5; }
	}
</style>
