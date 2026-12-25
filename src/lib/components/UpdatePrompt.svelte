<script lang="ts">
	import { onMount } from 'svelte';
	import { errorMessage } from '$lib/api/errors';
	import { renderLead } from '$lib/markdown/lead';
	import { dismissUpdate, findUpdate, installUpdate, type Update } from '$lib/native/updater';
	import { unfold } from '$lib/motion';
	import Sheet from './Sheet.svelte';

	let update = $state<Update | null>(null);
	let progress = $state<number | null>(null);
	let error = $state('');

	onMount(async () => {
		update = await findUpdate();
	});

	async function install() {
		if (!update || progress !== null) return;
		progress = 0;
		error = '';
		try {
			await installUpdate(update, (fraction) => (progress = fraction));
			update = null;
		} catch (e) {
			error = errorMessage(e);
		} finally {
			progress = null;
		}
	}
</script>

{#if update}
	<Sheet title="Version {update.version} is out" onclose={() => progress === null && (update = null)}>
		{#if update.notes}<div class="notes">{@html renderLead(update.notes)}</div>{/if}
		{#if progress !== null}<progress value={progress} aria-label="Downloading"></progress>{/if}
		{#if error}<p class="alert" role="alert" transition:unfold>{error}</p>{/if}
		{#snippet footer()}
			<button type="button" class="btn btn--quiet" disabled={progress !== null} onclick={() => (dismissUpdate(update!.version), (update = null))}>Skip this one</button>
			<button type="button" class="btn btn--primary" disabled={progress !== null} onclick={install}>
				{progress === null ? 'Update' : `${Math.round(progress * 100)}%`}
			</button>
		{/snippet}
	</Sheet>
{/if}

<style>
	.notes {
		color: var(--muted);
	}
	progress {
		width: 100%;
		height: 6px;
		margin-top: 1rem;
		accent-color: var(--sage);
	}
</style>
