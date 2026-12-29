<script lang="ts">
	/**
	 * A row of numbers as bookmarks that hang from a rail, each as long as there are many of it. Nothing
	 * hangs where there is nothing. One can be asked about, and is pulled out a little.
	 */
	let { parts, at = $bindable(null), name }: {
		parts: { n: number; /** Over the rail. */ label?: string; /** What it is, in full. */ said: string }[];
		at?: number | null;
		/** Of the whole of it. */
		name: string;
	} = $props();
	const most = $derived(Math.max(1, ...parts.map(({ n }) => n)));
</script>

<div class="hung" role="group" aria-label={name} style:--many={parts.length} onpointerleave={(e) => e.pointerType === 'mouse' && (at = null)}>
	{#each parts as { n, label, said }, i (i)}
		<button type="button" class={{ dim: at !== null && at !== i, on: at === i }} aria-label={said} style:--i={i} style:--along="{(i / Math.max(1, parts.length - 1)) * 100}%"
			onpointerenter={(e) => e.pointerType === 'mouse' && (at = i)} onfocus={() => (at = i)} onblur={() => (at = null)} onclick={() => (at = i)}>
			<span aria-hidden="true">{label}</span><b>{#if n}<i style:--h={n / most}></i>{/if}</b>
		</button>
	{/each}
</div>

<style>
	.hung {
		--wide: min(1.375rem, calc(100cqw / var(--many) - 4px));
		position: relative;
		display: grid;
		grid-template-columns: repeat(var(--many), minmax(0, 1fr));
	}
	/* The rail they hang from. */
	.hung::before {
		content: '';
		position: absolute;
		inset: 1.125rem 0 auto;
		z-index: 1;
		height: 4px;
		border-radius: 2px;
		background: var(--rail, color-mix(in srgb, var(--ink) 22%, var(--raised)));
	}
	/* The whole height answers to a finger, not only the ribbon. */
	button {
		display: grid;
		grid-template-rows: 1.125rem auto;
		justify-items: center;
	}
	button:focus-visible {
		border-radius: 4px;
	}
	span {
		font: 500 0.75rem/1 var(--ui);
		color: var(--hint);
		white-space: nowrap;
		transition: color 0.2s;
	}
	.on span {
		color: var(--ink);
	}
	b {
		position: relative;
		width: 100%;
		height: calc(var(--long, 4.5rem) + 6px);
		overflow: clip;
	}
	i {
		--notch: calc(var(--wide) * 0.36);
		position: absolute;
		top: -8px;
		left: calc(50% - var(--wide) / 2);
		width: var(--wide);
		height: calc(8px + max(var(--notch) * 2.4, var(--h) * var(--long, 4.5rem)));
		clip-path: polygon(0 0, 100% 0, 100% 100%, 50% calc(100% - var(--notch)), 0 100%);
		/* A thread along either side, and satin that takes the light where it bends. */
		background:
			linear-gradient(90deg, transparent 2px, rgb(255 255 255 / 0.4) 2px 3px, transparent 3px calc(100% - 3px), rgb(255 255 255 / 0.4) calc(100% - 3px) calc(100% - 2px), transparent calc(100% - 2px)),
			linear-gradient(rgb(0 0 0 / 0.3), transparent 14px, rgb(255 255 255 / 0.2) 38%, rgb(0 0 0 / 0.12) 72%, rgb(255 255 255 / 0.12)),
			color-mix(in oklab, var(--sky) var(--along), var(--lilac));
		animation: let-down 0.7s calc(0.1s + var(--i) * 35ms) var(--spring) backwards;
		transition: opacity 0.2s, translate 0.35s var(--spring);
	}
	.on i {
		translate: 0 5px;
	}
	.dim i {
		opacity: 0.34;
	}
	@keyframes let-down {
		from {
			transform: translateY(-100%);
		}
	}
</style>
