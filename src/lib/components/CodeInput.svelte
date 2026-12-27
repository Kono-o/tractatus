<script lang="ts">
	import { untrack } from 'svelte';

	/** Six digits from an authenticator app, typed or pasted. The last one sends them. */
	let { id, code = $bindable(''), wrong = false, disabled = false, focus = false, oncomplete }: { id: string; code?: string; wrong?: boolean; disabled?: boolean; /** Outside a sheet, which looks after that itself. */ focus?: boolean; oncomplete?: () => void } = $props();

	function type(value: string) {
		const before = code;
		code = value.replace(/\D/g, '').slice(0, 6);
		if (code.length === 6 && code !== before) oncomplete?.();
	}
</script>

<div class={["six", { wrong }]}>
	<input
		{id}
		name="code"
		type="text"
		inputmode="numeric"
		autocomplete="one-time-code"
		data-autofocus
		{@attach (field: HTMLInputElement) => untrack(() => focus) && field.focus({ preventScroll: true })}
		spellcheck="false"
		enterkeyhint="go"
		readonly={disabled}
		aria-invalid={wrong}
		bind:value={() => code, type}
	/>
	<div aria-hidden="true">
		{#each { length: 6 }, i (i)}
			<span class={{ next: i === Math.min(5, code.length), full: i < code.length }}>{#key code[i]}<b>{code[i] ?? ''}</b>{/key}</span>
		{/each}
	</div>
</div>

<style>
	.six {
		position: relative;
	}
	/* The real field lies over the drawing of it, so that pasting, filling in and the keyboard are the browser's own. */
	input {
		position: absolute;
		inset: 0;
		z-index: 1;
		width: 100%;
		padding: 0;
		border: 0;
		background: none;
		color: transparent;
		caret-color: transparent;
		outline: none;
		font-size: 1rem;
		text-align: center;
	}
	input::selection {
		background: none;
	}
	.six > div {
		display: grid;
		grid-template-columns: repeat(3, minmax(0, 1fr)) 0.25rem repeat(3, minmax(0, 1fr));
		gap: 0.375rem;
	}
	/* In two threes, as the apps show them. */
	span:nth-child(4) {
		grid-column: 5;
	}
	span {
		display: grid;
		place-items: center;
		height: 3.5rem;
		border-radius: 0.875rem;
		background: var(--btn);
		box-shadow: inset 0 0 0 1.5px transparent;
		transition: box-shadow 0.2s;
	}
	input:focus + div .next {
		box-shadow: inset 0 0 0 1.5px var(--accent);
	}
	.wrong span {
		box-shadow: inset 0 0 0 1.5px var(--danger);
	}
	b {
		font: 400 1.625rem/1 var(--title);
		font-variant-numeric: lining-nums tabular-nums;
	}
	@media (prefers-reduced-motion: no-preference) {
		.full b {
			animation: land 0.32s var(--spring);
		}
		.wrong > div {
			animation: no 0.4s;
		}
	}
	@keyframes land {
		from {
			opacity: 0;
			transform: translateY(0.4em) scale(0.8);
		}
	}
	@keyframes no {
		20%, 60% { transform: translateX(-6px); }
		40%, 80% { transform: translateX(6px); }
	}
</style>
