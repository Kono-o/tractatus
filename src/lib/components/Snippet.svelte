<script lang="ts">
	import { copyText } from '$lib/clipboard';
	import Check from '@lucide/svelte/icons/check';
	import Copy from '@lucide/svelte/icons/copy';
	import type { Snippet as Part } from 'svelte';
	import { inked, type Tongue } from '$lib/ink';
	import { swap } from '$lib/motion';

	/**
	 * Something to copy. `text` is what is copied; `shown` is what is seen, when that should differ.
	 * `tongue` colours it, `head` goes above it, and `tall` lets it scroll when there is much of it.
	 */
	let {
		text, shown = text, label = 'Copy', wrap = false, tongue, head, tall = false, oncopy
	}: { text: string; shown?: string; label?: string; wrap?: boolean; tongue?: Tongue; head?: Part; tall?: boolean; oncopy?: () => void } = $props();
	let copied = $state(false);
	let timer: ReturnType<typeof setTimeout>;
	let code = $state<HTMLElement>();

	async function copy() {
		try {
			await copyText(text);
		} catch {
			// Not allowed to: the text is marked, so that the keyboard can do it.
			if (code) getSelection()?.selectAllChildren(code);
			return;
		}
		copied = true;
		oncopy?.();
		clearTimeout(timer);
		timer = setTimeout(() => (copied = false), 1600);
	}
</script>

<div class={['snippet', { headed: head, tall }]}>
	{#if head}<div class="head">{@render head()}</div>{/if}
	<!-- svelte-ignore a11y_no_noninteractive_tabindex -- it scrolls, so the keyboard has to reach it -->
	<pre class={{ wrap }} tabindex="0"><code bind:this={code}>{#each inked(shown, tongue) as [piece, ink], i (i)}{#if ink}<span class={ink}>{piece}</span>{:else}{piece}{/if}{/each}</code></pre>
	<button type="button" class="iconbtn" aria-label={copied ? 'Copied' : label} onclick={copy}>
		{#key copied}<span in:swap>{#if copied}<Check size={16} />{:else}<Copy size={16} />{/if}</span>{/key}
	</button>
</div>

<style>
	.snippet {
		display: grid;
		grid-template-columns: minmax(0, 1fr) auto;
		align-items: start;
		border-radius: var(--radius);
		background: var(--code-bg);
	}
	pre {
		overflow-x: auto;
		overscroll-behavior-x: contain;
		padding: 0.9375rem 0 0.9375rem 1rem;
		border-radius: inherit;
		font: 400 0.8125rem/1.65 var(--mono);
		font-variant-ligatures: none;
		scrollbar-width: thin;
		tab-size: 2;
	}
	/* A long line fades out rather than stopping short, which also says that there is more of it. */
	pre:not(.wrap) {
		mask-image: linear-gradient(90deg, #000 calc(100% - 1rem), transparent);
	}
	.tall pre:not(.wrap) {
		mask-image: linear-gradient(#000 calc(100% - 1rem), transparent);
	}
	@media (hover: none) {
		.tall pre:not(.wrap) {
			mask-image: linear-gradient(90deg, #000 calc(100% - 1rem), transparent), linear-gradient(#000 calc(100% - 1rem), transparent);
			mask-composite: intersect;
		}
	}
	.wrap {
		white-space: pre-wrap;
		overflow-wrap: anywhere;
	}
	button {
		margin: 0.375rem;
	}
	/* With something above it the button moves up there, and the code has the whole width. */
	.headed {
		border-radius: 1.125rem;
	}
	.head {
		display: flex;
		align-items: center;
		min-width: 0;
		min-height: 3.125rem;
		padding-left: 1rem;
	}
	.headed button {
		grid-area: 1 / 2;
	}
	.headed pre {
		grid-column: 1 / -1;
		padding: 0.125rem 1rem 1.0625rem;
	}
	.tall pre {
		max-height: 26rem;
		overflow-y: auto;
		overscroll-behavior-y: auto;
	}
	.word {
		color: var(--lilac);
	}
	.text {
		color: var(--sage);
	}
	.number {
		color: var(--indigo);
	}
	.name {
		color: var(--sky);
	}
	.note {
		color: var(--hint);
	}
</style>
