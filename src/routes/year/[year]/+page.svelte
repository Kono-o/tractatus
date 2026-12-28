<script lang="ts">
	import { afterNavigate, goto } from '$app/navigation';
	import { page } from '$app/state';
	import { auth } from '$lib/api/auth.svelte';
	import { myYear } from '$lib/api/queries';
	import { resource } from '$lib/resource.svelte';
	import { yearly } from '$lib/stores/yearly.svelte';
	import { isEmpty } from '$lib/year';
	import Empty from '$lib/components/Empty.svelte';
	import Eye from '$lib/components/Eye.svelte';
	import LoadError from '$lib/components/LoadError.svelte';
	import Meta from '$lib/components/Meta.svelte';
	import SignInGate from '$lib/components/SignInGate.svelte';
	import Story from '$lib/components/year/Story.svelte';

	const year = $derived(Number(page.params.year));
	const mine = resource(() => auth.userId && `${auth.userId} ${year}`, () => myYear(year), 'year ');
	$effect(() => void (mine.data && !isEmpty(mine.data) && yearly.watched(year)));
	/** Where they came from, which on a first visit is nowhere. */
	let came = false;
	afterNavigate(({ from }) => void (came ||= Boolean(from)));
	const leave = () => (came ? history.back() : void goto('/stats', { replaceState: true }));
</script>

<Meta title="Your {year}" description="Your year in books and essays." noindex />

{#if auth.signedIn && mine.data && !isEmpty(mine.data)}
	{#key year}<Story y={mine.data} own onclose={leave} onnumbers={() => goto(`/stats?year=${year}`)} />{/key}
{:else}
	<div class="wait">
		<SignInGate title="Your {year}" reason="Sign in to see your year in books and essays.">
			{#if mine.data === null || (mine.data && isEmpty(mine.data))}
				<Empty title="Nothing in {year} yet" body="Finish a book or publish an essay, and this is where the year is put together."><a class="btn btn--primary" href="/books">Find a book</a><a class="btn" href="/stats">All stats</a></Empty>
			{:else if mine.error}<LoadError message={mine.error} retry={mine.reload} />
			{:else}<div class="eye" role="status" aria-label="Putting {year} together"><Eye open={1} from={0} mood="reading" size={64} /></div>{/if}
		</SignInGate>
	</div>
{/if}

<style>
	.wait {
		display: grid;
		align-content: center;
		min-height: 100dvh;
		padding-top: var(--safe-top);
	}
	.eye {
		justify-self: center;
		margin-inline: auto;
	}
</style>
