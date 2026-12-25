<script lang="ts">
	import GoalLine from './GoalLine.svelte';
	import { errorMessage } from '$lib/api/errors';
	import { count } from '$lib/format';
	import { swap, unfold } from '$lib/motion';
	import { social } from '$lib/stores/social.svelte';

	/** How the year is going against the number you set yourself. */
	let { done, year }: { done: number; year: number } = $props();

	const goal = $derived(social.goals[year] ?? null);
	let editing = $state(false);
	let wanted = $state<number | null>(null);
	let busy = $state(false);
	let error = $state('');

	const pace = $derived.by(() => {
		if (!goal) return '';
		if (done >= goal) return done === goal ? 'You made it.' : `You made it, and ${count(done - goal, 'book')} over.`;
		const start = Date.UTC(year, 0, 1);
		const expected = Math.floor((goal * (Date.now() - start)) / (Date.UTC(year + 1, 0, 1) - start));
		if (done > expected) return `${count(done - expected, 'book')} ahead of pace`;
		return done === expected ? 'Right on pace' : `${count(expected - done, 'book')} behind pace`;
	});

	async function save(goal: number | null) {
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
			<label>I mean to finish <input class="input" type="number" inputmode="numeric" min="1" max="1000" required aria-label="Books this year" {@attach (node) => node.focus()} bind:value={wanted} /> books in {year}</label>
			<span>
				<button type="submit" class="btn btn--primary" disabled={busy}>Save</button>
				<button type="button" class="btn btn--quiet" onclick={() => (editing = false)}>Cancel</button>
				{#if goal}<button type="button" class="btn btn--quiet" disabled={busy} onclick={() => save(null)}>Remove goal</button>{/if}
			</span>
		</form>
		{#if error}<p class="help help--error" role="alert" transition:unfold>{error}</p>{/if}
	</div>
{:else if goal}
	<div class="goal" in:swap>
		<p class="sum"><b>{done}</b> of {count(goal, 'book')} in {year}</p>
		<button type="button" class="change" aria-label="Change reading goal" onclick={() => ((wanted = goal), (editing = true))}>Change</button>
		<div class="line"><GoalLine {done} {goal} /></div>
		<p class="pace">{pace}</p>
	</div>
{:else}
	<p class="none" in:swap><span>{done ? `${count(done, 'book')} finished in ${year} so far.` : `Nothing finished yet in ${year}.`}</span> <button type="button" class="btn" onclick={() => ((wanted = Math.max(12, done + 1)), (editing = true))}>Set a goal</button></p>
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
		font-size: 0.875rem;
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
