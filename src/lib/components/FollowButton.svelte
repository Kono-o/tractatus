<script lang="ts">
	import { auth } from '$lib/api/auth.svelte';
	import { dialogs } from '$lib/stores/dialogs.svelte';
	import { social } from '$lib/stores/social.svelte';

	let { person, onchange }: { person: { userId: string; username: string }; onchange?: (followers: number) => void } = $props();
	const on = $derived(social.follows(person.userId));

	async function toggle() {
		if (!dialogs.requireSignIn(auth.signedIn, `Sign in to follow @${person.username}.`)) return;
		const followers = await social.setFollow(person, !on);
		if (followers !== null) onchange?.(followers);
	}
</script>

{#if auth.userId !== person.userId && !social.blocks(person.userId)}
	<button type="button" class={['btn', { 'btn--primary': !on }]} aria-pressed={on} aria-label="{on ? 'Following' : 'Follow'} {person.username}" onclick={toggle}>{on ? 'Following' : 'Follow'}</button>
{/if}

<style>
	button {
		min-width: 5.75rem;
	}
</style>
