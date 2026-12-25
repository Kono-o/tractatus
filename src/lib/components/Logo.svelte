<script lang="ts">
	import { IRIS, LASHES, LID, SHUT, STROKE, UNDER } from '$lib/eye';
	import { theme } from '$lib/stores/theme.svelte';
</script>

<div class="logo">
	<button
		type="button"
		onclick={() => theme.toggle()}
		aria-label={theme.light ? 'Switch to the dark theme' : 'Switch to the light theme'}
		title={theme.light ? 'Switch to the dark theme' : 'Switch to the light theme'}
	>
		<svg class={['mark', { open: theme.light }]} viewBox="0 0 24 24" width="25" height="25" fill="none" stroke="currentColor" stroke-width={STROKE} stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
			<path class="lid" d={theme.light ? UNDER : SHUT} />
			<g class="iris"><circle cx="12" cy="12" r={IRIS} /></g>
			{#each LASHES as d, i (d)}<path class="lash" style:--n={i === 1 || i === 2 ? 0 : 1} {d} />{/each}
			<path class="lid" d={theme.light ? LID : SHUT} />
		</svg>
	</button>
	<a href="/">Tractatus</a>
</div>

<style>
	.logo {
		display: flex;
		align-items: center;
		gap: 0.375rem;
	}
	button {
		display: grid;
		place-items: center;
		width: 2.25rem;
		height: 2.625rem;
		margin-left: -0.375rem;
		transform: translateY(1px);
	}
	button svg {
		overflow: visible;
		transition: scale 0.3s var(--spring);
	}
	/* The lids change shape rather than being squashed, so the line keeps its thickness on the way. */
	.lid {
		transition: d 0.42s cubic-bezier(0.5, 0, 0.2, 1);
	}
	.iris {
		opacity: 0;
		transform: scale(0.3);
		transform-origin: 12px 13px;
		transition: transform 0.24s ease-in, opacity 0.14s 0.06s;
	}
	.iris circle {
		transition: transform 0.45s var(--spring);
	}
	.lash {
		transform-origin: 12px 2.6px;
		transition: transform 0.36s calc(0.26s + var(--n) * 0.05s) var(--spring), opacity 0.12s calc(0.26s + var(--n) * 0.05s);
	}
	.open .iris {
		opacity: 1;
		transform: none;
		transition: transform 0.42s 0.16s var(--spring), opacity 0.14s 0.16s;
	}
	.open .lash {
		opacity: 0;
		transform: scale(0.84);
		transition: transform 0.14s ease-in, opacity 0.12s;
	}
	/* An open eye glances at the name beside it. */
	.logo:hover .open .iris circle {
		transform: translate(1.4px, 0);
	}
	button:hover svg {
		scale: 1.12;
	}
	button:active svg {
		scale: 0.85;
	}
	a {
		font: 440 1.625rem/1 var(--title);
		letter-spacing: -0.035em;
	}
	@media (max-width: 375px) {
		.logo { gap: 0.125rem; }
		a { font-size: 1.375rem; }
	}
</style>
