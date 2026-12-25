<script lang="ts">
	import GoalDial from './GoalDial.svelte';
	import { errorMessage } from '$lib/api/errors';
	import { count } from '$lib/format';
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
	<form
		onsubmit={(e) => {
			e.preventDefault();
			if (wanted && !busy) void save(wanted);
		}}
	>
		<label>I mean to finish <input class="input" type="number" inputmode="numeric" min="1" max="1000" required aria-label="Books this year" {@attach (node) => node.focus()} bind:value={wanted} /> books</label>
		<button type="submit" class="btn btn--primary" disabled={busy}>Save</button>
		{#if goal}<button type="button" class="btn btn--quiet" disabled={busy} onclick={() => save(null)}>Remove goal</button>{/if}
		<button type="button" class="btn btn--quiet" onclick={() => (editing = false)}>Cancel</button>
	</form>
	{#if error}<p class="help help--error" role="alert">{error}</p>{/if}
{:else if goal}
	<div class="goal">
		<GoalDial {done} {goal} />
		<div>
			<p><b>{done}</b> of {count(goal, 'book')}</p>
			<p class="pace">{pace}</p>
		</div>
		<button type="button" class="btn btn--quiet" aria-label="Change reading goal" onclick={() => ((wanted = goal), (editing = true))}>Change</button>
	</div>
{:else}
	<p class="none">{done ? `${count(done, 'book')} so far.` : 'Nothing finished yet.'} <button type="button" class="link" onclick={() => ((wanted = Math.max(12, done + 1)), (editing = true))}>Set a goal for the year</button></p>
{/if}

<style>
	.goal,
	form,
	.none {
		padding-top: 1rem;
	}
	p {
		color: var(--hint);
	}
	b {
		margin-right: 0.125rem;
		font: 400 1.625rem/1.2 var(--dm);
		color: var(--ink);
	}
	.goal {
		display: flex;
		align-items: center;
		gap: clamp(0.5rem, 2vw, 1rem);
	}
	.goal button { margin-left: auto; padding-inline: 0.375rem; }
	.goal p:first-child { color: var(--muted); }
	.pace {
		font-size: 0.75rem;
	}
	form {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		gap: 0.5rem;
	}
	form label {
		display: inline-flex;
		align-items: center;
		gap: 0.5rem;
	}
	form .input {
		width: 4.5rem;
	}
	.none button {
		color: var(--muted);
	}
</style>
