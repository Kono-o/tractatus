<script lang="ts">
	import { copyText } from '$lib/clipboard';
	import type { Ref } from '$lib/api/schema';
	import Link2 from '@lucide/svelte/icons/link-2';
	import { auth } from '$lib/api/auth.svelte';
	import { refHref } from '$lib/refs';
	import { siteOrigin } from '$lib/site';
	import { toasts } from '$lib/stores/toasts.svelte';
	import { dialogs } from '$lib/stores/dialogs.svelte';
	import SendTo from './SendTo.svelte';
	import Sent from './Sent.svelte';
	import Sheet from './Sheet.svelte';

	/** Sends one thing, or a passage of it, to other readers. */
	let { of }: { of: Ref } = $props();
	const close = () => (dialogs.send = null);
	const href = $derived(refHref(of));
	const copy = () => copyText(new URL(href!, siteOrigin()).href).then(() => (close(), toasts.copied('Link copied', 'link')), () => toasts.error('Could not copy.'));
</script>

<Sheet title="Send" onclose={close}>
	<div class="what"><Sent {of} /></div>
	{#if auth.signedIn}<SendTo what={() => of} ondone={close} open />{/if}
	{#if href}<button type="button" class="btn btn--block" onclick={copy}><Link2 size={16} />Copy link</button>{/if}
</Sheet>

<style>
	.what {
		width: min(18rem, 100%);
		margin: 0 auto 1rem;
		pointer-events: none;
	}
	.btn {
		margin-top: 0.75rem;
	}
</style>
