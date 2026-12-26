<script lang="ts">
	import { standIn } from '$lib/motion';

	/** The shape of what is coming, so nothing moves when it does. */
	let { rows = 5, kind = 'rows' }: { rows?: number; kind?: 'rows' | 'reviews' | 'people' | 'covers' | 'lists' } = $props();
</script>

<div class={['skeleton', kind]} role="status" aria-label="Loading" {@attach standIn}>
	{#each { length: rows }, i (i)}
		<div style:--i={i}>
			{#if kind === 'covers'}<i class="cover"></i>
			{:else if kind === 'lists'}<i class="fan"></i><i style:width="60%"></i><i style:width="30%"></i>
			{:else if kind === 'people'}<i class="face"></i><span><i style:width="{6 + ((i * 3) % 4)}rem"></i><i style:width="{10 + ((i * 5) % 7)}rem"></i></span>
			{:else if kind === 'reviews'}<i class="cover"></i><span><i style:width="7rem"></i><i class="title" style:width="{45 + ((i * 17) % 35)}%"></i><i style:width="90%"></i><i style:width="{50 + ((i * 23) % 30)}%"></i></span>
			{:else}<i style:width="9rem"></i><i class="title" style:width="{40 + ((i * 19) % 40)}%"></i><i style:width="96%"></i><i style:width="{55 + ((i * 13) % 30)}%"></i>{/if}
		</div>
	{/each}
</div>

<style>
	/* Most answers are quicker than this; those pages never show it. */
	.skeleton {
		animation: fade-in 0.3s 0.12s backwards;
	}
	i {
		display: block;
		height: 0.75rem;
		border-radius: 99px;
		background: var(--raised);
	}
	/* Each breathes a little after the one above it. Only its opacity changes, which costs a phone nothing. */
	.skeleton > div {
		animation: breathe 1.5s ease-in-out calc(var(--i) * 110ms) infinite alternate;
	}
	@keyframes breathe {
		from { opacity: 0.9; }
		to { opacity: 0.42; }
	}
	.title {
		height: 1.25rem;
		margin-block: 0.125rem;
	}
	.rows > div,
	.reviews > div {
		padding: 1.125rem 0;
	}
	.rows > div,
	span {
		display: grid;
		align-content: center;
		gap: 0.625rem;
	}
	.reviews > div {
		display: grid;
		grid-template-columns: 4rem 1fr;
		gap: 1rem;
	}
	.people > div {
		display: grid;
		grid-template-columns: 2.75rem 1fr;
		gap: 0.875rem;
		padding: 0.625rem 0;
	}
	.face {
		height: 2.75rem;
		border-radius: 50%;
	}
	.cover {
		height: auto;
		aspect-ratio: 2 / 3;
		border-radius: 4px;
	}
	.covers {
		display: grid;
		grid-template-columns: repeat(auto-fill, minmax(6.5rem, 1fr));
		gap: 1.25rem;
	}
	.lists {
		display: grid;
		grid-template-columns: repeat(auto-fill, minmax(min(16rem, 100%), 1fr));
		gap: 2rem;
	}
	.lists > div {
		display: grid;
		gap: 0.625rem;
	}
	.fan {
		height: auto;
		aspect-ratio: 5 / 2;
		margin-bottom: 0.25rem;
		border-radius: 0.5rem;
	}
</style>
