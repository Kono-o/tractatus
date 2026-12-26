<script lang="ts">
	import { KEYS } from '$lib/api/guides';
	import Guide from '$lib/components/docs/Guide.svelte';
</script>

<Guide
	title="Keys"
	about="A key lets a program in without your password. Each one can be taken back by itself."
	description="How to make a key for the Tractatus API, how to send it, and what it can and cannot do."
	topics={KEYS}
/>
