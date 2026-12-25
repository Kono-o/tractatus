<script lang="ts">
	let { rows = 5, kind = 'rows' }: { rows?: number; kind?: 'rows' | 'covers' } = $props();
</script>

<div class={kind} role="status" aria-label="Loading">
	{#each { length: rows }, i (i)}
		<div class="item"><i></i>{#if kind === 'rows'}<i></i><i></i>{/if}</div>
	{/each}
</div>

<style>
	.rows .item {
		display: grid;
		gap: 0.625rem;
		padding: 1.25rem 0;
		border-bottom: 1px solid var(--rule);
	}
	i {
		display: block;
		height: 0.75rem;
		border-radius: 3px;
		background: var(--surf);
		animation: breathe 1.6s ease-in-out infinite;
	}
	.rows i:nth-child(1) {
		width: 9rem;
	}
	.rows i:nth-child(2) {
		width: min(24rem, 70%);
		height: 1.125rem;
	}
	.covers {
		display: grid;
		grid-template-columns: repeat(auto-fill, minmax(6.5rem, 1fr));
		gap: 1.25rem;
	}
	.covers i {
		height: auto;
		aspect-ratio: 2 / 3;
	}
	@keyframes breathe {
		50% {
			opacity: 0.45;
		}
	}
</style>
