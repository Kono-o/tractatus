<script lang="ts">
	/** A line of text with `code` and [links](/where) in it, which is all the documentation needs. */
	let { text }: { text: string } = $props();
	const pieces = $derived(
		text.split(/(`[^`]+`|\[[^\]]+\]\([^)]+\))/).map((piece) => {
			const link = /^\[(.+)\]\((.+)\)$/.exec(piece);
			return link ? { link: link[2], text: link[1] } : /^`.+`$/.test(piece) ? { code: true, text: piece.slice(1, -1) } : { text: piece };
		})
	);
</script>

{#each pieces as { text, code, link }, i (i)}{#if link}<a class="link" href={link}>{text}</a>{:else if code}<code>{text}</code>{:else}{text}{/if}{/each}

<style>
	code {
		padding: 0.0625rem 0.3125rem;
		border-radius: 0.375rem;
		background: var(--btn);
		font: 0.875em/1.5 var(--mono);
		color: var(--ink);
		overflow-wrap: anywhere;
	}
</style>
