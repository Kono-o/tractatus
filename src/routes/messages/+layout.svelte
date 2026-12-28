<script lang="ts">
	import { page } from '$app/state';
	import Inbox from '$lib/components/Inbox.svelte';
	import Meta from '$lib/components/Meta.svelte';
	import SignInGate from '$lib/components/SignInGate.svelte';

	/** The conversations beside the one that is open. A phone has room for one of the two at a time. */
	let { children } = $props();
	const id = $derived(page.params.id);
</script>

<Meta title="Messages" description="" noindex />

<SignInGate title="Messages" reason="Sign in to write with other readers.">
	<div class={['shell two', { open: id }]}>
		<div class="list"><Inbox at={id} /></div>
		<div class="talk" data-stage>{@render children()}</div>
	</div>
</SignInGate>

<style>
	.open .list,
	.two:not(.open) .talk {
		display: none;
	}
	@media (min-width: 900px) {
		.two {
			display: grid;
			grid-template-columns: 21rem minmax(0, 1fr);
			gap: 1.5rem;
			height: calc(100dvh - var(--header-h) - var(--safe-top));
			padding-bottom: 1.25rem;
		}
		.two .list,
		.two:not(.open) .talk,
		.two .talk {
			display: block;
			min-height: 0;
		}
		.list {
			overflow-y: auto;
			overscroll-behavior: contain;
			scrollbar-width: thin;
			margin-left: -0.75rem;
		}
	}
</style>
