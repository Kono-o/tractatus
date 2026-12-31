<script lang="ts">
	import Eraser from '@lucide/svelte/icons/eraser';
	import { auth } from '$lib/api/auth.svelte';
	import { forgetTime } from '$lib/stores/clock';
	import { errorMessage } from '$lib/api/errors';
	import { setTimeCounting } from '$lib/api/mutations';
	import { social } from '$lib/stores/social.svelte';
	import { toasts } from '$lib/stores/toasts.svelte';
	import { buzz } from '$lib/touch';
	import Confirm from '../Confirm.svelte';
	import Note from '../Note.svelte';

	/** Whether the time spent here is counted at all, and a way to be rid of what was. */
	let { onerase }: { onerase: () => void } = $props();
	let error = $state('');
	let busy = $state(false);
	let erasing = $state(false);

	/** Seen at once, and put back if it could not be saved. */
	async function count(on: boolean) {
		if (busy) return;
		const reader = auth.userId;
		busy = true;
		error = '';
		const finish = social.changingPreference('countsTime');
		social.countsTime = on;
		buzz('tick');
		try {
			const result = await setTimeCounting(on);
			if (auth.userId !== reader) return;
			if (!result.ok) throw new Error(result.message);
		} catch (e) {
			if (auth.userId !== reader) return;
			social.countsTime = !on;
			error = errorMessage(e);
		} finally {
			finish();
			busy = false;
		}
	}
	async function erase() {
		const reader = auth.userId;
		const result = await setTimeCounting(social.countsTime, true);
		if (auth.userId !== reader) return;
		if (!result.ok) throw new Error(result.message);
		forgetTime();
		erasing = false;
		onerase();
		toasts.show('Deleted');
	}
</script>

<label class="line">
	<span>
		<b>Count time</b>
		<small>How long you read essays and write here, and which essays you finish. Only you see it.</small>
	</span>
	<input type="checkbox" role="switch" checked={social.countsTime} disabled={busy || !social.ready} onchange={(e) => count(e.currentTarget.checked)} />
</label>
<div class="line">
	<div>
		<h3>Delete counted time</h3>
		<p>Your diary and essays stay.</p>
		<Note of={error} top="0.75rem" />
	</div>
	<button type="button" class="btn" disabled={busy || !social.ready} onclick={() => (erasing = true)}><Eraser size={15} />Delete</button>
</div>

{#if erasing}
	<Confirm title="Delete counted time?" body="The time you spent here and the list of essays you finished will be gone from your stats, for every year." action="Delete" icon={Eraser} onconfirm={erase} onclose={() => (erasing = false)} />
{/if}

<style>
	.line {
		display: flex;
		align-items: center;
		justify-content: space-between;
		gap: 0.75rem 1.25rem;
	}
	.line > :first-child {
		flex: 1;
		min-width: 0;
	}
	label {
		cursor: pointer;
	}
	h3,
	b {
		display: block;
		font: 520 0.9375rem/1.35 var(--ui);
		letter-spacing: -0.005em;
	}
	p,
	small {
		display: block;
		margin-top: 0.125rem;
		font: 400 0.8125rem/1.4 var(--ui);
		color: var(--hint);
	}
</style>
