<script lang="ts">
	import Check from '@lucide/svelte/icons/check';
	import Copy from '@lucide/svelte/icons/copy';
	import { swap } from '$lib/motion';

	/** Something to copy. `text` is what is copied; `shown` is what is seen, when that should differ. */
	let { text, shown = text, label = 'Copy', wrap = false }: { text: string; shown?: string; label?: string; wrap?: boolean } = $props();
	let copied = $state(false);
	let timer: ReturnType<typeof setTimeout>;
	let code = $state<HTMLElement>();

	async function copy() {
		try {
			await navigator.clipboard.writeText(text);
		} catch {
			// Not allowed to: the text is marked, so that the keyboard can do it.
			if (code) getSelection()?.selectAllChildren(code);
			return;
		}
		copied = true;
		clearTimeout(timer);
		timer = setTimeout(() => (copied = false), 1600);
	}
</script>

<div class="snippet">
	<!-- svelte-ignore a11y_no_noninteractive_tabindex -- it scrolls, so the keyboard has to reach it -->
	<pre class={{ wrap }} tabindex="0"><code bind:this={code}>{shown}</code></pre>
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
		box-shadow: inset 0 0 0 1px var(--rule);
	}
	pre {
		overflow-x: auto;
		overscroll-behavior-x: contain;
		padding: 0.9375rem 0 0.9375rem 1rem;
		border-radius: inherit;
		font: 400 0.8125rem/1.65 var(--mono);
		font-variant-ligatures: none;
		scrollbar-width: thin;
	}
	.wrap {
		white-space: pre-wrap;
		overflow-wrap: anywhere;
	}
	button {
		margin: 0.375rem;
	}
</style>
