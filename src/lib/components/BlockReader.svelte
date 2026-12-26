<script lang="ts">
	import Ban from '@lucide/svelte/icons/ban';
	import type { AuthorRef } from '$lib/api/schema';
	import { dialogs } from '$lib/stores/dialogs.svelte';
	import { social } from '$lib/stores/social.svelte';
	import Confirm from './Confirm.svelte';

	let { person }: { person: AuthorRef } = $props();
</script>

<Confirm
	title="Block @{person.username}?"
	body="You will not see what they write, and neither of you can follow, like or comment on the other. They are not told. Your profile stays public."
	action="Block"
	icon={Ban}
	onconfirm={() => social.setBlock(person, true)}
	onclose={() => (dialogs.block = null)}
/>
