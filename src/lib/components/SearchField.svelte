<script lang="ts">
	import { onMount, type Snippet } from 'svelte';
	import type { HTMLInputAttributes } from 'svelte/elements';
	import { fade, fly } from 'svelte/transition';
	import ScanBarcode from '@lucide/svelte/icons/scan-barcode';
	import Search from '@lucide/svelte/icons/search';
	import X from '@lucide/svelte/icons/x';
	import { cubicOut } from 'svelte/easing';
	import { prefersReducedMotion } from 'svelte/motion';
	import { swap } from '$lib/motion';
	import { bathed } from '$lib/stores/light.svelte';
	import { isNativeApp } from '$lib/native';
	import Eye from './Eye.svelte';
	import ScanSheet from './ScanSheet.svelte';

	/** The box every search starts from: a pane of glass that lights up at the rim while it is typed in. */
	let {
		value = $bindable(''),
		input = $bindable(),
		label,
		placeholder = '',
		ideas = [],
		hint = '',
		busy = false,
		small = false,
		onscan,
		onclear,
		...rest
	}: Omit<HTMLInputAttributes, 'value'> & {
		value?: string;
		input?: HTMLInputElement;
		label: string;
		/** Things one might type, shown in turn while the box is empty. */
		ideas?: string[];
		/** What it understands, at the far end where there is room for it. */
		hint?: string;
		busy?: boolean;
		small?: boolean;
		/** Takes the number on the back of a book. Only offered where the browser can read one. */
		onscan?: (isbn: string) => void;
		onclear?: () => void;
	} = $props();

	let canScan = $state(false);
	let scanning = $state(false);
	let turn = $state(0);
	const idea = $derived(ideas.length ? ideas[turn % ideas.length] : '');

	onMount(() => {
		canScan = 'BarcodeDetector' in window && matchMedia('(pointer: coarse)').matches && !isNativeApp();
	});
	$effect(() => {
		if (value || ideas.length < 2 || prefersReducedMotion.current) return;
		const timer = setInterval(() => document.hidden || turn++, 3400);
		return () => clearInterval(timer);
	});

	function clear() {
		value = '';
		onclear?.();
		input?.focus();
	}
</script>

<div class={['find lit', { small }]} {@attach bathed}>
	<span class="glyph">{#if busy}<Eye open={1} from={0} mood="searching" size={small ? 17 : 20} />{:else}<Search size={small ? 17 : 20} strokeWidth={1.75} />{/if}</span>
	<span class="write">
		<input
			{...rest}
			bind:this={input}
			bind:value
			type="search"
			aria-label={label}
			placeholder={idea ? ' ' : placeholder}
			autocomplete="off"
			autocorrect="off"
			spellcheck="false"
			enterkeyhint="search"
		/>
		{#if idea && !value}
			<span class="idea" aria-hidden="true" out:fade={{ duration: 80 }}>
				{placeholder}
				<span class="turns">{#key idea}<i in:fly={{ y: 14, duration: 520, easing: cubicOut }} out:fly={{ y: -14, duration: 320, easing: cubicOut }}>{idea}</i>{/key}</span>
			</span>
		{/if}
	</span>
	{#if value}<button type="button" class="iconbtn" aria-label="Clear" in:swap onclick={clear}><X size={small ? 16 : 18} /></button>
	{:else if canScan && onscan}<button type="button" class="iconbtn" aria-label="Scan a barcode" in:swap onclick={() => (scanning = true)}><ScanBarcode size={20} strokeWidth={1.75} /></button>
	{:else if hint}<span class="hint" aria-hidden="true">{hint}</span>{/if}
</div>

{#if scanning}
	<ScanSheet
		onclose={() => (scanning = false)}
		onfound={(isbn) => {
			scanning = false;
			onscan?.(isbn);
		}}
	/>
{/if}

<style>
	.find {
		display: flex;
		align-items: center;
		height: 4.25rem;
		padding-inline: 1.5rem 0.875rem;
		border-radius: 1.5rem;
		background: color-mix(in srgb, var(--glass) 58%, transparent);
		box-shadow:
			inset 0 0 0 1px color-mix(in srgb, var(--ink) 13%, transparent),
			inset 0 1px 0 color-mix(in srgb, var(--ink) 9%, transparent);
		color: var(--muted);
	}
	.find:hover {
		background: color-mix(in srgb, var(--glass) 78%, transparent);
	}
	.find:focus-within {
		background: color-mix(in srgb, var(--card) 88%, transparent);
	}
	.glyph {
		display: grid;
		flex: none;
		margin-right: 1rem;
		transition: color 0.25s;
	}
	.find:focus-within .glyph {
		color: var(--ink);
	}
	.write {
		position: relative;
		flex: 1;
		min-width: 0;
		height: 100%;
		font: 400 1.5rem/1.3 var(--title);
		letter-spacing: -0.018em;
	}
	input {
		width: 100%;
		height: 100%;
		font: inherit;
		letter-spacing: inherit;
		color: var(--ink);
		outline: none;
		appearance: none;
	}
	input::placeholder,
	.idea {
		color: var(--hint);
		opacity: 1;
	}
	input::-webkit-search-cancel-button {
		display: none;
	}
	.idea {
		position: absolute;
		inset: 0;
		display: flex;
		align-items: center;
		gap: 0.28em;
		overflow: hidden;
		white-space: nowrap;
		pointer-events: none;
	}
	/* Something typed before the page woke up. */
	input:not(:placeholder-shown) + .idea {
		display: none;
	}
	.turns {
		display: grid;
		flex: 1;
		min-width: 0;
	}
	.turns i {
		grid-area: 1 / 1;
		overflow: hidden;
		text-overflow: ellipsis;
		font-style: normal;
		color: var(--muted);
	}
	.hint {
		display: none;
		flex: none;
		padding-inline: 1rem 0.625rem;
		font-size: 0.8125rem;
		color: var(--hint);
	}
	.small {
		height: 3.25rem;
		padding-inline: 1.125rem 0.4375rem;
		border-radius: 1.125rem;
	}
	.small .glyph {
		margin-right: 0.75rem;
	}
	.small .write {
		font-size: 1.1875rem;
	}
	@media (max-width: 599px) {
		.find:not(.small) {
			height: 3.75rem;
			padding-inline: 1.25rem 0.5rem;
			border-radius: 1.25rem;
		}
		.find:not(.small) .glyph {
			margin-right: 0.8125rem;
		}
		.find:not(.small) .write {
			font-size: 1.25rem;
		}
	}
	@media (min-width: 900px) {
		.hint {
			display: block;
		}
	}
</style>
