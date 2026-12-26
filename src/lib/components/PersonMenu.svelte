<script lang="ts">
	import Ban from '@lucide/svelte/icons/ban';
	import Flag from '@lucide/svelte/icons/flag';
	import { auth } from '$lib/api/auth.svelte';
	import { errorMessage } from '$lib/api/errors';
	import type { AuthorRef, ReportKind } from '$lib/api/schema';
	import { dialogs } from '$lib/stores/dialogs.svelte';
	import { social } from '$lib/stores/social.svelte';
	import { toasts } from '$lib/stores/toasts.svelte';
	import Menu from './Menu.svelte';

	/** Report this, or block whoever wrote it. Nothing to show on your own work. */
	let { person, kind, id, what, size }: { person: AuthorRef; kind: ReportKind; id: string; what: string; size?: number } = $props();
	const blocked = $derived(social.blocks(person.userId));

	function report() {
		if (dialogs.requireSignIn(auth.signedIn, 'Sign in to report something.')) dialogs.report = { kind, id, what };
	}
	function block() {
		if (!dialogs.requireSignIn(auth.signedIn, 'Sign in to block a reader.')) return;
		if (blocked) social.setBlock(person, false).catch((e) => toasts.error(errorMessage(e)));
		else dialogs.block = person;
	}
</script>

{#if auth.userId !== person.userId}
	<Menu label="More about {what}" {size}>
		<button type="button" onclick={report}><Flag size={15} />Report</button>
		<button type="button" class={{ danger: !blocked }} onclick={block}><Ban size={15} />{blocked ? 'Unblock' : 'Block'} @{person.username}</button>
	</Menu>
{/if}
