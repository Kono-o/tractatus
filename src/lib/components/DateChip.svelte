<script lang="ts">
	import CalendarDays from '@lucide/svelte/icons/calendar-days';
	import { shortDate } from '$lib/format';

	/** A date as one reads it. The field for changing it lies over it, so the phone's own calendar opens. */
	let { value = $bindable(), label, empty = 'Add a date', min, max, invalid = false, chosen = false }: {
		value: string; label: string; empty?: string; min?: string; max?: string; invalid?: boolean;
		/** Whether this is the answer among others beside it. */
		chosen?: boolean;
	} = $props();
</script>

<span class={['chip', { chosen, blank: !value }]}>
	<CalendarDays size={14} strokeWidth={1.8} />
	<span aria-hidden="true">{value ? shortDate(value) : empty}</span>
	<input
		type="date"
		aria-label={label}
		aria-invalid={invalid}
		{min}
		{max}
		bind:value
		onclick={(e) => {
			// Not everywhere, and not always when asked. The field can still be typed in.
			try { e.currentTarget.showPicker(); } catch { /* it opens by itself on phones */ }
		}}
	/>
</span>

<style>
	.chip {
		position: relative;
		display: inline-flex;
		align-items: center;
		gap: 0.375rem;
		min-height: 2.25rem;
		padding-inline: 0.75rem 0.875rem;
		border-radius: 99px;
		background: var(--btn);
		box-shadow: var(--rim);
		font: 500 0.8125rem/1 var(--ui);
		font-variant-numeric: tabular-nums;
		white-space: nowrap;
		color: var(--ink);
		transition: background-color 0.2s, scale 0.25s var(--spring);
	}
	.chip :global(svg) {
		color: var(--hint);
	}
	.blank {
		color: var(--hint);
	}
	.chosen {
		background: var(--ink);
		color: var(--bg);
	}
	.chosen :global(svg) {
		color: inherit;
	}
	.chip:active {
		scale: 0.96;
	}
	.chip:focus-within {
		outline: 1.5px solid var(--ink);
		outline-offset: 2px;
	}
	.chip:has([aria-invalid='true']) {
		box-shadow: inset 0 0 0 1.5px var(--danger);
	}
	input {
		position: absolute;
		inset: -0.25rem 0;
		width: 100%;
		min-width: 0;
		opacity: 0;
		cursor: pointer;
	}
</style>
