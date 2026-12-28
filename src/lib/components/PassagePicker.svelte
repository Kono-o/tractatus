<script lang="ts">
	import { tick } from 'svelte';
	import Quote from '@lucide/svelte/icons/quote';
	import { getEssay, getLog } from '$lib/api/queries';
	import { rpc } from '$lib/api/supabase';
	import { LONGEST, placeOf, sentences } from '$lib/passage';
	import type { Quotable } from '$lib/refs';
	import { resource } from '$lib/resource.svelte';
	import LoadError from './LoadError.svelte';
	import Skeleton from './Skeleton.svelte';

	/** An essay or a review, sentence by sentence. The first press chooses one, the next stretches it to there. */
	let { of, onpick }: { of: Quotable; onpick: (quote: string) => void } = $props();

	const text = resource<string[][]>(
		() => `${of.kind}/${of.id}`,
		async () => {
			const page = document.createElement('div');
			if (of.kind === 'essay') {
				const [essay, { renderEssay }] = await Promise.all([getEssay(rpc, of.author.username, of.slug), import('$lib/markdown/render')]);
				if (!essay) throw new Error('This essay is no longer here.');
				page.innerHTML = (await renderEssay(essay.content)).html;
			} else {
				const log = await getLog(rpc, of.author.username, of.bookId);
				for (const part of (log?.review ?? '').split(/\n+/)) page.appendChild(document.createElement('p')).textContent = part;
			}
			return sentences(page);
		},
		'passages/'
	);
	/** All in one row, each knowing its paragraph. */
	const flat = $derived((text.data ?? []).flatMap((paragraph, p) => paragraph.map((words) => ({ words, p }))));
	const starts = $derived.by(() => {
		let n = 0;
		return (text.data ?? []).map((paragraph) => (n += paragraph.length) - paragraph.length);
	});
	let chosen = $state.raw<[number, number] | null>(null);
	const quote = $derived(chosen ? flat.slice(chosen[0], chosen[1] + 1).reduce((all, { words, p }, i, some) => (i ? all + (p === some[i - 1].p ? ' ' : '\n') + words : words), '') : '');
	const over = $derived(quote.length - LONGEST);

	// One that was chosen before is still chosen.
	let looked = false;
	const first = (node: HTMLElement) => {
		if (looked || !of.quote || !flat.length) return;
		looked = true;
		const inside = flat.flatMap(({ words }, i) => (placeOf(of.quote!, words) ? [i] : []));
		if (inside.length) chosen = [inside[0], inside.at(-1)!];
		void tick().then(() => node.querySelector('[aria-pressed=true]')?.scrollIntoView({ block: 'center' }));
	};

	function press(i: number) {
		if (!chosen) chosen = [i, i];
		else if (chosen[0] === i && chosen[1] === i) chosen = null;
		else if (i < chosen[0]) chosen = [i, chosen[1]];
		else if (i > chosen[1]) chosen = [chosen[0], i];
		else chosen = [i, i];
	}
</script>

{#if text.error}<LoadError message={text.error} retry={text.reload} />
{:else if !text.data}<Skeleton rows={4} />
{:else}
	<p class="how">{flat.length ? 'Press a sentence. Press another to take everything up to it.' : 'There are no words in it to quote.'}</p>
	<div class="text" {@attach first}>
		<!-- A button cannot run on from one line to the next. -->
		{#each text.data as paragraph, p (p)}
			<p>
				{#each paragraph as words, s (s)}{const i = $derived(starts[p] + s)}<span role="button" tabindex="0" aria-pressed={Boolean(chosen && i >= chosen[0] && i <= chosen[1])} onclick={() => press(i)} onkeydown={(e) => (e.key === 'Enter' || e.key === ' ') && (e.preventDefault(), press(i))}>{words}</span>{' '}{/each}
			</p>
		{/each}
	</div>
	<div class="done">
		{#if over > 0}<span role="status">{over} characters too long</span>{/if}
		<button type="button" class="btn btn--primary" disabled={!quote || over > 0} onclick={() => onpick(quote)}><Quote size={15} />Quote this</button>
	</div>
{/if}

<style>
	.how {
		margin-bottom: 0.75rem;
		font-size: 0.875rem;
		color: var(--hint);
	}
	.text {
		display: grid;
		gap: 0.75rem;
		font: 400 1.0625rem/1.6 var(--text);
	}
	.text span {
		padding: 0.125rem 0;
		cursor: pointer;
		color: var(--muted);
		border-radius: 0.25rem;
		box-decoration-break: clone;
		transition: background-color 0.2s, color 0.2s;
	}
	.text span:hover {
		color: var(--ink);
	}
	.text [aria-pressed='true'] {
		background: var(--mark);
		color: var(--ink);
	}
	.done {
		position: sticky;
		/* Down to the edge of the sheet, past the room that is left under what is in it. */
		bottom: calc(-1.25rem - var(--safe-bottom));
		display: flex;
		align-items: center;
		justify-content: flex-end;
		gap: 1rem;
		margin-bottom: calc(-1.25rem - var(--safe-bottom));
		padding-block: 1.75rem calc(1rem + var(--safe-bottom));
		background: linear-gradient(transparent, var(--card) 40%);
	}
	.done span {
		font-size: 0.8125rem;
		color: var(--danger);
	}
</style>
