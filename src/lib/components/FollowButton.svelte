<script lang="ts">
	import Check from '@lucide/svelte/icons/check';
	import UserPlus from '@lucide/svelte/icons/user-plus';
	import { auth } from '$lib/api/auth.svelte';
	import { dialogs } from '$lib/stores/dialogs.svelte';
	import { social } from '$lib/stores/social.svelte';
	import { swap } from '$lib/motion';
	import { buzz } from '$lib/touch';

	let { person, onchange }: { person: { userId: string; username: string }; onchange?: (followers: number) => void } = $props();
	const on = $derived(social.follows(person.userId));
	/** Pressed just now, rather than followed all along. */
	let fresh = $state(false);

	async function toggle() {
		if (!dialogs.requireSignIn(auth.signedIn, `Sign in to follow @${person.username}.`)) return;
		buzz(on ? 'tick' : 'tap');
		fresh = !on;
		const followers = await social.setFollow(person, !on);
		if (followers !== null) onchange?.(followers);
	}
</script>

{#if auth.userId !== person.userId && !social.blocks(person.userId)}
	<button type="button" class={['btn', { 'btn--primary': !on, fresh: fresh && on }]} aria-pressed={on} aria-label="{on ? 'Following' : 'Follow'} {person.username}" onclick={toggle}>
		{#key on}<span in:swap={{ duration: 240, y: 8 }}>{#if on}<Check size={15} strokeWidth={2.25} />Following{:else}<UserPlus size={15} />Follow{/if}</span>{/key}
	</button>
{/if}

<style>
	button {
		position: relative;
		min-width: 7.125rem;
	}
	span {
		display: inline-flex;
		align-items: center;
		gap: 0.375rem;
	}
	[aria-pressed='true'] span :global(svg) {
		color: var(--rose);
	}
	/* One soft ring goes out from it. */
	@media (prefers-reduced-motion: no-preference) {
		.fresh::after {
			content: '';
			position: absolute;
			inset: 0;
			border-radius: inherit;
			box-shadow: 0 0 0 1.5px var(--rose), 0 0 22px 2px color-mix(in srgb, var(--rose) 60%, transparent);
			pointer-events: none;
			animation: ring 0.8s var(--ease) both;
		}
		.fresh span :global(svg) {
			stroke-dasharray: 24;
			animation: draw 0.4s 0.1s ease-out backwards;
		}
	}
	@keyframes ring {
		from { opacity: 0.9; }
		to { scale: 1.16 1.45; opacity: 0; }
	}
	@keyframes draw {
		from { stroke-dashoffset: 24; }
	}
</style>
