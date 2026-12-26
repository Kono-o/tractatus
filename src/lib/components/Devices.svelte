<script lang="ts">
	import { onMount } from 'svelte';
	import { flip } from 'svelte/animate';
	import ChevronDown from '@lucide/svelte/icons/chevron-down';
	import Laptop from '@lucide/svelte/icons/laptop';
	import LogOut from '@lucide/svelte/icons/log-out';
	import Smartphone from '@lucide/svelte/icons/smartphone';
	import Tablet from '@lucide/svelte/icons/tablet';
	import { auth } from '$lib/api/auth.svelte';
	import type { Session } from '$lib/api/schema';
	import { device } from '$lib/device';
	import { since } from '$lib/format';
	import { unfold } from '$lib/motion';
	import { dialogs } from '$lib/stores/dialogs.svelte';
	import { sessions } from '$lib/stores/sessions.svelte';
	import Confirm from './Confirm.svelte';
	import Note from './Note.svelte';

	/** Every browser and phone the reader is signed in on, this one first, and the way out of each. */
	const FEW = 5;
	const ICONS = { phone: Smartphone, tablet: Tablet, computer: Laptop };
	let all = $state(false);
	let ending = $state<Session | null>(null);

	/** This one can always be shown, whatever becomes of the others. */
	const here: Session = { id: 'here', agent: navigator.userAgent, createdAt: '', seenAt: '', current: true };
	const list = $derived(sessions.all?.length ? sessions.all : [here]);

	onMount(() => void sessions.load(auth.userId));
</script>

<div>
	<ul>
		{#each all ? list : list.slice(0, FEW) as one (one.current ? 'here' : one.id)}
			{const { name, model, kind } = $derived(device(one.agent))}
			{const Icon = $derived(ICONS[kind])}
			<li data-hue={one.current ? 'sage' : 'apricot'} animate:flip={{ duration: 300 }} transition:unfold>
				<span class="tile" aria-hidden="true"><Icon size={18} strokeWidth={1.75} /></span>
				<div>
					<h3>{name}</h3>
					<p>
						{#if one.current}<span class="now">{kind === 'phone' ? 'This phone' : 'This device'}</span>{:else}<span>Active {since(one.seenAt)}</span>{/if}
						{#if model}<span>{model}</span>{/if}
					</p>
				</div>
				{#if one.current}<button type="button" class="btn" onclick={() => (dialogs.signOut = true)}><LogOut size={15} />Sign out</button>
				{:else}<button type="button" class="iconbtn" aria-label="Sign out {name}" title="Sign out" onclick={() => (ending = one)}><LogOut size={17} /></button>{/if}
			</li>
		{/each}
	</ul>
	{#if !all && list.length > FEW}
		<button type="button" class="btn btn--quiet" onclick={() => (all = true)}><ChevronDown size={15} />{list.length - FEW} more</button>
	{/if}
	<Note of={sessions.error} top="0.5rem"><button type="button" class="link" onclick={() => sessions.load(auth.userId)}>Try again</button></Note>
</div>

{#if ending}
	{const one = $derived(ending)}
	<Confirm title="Sign out {device(one.agent).name}?" body="It needs your password to get back in. If it is in use right now, this can take up to an hour." action="Sign out" icon={LogOut} onconfirm={() => sessions.end(one)} onclose={() => (ending = null)} />
{/if}

<style>
	li {
		display: grid;
		grid-template-columns: auto minmax(0, 1fr) auto;
		align-items: center;
		gap: 0.875rem;
		padding-block: 0.4375rem;
	}
	.tile {
		width: 2.5rem;
		height: 2.5rem;
	}
	h3 {
		font: 520 0.9375rem/1.35 var(--ui);
		letter-spacing: -0.005em;
	}
	p {
		display: flex;
		flex-wrap: wrap;
		column-gap: 0.5rem;
		font-size: 0.8125rem;
		line-height: 1.4;
		color: var(--hint);
	}
	.now {
		color: var(--ok);
	}
	ul + .btn {
		margin: 0.25rem 0 0 -0.5rem;
	}
	.iconbtn {
		margin-right: -0.25rem;
	}
	/* So that the name of the phone in hand stays on one line beside it. */
	@media (max-width: 599px) {
		li {
			column-gap: 0.75rem;
		}
		.btn:not(.btn--quiet) {
			padding-inline: 0.875rem;
		}
		li .btn > :global(svg) {
			display: none;
		}
	}
</style>
