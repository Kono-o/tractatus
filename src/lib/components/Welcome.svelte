<script lang="ts">
	import Minus from '@lucide/svelte/icons/minus';
	import Plus from '@lucide/svelte/icons/plus';
	import Shuffle from '@lucide/svelte/icons/shuffle';
	import Upload from '@lucide/svelte/icons/upload';
	import { goto } from '$app/navigation';
	import { auth } from '$lib/api/auth.svelte';
	import { uploadAvatar } from '$lib/api/avatar';
	import { errorMessage } from '$lib/api/errors';
	import { saveAvatarSeed, saveProfile } from '$lib/api/mutations';
	import { getFeed } from '$lib/api/queries';
	import { publicRpc } from '$lib/api/rpc';
	import type { AuthorRef, Favorite } from '$lib/api/schema';
	import { uuid } from '$lib/id';
	import { MOODS, fromSeed, type Mood } from '$lib/light';
	import { swap, unfold } from '$lib/motion';
	import { resource } from '$lib/resource.svelte';
	import { modal } from '$lib/modal';
	import { dialogs } from '$lib/stores/dialogs.svelte';
	import { social } from '$lib/stores/social.svelte';
	import Avatar from './Avatar.svelte';
	import FavoritesPicker from './FavoritesPicker.svelte';
	import FollowButton from './FollowButton.svelte';
	import GoalLine from './GoalLine.svelte';
	import Light from './Light.svelte';
	import Marble from './Marble.svelte';
	import RecoveryCode from './RecoveryCode.svelte';
	import Skeleton from './Skeleton.svelte';

	/** The first few minutes of an account: a face, four books, a goal, company, and a way back in. */
	const year = new Date().getFullYear();
	// A goal for a year with days left in it is no goal.
	const STEPS = ['you', 'books', ...(new Date().getMonth() < 11 ? (['goal'] as const) : []), 'people', 'recovery'] as const;
	let at = $state(0);
	const step = $derived(STEPS[at]);

	let seed = $state(auth.profile?.avatarSeed || auth.userId || 'reader');
	let bio = $state('');
	const mood = $derived<Mood>({ you: fromSeed(seed), books: MOODS.books, goal: MOODS.diary, people: MOODS.people, recovery: MOODS.dawn }[step]);
	let favorites = $state<Favorite[]>([]);
	let goal = $state(12);
	let code = $state('');
	let shuffled = false;
	let busy = $state(false);
	let error = $state('');
	let picker = $state<HTMLInputElement>();
	const me = $derived({ avatarSeed: seed, avatarUrl: auth.profile?.avatarUrl ?? null });

	/** Whoever has written or read something lately. */
	const people = resource(
		() => auth.userId,
		async () => {
			const { items } = await getFeed(publicRpc(fetch), { limit: 40 });
			const seen = new Map<string, { person: AuthorRef; note: string }>();
			for (const item of items) {
				if (item.author.userId === auth.userId || seen.has(item.author.userId)) continue;
				seen.set(item.author.userId, { person: item.author, note: item.kind === 'essay' ? `Wrote “${item.title || 'Untitled'}”` : `Read ${item.title}` });
			}
			return [...seen.values()].slice(0, 6);
		}
	);

	function done() {
		dialogs.welcome = false;
		// Leaving early should not be how someone finds out there was no way back in.
		if (!code) dialogs.recovery = true;
	}

	/** Each step keeps what it asked for as you leave it, so stopping halfway loses nothing. */
	async function keep() {
		if (step === 'you' && shuffled && !me.avatarUrl) {
			const result = await saveAvatarSeed(seed);
			if (!result.ok) throw new Error(result.message);
			auth.patchProfile({ avatarSeed: result.avatarSeed });
			shuffled = false;
		}
		if ((step === 'you' && bio.trim()) || (step === 'books' && favorites.length)) {
			const result = await saveProfile({ bio, link: '', favorites });
			if (!result.ok) throw new Error(result.message);
		}
		if (step === 'goal') await social.setGoal(year, goal);
	}

	async function next(save: boolean) {
		if (busy) return;
		busy = true;
		error = '';
		try {
			if (save) await keep();
			if (at < STEPS.length - 1) at++;
			else {
				dialogs.welcome = false;
				if (!code) dialogs.recovery = true;
				else void goto('/');
			}
		} catch (e) {
			error = errorMessage(e);
		} finally {
			busy = false;
		}
	}

	async function upload(file: File | undefined) {
		if (!file || busy) return;
		busy = true;
		error = '';
		try {
			auth.patchProfile({ avatarUrl: await uploadAvatar(file) });
		} catch (e) {
			error = errorMessage(e);
		} finally {
			busy = false;
		}
	}

	const heading = (node: HTMLElement) => node.focus({ preventScroll: true });
</script>

<dialog
	{@attach modal(() => done())}
	aria-label="Welcome"
	oncancel={(e) => {
		if (e.target !== e.currentTarget) return;
		e.preventDefault();
		done();
	}}
>
	<div class="page" out:swap|global={{ duration: 280, y: 0 }}>
		<div class="paper" aria-hidden="true">
			{#key seed}<div in:swap={{ duration: 700, y: 0 }}><Marble {seed} ratio={2} detail={64} /></div>{/key}
		</div>
		<Light lit={{ mood, strength: 0.8 }} from="bottom" {busy} />
		<div class="side">
			<div class="steps" role="img" aria-label="Step {at + 1} of {STEPS.length}">{#each STEPS as name, i (name)}<i class={{ on: i <= at }}></i>{/each}</div>
			{#key step}
				<div class="step" in:swap={{ duration: 420, y: 14 }}>
					{#if step === 'you'}
						<h2 tabindex="-1" {@attach heading}>Welcome{auth.username ? `, ${auth.username}` : ''}</h2>
						<p>This paper is yours. It was marbled for you, like the endpapers of an old book, and stands in for your picture.</p>
						<div class="face">
							{#key seed}<span in:swap={{ duration: 400, y: 0 }}><Avatar of={me} size={92} eager /></span>{/key}
							<div>
								<input bind:this={picker} type="file" accept="image/*" hidden onchange={(e) => (upload(e.currentTarget.files?.[0]), (e.currentTarget.value = ''))} />
								<button type="button" class="btn shuffle" onclick={() => ((seed = uuid()), (shuffled = true))}><Shuffle size={16} />Another paper</button>
								<button type="button" class="btn btn--quiet" disabled={busy} onclick={() => picker?.click()}><Upload size={16} />Use a photo</button>
							</div>
						</div>
						<label class="field">
							<span>A line about you</span>
							<textarea class="input" rows="2" maxlength="300" placeholder="Reads slowly. Writes about whales." bind:value={bio}></textarea>
						</label>
					{:else if step === 'books'}
						<h2 tabindex="-1" {@attach heading}>Four books you love</h2>
						<p>They sit at the top of your profile and say more than a biography would.</p>
						<div class="books"><FavoritesPicker bind:value={favorites} /></div>
					{:else if step === 'goal'}
						<h2 tabindex="-1" {@attach heading}>A goal for {year}</h2>
						<p>How many books would make it a good year? You can change your mind whenever you like.</p>
						<div class="goal">
							<button type="button" class="btn" aria-label="One fewer" disabled={goal <= 1} onclick={() => goal--}><Minus size={18} /></button>
							<label><input type="number" inputmode="numeric" min="1" max="1000" aria-label="Books this year" bind:value={goal} /><span>{goal === 1 ? 'book' : 'books'}</span></label>
							<button type="button" class="btn" aria-label="One more" disabled={goal >= 1000} onclick={() => goal++}><Plus size={18} /></button>
						</div>
						<GoalLine done={0} goal={Math.max(1, goal || 1)} />
					{:else if step === 'people'}
						<h2 tabindex="-1" {@attach heading}>Some company</h2>
						<p>Follow a few readers, and what they write and finish gathers in your feed.</p>
						{#if people.data}
							<ul>
								{#each people.data as { person, note }, i (person.userId)}
									<li class="arrive" style:--i={i}><Avatar of={person} size={44} /><span><b>{person.username}</b><small>{note}</small></span><FollowButton {person} /></li>
								{:else}<li>You are among the first here.</li>{/each}
							</ul>
						{:else if people.error}<p class="help">{people.error}</p>
						{:else}<Skeleton kind="people" rows={4} />{/if}
					{:else}
						<h2 tabindex="-1" {@attach heading}>A way back in</h2>
						<RecoveryCode bind:code />
					{/if}
					{#if error}<p class="alert" role="alert" transition:unfold>{error}</p>{/if}
				</div>
			{/key}
			<footer>
				{#if at}<button type="button" class="btn btn--quiet" onclick={() => (at--, (error = ''))}>Back</button>
				{:else}<button type="button" class="btn btn--quiet" onclick={done}>Skip setup</button>{/if}
				{#if error && at < STEPS.length - 1}<button type="button" class="btn btn--quiet" onclick={() => next(false)}>Skip this step</button>{/if}
				<button type="button" class="btn btn--primary" disabled={busy} onclick={() => next(true)}>{at < STEPS.length - 1 ? 'Continue' : code ? 'Start reading' : 'Finish'}</button>
			</footer>
		</div>
	</div>
</dialog>

<style>
	dialog {
		position: fixed;
		inset: 0;
		width: 100%;
		height: 100%;
		max-width: none;
		max-height: none;
		background: none;
		color: var(--ink);
		overflow: hidden;
	}
	.page {
		position: relative;
		isolation: isolate;
		display: grid;
		grid-template-rows: clamp(5.5rem, 19vh, 11rem) minmax(0, 1fr);
		height: 100%;
		background: var(--bg);
		animation: fade-in 0.5s;
	}
	.paper {
		position: relative;
		overflow: hidden;
	}
	.paper div {
		position: absolute;
		inset: 0;
	}
	.side {
		display: grid;
		grid-template-rows: auto minmax(0, 1fr) auto;
		width: 100%;
		max-width: 34rem;
		margin-inline: auto;
	}
	.steps {
		display: flex;
		gap: 0.375rem;
		padding: 1.25rem var(--pad) 0;
	}
	.steps i {
		flex: 1;
		max-width: 3rem;
		height: 3px;
		border-radius: 99px;
		background: var(--raised);
		transition: background-color 0.5s;
	}
	.steps .on {
		background: var(--accent);
	}
	.step {
		display: grid;
		align-content: start;
		gap: 1.25rem;
		overflow-y: auto;
		overscroll-behavior: contain;
		padding: clamp(1.25rem, 4vh, 2.75rem) var(--pad) 1.5rem;
	}
	h2 {
		margin-bottom: -0.5rem;
		font-size: clamp(2rem, 1.6rem + 2vw, 2.75rem);
		font-weight: 380;
		line-height: 1.05;
		letter-spacing: -0.028em;
		outline: none;
		overflow-wrap: anywhere;
	}
	p:not(.alert) {
		color: var(--muted);
	}
	.face {
		display: flex;
		align-items: center;
		gap: 1.25rem;
	}
	.face > div {
		display: flex;
		flex-wrap: wrap;
		gap: 0.375rem;
	}
	.shuffle:active :global(svg) {
		transform: rotate(180deg);
	}
	.books {
		padding-top: 0.75rem;
	}
	.goal {
		display: flex;
		align-items: center;
		justify-content: space-between;
	}
	.goal .btn {
		width: 3.25rem;
		height: 3.25rem;
		padding: 0;
	}
	.goal label {
		display: grid;
		justify-items: center;
		color: var(--hint);
	}
	.goal input {
		width: 12rem;
		font: 330 6rem/1 var(--title) !important;
		letter-spacing: -0.05em;
		font-variant-numeric: lining-nums;
		text-align: center;
		color: var(--ink);
		appearance: textfield;
		outline: none;
	}
	.goal input::-webkit-inner-spin-button {
		display: none;
	}
	li {
		display: flex;
		align-items: center;
		gap: 0.875rem;
		padding-block: 0.6875rem;
	}
	li + li {
		border-top: 1px solid var(--rule);
	}
	li > span {
		flex: 1;
		min-width: 0;
	}
	b,
	small {
		display: block;
		overflow: hidden;
		text-overflow: ellipsis;
		white-space: nowrap;
	}
	b {
		font: 440 1.125rem/1.3 var(--title);
	}
	small {
		font-size: 0.875rem;
		color: var(--hint);
	}
	footer {
		display: flex;
		justify-content: space-between;
		gap: 0.5rem;
		padding: 0.875rem var(--pad) calc(1rem + var(--safe-bottom));
	}
	footer .btn--quiet {
		margin-left: -1rem;
	}
	footer .btn--primary {
		min-width: 8rem;
	}
	@media (min-width: 900px) {
		.page {
			grid-template: minmax(0, 1fr) / minmax(0, 5fr) minmax(0, 6fr);
		}
		.side {
			grid-template-rows: auto auto auto;
			align-content: center;
			max-width: 32rem;
		}
		.step {
			min-height: 26rem;
			max-height: calc(100dvh - 10rem);
			scrollbar-width: none;
		}
	}
</style>
