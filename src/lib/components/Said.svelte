<script lang="ts">
	import { bits } from '$lib/refs';

	/** What somebody wrote, with the names and links in it to follow. Line breaks are kept. */
	let { text }: { text: string } = $props();
</script>

{#each bits(text) as { text: words, href, out }, i (i)}{#if href}<a class="link" {href} {...out ? { target: '_blank', rel: 'noopener noreferrer nofollow ugc' } : {}}>{words}</a>{:else}{words}{/if}{/each}
