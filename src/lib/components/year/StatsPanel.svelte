<script lang="ts">
	import ChartNoAxesColumn from '@lucide/svelte/icons/chart-no-axes-column';
	import Eraser from '@lucide/svelte/icons/eraser';
	import { auth } from '$lib/api/auth.svelte';
	import { errorMessage } from '$lib/api/errors';
	import { setTimeCounting } from '$lib/api/mutations';
	import { myYear } from '$lib/api/queries';
	import { unfold } from '$lib/motion';
	import { resource } from '$lib/resource.svelte';
	import { social } from '$lib/stores/social.svelte';
	import { toasts } from '$lib/stores/toasts.svelte';
	import { buzz } from '$lib/touch';
	import { figuresOf, isEmpty } from '$lib/year';
	import Confirm from '../Confirm.svelte';
	import Note from '../Note.svelte';
	import Play from './Play.svelte';

	/** The year so far in the settings, and whether time is counted at all. */
	const year = new Date().getFullYear();
	const read = resource(() => auth.userId && `${auth.userId} ${year}`, () => myYear(year), 'year ');
	const y = $derived(read.data);
	let error = $state('');
	let busy = $state(false);
	let erasing = $state(false);

	/** Seen at once, and put back if it could not be saved. */
	async function count(on: boolean) {
		if (busy) return;
		busy = true;
		error = '';
		social.countsTime = on;
		buzz('tick');
		try {
			const result = await setTimeCounting(on);
			if (!result.ok) throw new Error(result.message);
		} catch (e) {
			social.countsTime = !on;
			error = errorMessage(e);
		} finally {
			busy = false;
		}
	}
	async function erase() {
		const result = await setTimeCounting(social.countsTime, true);
		if (!result.ok) throw new Error(result.message);
		erasing = false;
		read.reload();
		toasts.show('Deleted');
	}
</script>

{#if y && !isEmpty(y)}
	<div transition:unfold><Play {year} reader={y.reader} /></div>
{/if}
<div class="line sums">
	{#if y && !isEmpty(y)}
		<dl>{#each figuresOf(y).slice(0, 3) as [value, label] (label)}<div><dd>{value}</dd><dt>{label}</dt></div>{/each}</dl>
	{:else}
		<p>{read.error || (y ? `Nothing in ${year} yet. Finish a book or publish an essay, and it is counted.` : 'Counting…')}</p>
	{/if}
	<a class="btn" href="/stats"><ChartNoAxesColumn size={15} />All stats</a>
</div>
<label class="line">
	<span>
		<b>Count time</b>
		<small>How long you read essays and write here, and which essays you finish. Only you see it.</small>
	</span>
	<input type="checkbox" role="switch" checked={social.countsTime} disabled={!social.ready} onchange={(e) => count(e.currentTarget.checked)} />
</label>
<div class="line">
	<div>
		<h3>Delete counted time</h3>
		<p>Your diary and essays stay.</p>
		<Note of={error} top="0.75rem" />
	</div>
	<button type="button" class="btn" onclick={() => (erasing = true)}><Eraser size={15} />Delete</button>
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
	.sums {
		flex-wrap: wrap;
	}
	.sums > :first-child {
		flex: 1 1 13rem;
	}
	@media (max-width: 479px) {
		.sums .btn {
			flex: 1 1 100%;
		}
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
	dl {
		display: flex;
		flex-wrap: wrap;
		gap: 0.5rem clamp(1.25rem, 6vw, 1.75rem);
		margin: 0;
	}
	dl div {
		display: grid;
	}
	dd {
		margin: 0;
		font: 430 1.5rem/1.1 var(--title);
		font-variant-numeric: lining-nums tabular-nums;
		letter-spacing: -0.02em;
	}
	dt {
		font: 400 0.8125rem/1.35 var(--ui);
		color: var(--muted);
	}
</style>
