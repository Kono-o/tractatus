<script lang="ts">
	import Gauge from '@lucide/svelte/icons/gauge';
	import Pencil from '@lucide/svelte/icons/pencil';
	import Target from '@lucide/svelte/icons/target';
	import Trophy from '@lucide/svelte/icons/trophy';
	import TrendingDown from '@lucide/svelte/icons/trending-down';
	import TrendingUp from '@lucide/svelte/icons/trending-up';
	import Digits from './Digits.svelte';
	import GoalShelf from './GoalShelf.svelte';
	import Note from './Note.svelte';
	import { errorMessage } from '$lib/api/errors';
	import { count, today } from '$lib/format';
	import { swap } from '$lib/motion';
	import { social } from '$lib/stores/social.svelte';

	/** How the year is going against the number you set yourself. */
	let { books, year }: { books: { title: string; coverUrl: string | null }[]; year: number } = $props();
	const done = $derived(books.length);

	const goal = $derived(social.goals[year] ?? null);
	let editing = $state(false);
	let wanted = $state<number | null>(null);
	let busy = $state(false);
	let error = $state('');

	const pace = $derived.by(() => {
		if (!goal) return '';
		if (done >= goal) return done === goal ? 'You made it.' : `You made it, and ${count(done - goal, 'book')} over.`;
		const start = Date.UTC(year, 0, 1);
		const elapsed = (Date.parse(today()) - start) / (Date.UTC(year + 1, 0, 1) - start);
		const expected = Math.floor(goal * Math.max(0, Math.min(1, elapsed)));
		if (done > expected) return `${count(done - expected, 'book')} ahead of pace`;
		return done === expected ? 'Right on pace' : `${count(expected - done, 'book')} behind pace`;
	});

	const Sign = $derived(!goal ? Target : done >= goal ? Trophy : pace.includes('ahead') ? TrendingUp : pace.includes('behind') ? TrendingDown : Gauge);

	async function save(goal: number | null) {
		if (busy) return;
		busy = true;
		error = '';
		try {
			await social.setGoal(year, goal);
			editing = false;
		} catch (e) {
			error = errorMessage(e);
		} finally {
			busy = false;
		}
	}
</script>

{#if editing}
	<div in:swap>
		<form
			onsubmit={(e) => {
				e.preventDefault();
				if (wanted && !busy) void save(wanted);
			}}
		>
			<label>I mean to finish <input class="input" type="number" inputmode="numeric" min="1" max="1000" required disabled={busy} aria-label="Books this year" {@attach (node) => node.focus()} bind:value={wanted} /> books in {year}</label>
			<span>
				<button type="submit" class="btn btn--primary" disabled={busy}>Save</button>
				<button type="button" class="btn btn--quiet" disabled={busy} onclick={() => { error = ''; editing = false; }}>Cancel</button>
				{#if goal}<button type="button" class="btn btn--quiet" disabled={busy} onclick={() => save(null)}>Remove goal</button>{/if}
			</span>
		</form>
		<Note slim of={error} />
	</div>
{:else if goal}
	<div class="goal" in:swap>
		<p class="sum"><b><Digits of={done} /></b> of {count(goal, 'book')} in {year}</p>
		<button type="button" class="change" aria-label="Change reading goal" onclick={() => ((wanted = goal), (editing = true))}><Pencil size={13} />Change</button>
		<div class="line"><GoalShelf {books} {goal} /></div>
		<p class={['pace', { met: done >= goal, late: Sign === TrendingDown }]}><Sign size={15} />{pace}</p>
	</div>
{:else}
	<p class="none" in:swap><span>{done ? `${count(done, 'book')} finished in ${year} so far.` : `Nothing finished yet in ${year}.`}</span> <button type="button" class="btn" onclick={() => ((wanted = Math.min(1000, Math.max(12, done + 1))), (editing = true))}><Target size={15} />Set a goal</button></p>
{/if}

<style>
	p {
		color: var(--hint);
	}
	.goal {
		display: grid;
		grid-template-columns: 1fr auto;
		align-items: baseline;
	}
	.sum {
		font-size: 0.9375rem;
		color: var(--muted);
	}
	b {
		margin-right: 0.25rem;
		font: 330 3.25rem/1 var(--title);
		letter-spacing: -0.045em;
		font-variant-numeric: lining-nums;
		color: var(--ink);
	}
	.change {
		display: inline-flex;
		align-items: center;
		gap: 0.375rem;
		min-height: 2.75rem;
		font-size: 0.875rem;
		color: var(--hint);
		transition: color 0.2s;
	}
	.change:hover {
		color: var(--ink);
	}
	.line {
		grid-column: 1 / -1;
		margin-block: 0.875rem 0.625rem;
	}
	.pace {
		grid-column: 1 / -1;
		display: flex;
		align-items: center;
		gap: 0.4375rem;
		font-size: 0.875rem;
	}
	.pace :global(svg) {
		color: var(--sage);
	}
	.late :global(svg) {
		color: var(--hint);
	}
	.met {
		color: var(--ink);
	}
	.met :global(svg) {
		color: var(--lilac);
	}
	form {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		justify-content: space-between;
		gap: 0.75rem;
	}
	label {
		display: inline-flex;
		align-items: center;
		gap: 0.5rem;
	}
	.input {
		width: 5rem;
		text-align: center;
	}
	.none {
		display: flex;
		align-items: center;
		justify-content: space-between;
		gap: 1rem;
	}
</style>
