<script lang="ts">
	import Minus from '@lucide/svelte/icons/minus';
	import Plus from '@lucide/svelte/icons/plus';
	import Shuffle from '@lucide/svelte/icons/shuffle';
	import Search from '@lucide/svelte/icons/search';
	import Upload from '@lucide/svelte/icons/upload';
	import { tick } from 'svelte';
	import { goto } from '$app/navigation';
	import { auth } from '$lib/api/auth.svelte';
	import { uploadAvatar } from '$lib/api/avatar';
	import { errorMessage } from '$lib/api/errors';
	import { saveAvatarSeed, saveProfile } from '$lib/api/mutations';
	import { getFeed } from '$lib/api/queries';
	import { coverUrl } from '$lib/api/books';
	import famous from '$lib/famous.json';
	import { publicRpc } from '$lib/api/rpc';
	import type { AuthorRef, Favorite } from '$lib/api/schema';
	import { cubicInOut } from 'svelte/easing';
	import { prefersReducedMotion } from 'svelte/motion';
	import { uuid } from '$lib/id';
	import { buzz } from '$lib/touch';
	import { MOODS, fromDye, fromSeed, type Mood } from '$lib/light';
	import { pick, setDown } from '$lib/journey';
	import { come, glide } from '$lib/motion';
	import { resource } from '$lib/resource.svelte';
	import { timeForGoal } from '$lib/unfinished';
	import { modal } from '$lib/modal';
	import { dialogs, type Step } from '$lib/stores/dialogs.svelte';
	import { dyeOf } from '$lib/stores/dyes.svelte';
	import { social } from '$lib/stores/social.svelte';
	import { light } from '$lib/stores/light.svelte';
	import Avatar from './Avatar.svelte';
	import BookPicker from './BookPicker.svelte';
	import Cover from './Cover.svelte';
	import FollowButton from './FollowButton.svelte';
	import Gathering from './Gathering.svelte';
	import Light from './Light.svelte';
	import Note from './Note.svelte';
	import RecoveryCode from './RecoveryCode.svelte';
	import Sheet from './Sheet.svelte';
	import Skeleton from './Skeleton.svelte';
	import Words from './Words.svelte';

	/**
	 * The first few minutes of an account: a face, four books, a goal, company, and a way back in. The
	 * words are on this side, and what they ask for gathers in the picture beside them. Whoever left
	 * something out is asked for just that when they sign in again.
	 */
	const owner = auth.userId;
	const welcome = dialogs.welcome;
	const active = () => !!owner && auth.userId === owner && dialogs.welcome === welcome;
	const back = dialogs.welcome === 'new' ? null : dialogs.welcome;
	const year = new Date().getFullYear();
	const STEPS: Step[] = back?.steps ?? ['you', 'books', ...(timeForGoal() ? (['goal'] as const) : []), 'people', 'recovery'];
	let scene = $state<Gathering>();
	/** The picture has opened, and there is something to say. */
	let ready = $state(false);
	let at = $state(0);
	/** Which way it was turned last: on, or back. */
	let way = $state(1);
	function turn(to: number) {
		way = to > at ? 1 : -1;
		error = '';
		at = to;
	}
	const step = $derived(STEPS[at]);

	let seed = $state(auth.profile?.avatarSeed || auth.userId || 'reader');
	let bio = $state(back?.bio ?? '');
	const dye = $derived(dyeOf(auth.profile?.avatarUrl));
	const mood = $derived<Mood>({ you: dye ? fromDye(dye) : fromSeed(seed), books: MOODS.books, goal: MOODS.diary, people: MOODS.people, recovery: MOODS.dawn }[step]);
	let favorites = $state<Favorite[]>(back?.favorites ?? []);
	let goal = $state(12);
	let code = $state('');
	let shuffled = false;
	/** How often, since the arrows on the button go round once for each. */
	let turns = $state(0);
	let busy = $state(false);
	let error = $state('');
	let picker = $state<HTMLInputElement>();
	let finding = $state(false);
	const me = $derived({ avatarSeed: seed, avatarUrl: auth.profile?.avatarUrl ?? null });

	/** Papers that were theirs a moment ago. The next one is not always better. */
	let past = $state<string[]>([]);
	function wear(next: string) {
		past = [seed, ...past.filter((one) => one !== next)].slice(0, 5);
		seed = next;
		shuffled = true;
		turns++;
		buzz('tick');
		scene?.stir();
	}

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
	const readers = $derived((people.data ?? []).map(({ person }) => ({ person, followed: social.follows(person.userId) })));
	const followed = $derived(readers.filter((one) => one.followed).length);
	let before = 0;
	$effect(() => {
		if (followed > before && step === 'people') scene?.stir();
		before = followed;
	});
	$effect(() => {
		if (code) scene?.stir(), buzz('done');
	});

	/** Books most have heard of, in another order each time, as a few are quicker to point at than to look up. */
	const offered = (famous as [string, string, string, number][])
		.map(([bookId, title, bookAuthor, cover]) => ({ luck: Math.random(), book: { bookId, title, bookAuthor, coverUrl: coverUrl(cover) } satisfies Favorite }))
		.sort((a, b) => a.luck - b.luck)
		.map(({ book }) => book);
	async function choose(event: MouseEvent, book: Favorite) {
		if (favorites.some(({ bookId }) => bookId === book.bookId)) return void (favorites = favorites.filter(({ bookId }) => bookId !== book.bookId));
		if (favorites.length >= 4) return;
		const carried = pick((event.currentTarget as Element).querySelector<HTMLElement>('span.cover'));
		favorites = [...favorites, book];
		buzz('tick');
		await tick();
		if (carried) setDown(carried, () => scene?.landing());
		scene?.stir();
	}
	function found(book: Favorite) {
		if (!favorites.some(item => item.bookId === book.bookId)) favorites = [...favorites, book].slice(0, 4);
		finding = false;
		scene?.stir();
	}

	/** What the goal comes to, for whoever cannot tell whether twelve is many. */
	const pace = $derived.by(() => {
		const left = Math.ceil((new Date(year + 1, 0, 1).getTime() - Date.now()) / 86_400_000);
		const days = left / Math.max(1, goal || 1);
		return Math.abs(days - 7) < 1 ? 'One a week from here on.' : days >= 12 ? `One every ${Math.round(days / 7) === 1 ? 'week' : `${Math.round(days / 7)} weeks`} from here on.`
			: days >= 1.5 ? `One every ${Math.round(days)} days from here on.` : 'More than one every other day. Short ones count.';
	});
	let figure = $state<HTMLInputElement>();
	function count(by: number) {
		goal = Math.min(1000, Math.max(1, (goal || 1) + by));
		buzz('tick');
		if (!prefersReducedMotion.current) figure?.animate([{ opacity: 0.2, transform: `translateY(${by * 0.22}em)` }, { opacity: 1, transform: 'none' }], { duration: 300, easing: 'cubic-bezier(0.22, 1, 0.36, 1)' });
	}

	/** Kept down, it goes on counting, faster the longer it is held. */
	function held(by: number) {
		return (button: HTMLButtonElement) => {
			let timer: ReturnType<typeof setTimeout> | undefined;
			let ran = false;
			const stop = () => clearTimeout(timer);
			const again = (wait: number) => {
				ran = true;
				// One that can go no further never hears that it was let go.
				if (button.disabled) return;
				count(by);
				timer = setTimeout(() => again(Math.max(45, wait * 0.88)), wait);
			};
			const press = (e: PointerEvent) => {
				if (e.button) return;
				stop();
				ran = false;
				timer = setTimeout(() => again(170), 420);
			};
			const click = () => (ran ? (ran = false) : count(by));
			const events = [['pointerdown', press], ['pointerup', stop], ['pointerleave', stop], ['pointercancel', stop], ['click', click]] as [string, EventListener][];
			for (const [name, run] of events) button.addEventListener(name, run);
			return () => {
				stop();
				for (const [name, run] of events) button.removeEventListener(name, run);
			};
		};
	}
	const GOALS = [6, 12, 24, 52];

	function done() {
		if (!active()) return;
		light.swell();
		dialogs.welcome = null;
		// Leaving early should not be how someone finds out there was no way back in.
		if (!code && !back) dialogs.recovery = true;
	}

	/** Each step keeps what it asked for as you leave it, so stopping halfway loses nothing. */
	async function keep() {
		if (step === 'you' && shuffled) {
			const result = await saveAvatarSeed(seed);
			if (!active()) return;
			if (!result.ok) throw new Error(result.message);
			auth.patchProfile({ avatarSeed: result.avatarSeed });
			shuffled = false;
		}
		if ((step === 'you' && bio.trim()) || (step === 'books' && favorites.length)) {
			const result = await saveProfile({ bio, link: back?.link ?? '', favorites });
			if (!result.ok) throw new Error(result.message);
		}
		if (step === 'goal') {
			if (!Number.isInteger(goal) || goal < 1 || goal > 1000) throw new Error('Choose a whole number from 1 to 1,000.');
			await social.setGoal(year, goal);
		}
	}

	async function next(save: boolean) {
		if (busy) return;
		busy = true;
		error = '';
		try {
			if (!active()) return;
			if (save) await keep();
			if (!active()) return;
			if (at < STEPS.length - 1) turn(at + 1);
			else {
				if (code) await scene?.leave();
				if (!active()) return;
				done();
				if (code && !back) void goto('/');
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
			const avatarUrl = await uploadAvatar(file, active);
			if (active()) auth.patchProfile({ avatarUrl });
		} catch (e) {
			error = errorMessage(e);
		} finally {
			busy = false;
		}
	}

	const calm = (n: number) => (prefersReducedMotion.current ? 0 : n);
	/** All of it is taken up like a sheet of paper, and there is the app. */
	const lift = (_: Element) => ({ duration: calm(520), easing: cubicInOut, css: (t: number, u: number) => `opacity:${Math.min(1, t * 1.6)};transform:translateY(${u * -9}%) scale(${1 + u * 0.05})` });
	const heading = (node: HTMLElement) => node.focus({ preventScroll: true });
	let turnedOnce = false;
	/** What is on a step comes in one thing after the other, from the side it was turned to. The heading says itself. */
	const enter = (node: HTMLElement) => {
		const from = turnedOnce ? { x: 48 * way } : { y: 26 };
		turnedOnce = true;
		queueMicrotask(() => come(node, { ...from, gap: 60, delay: 160, duration: 620, but: 'h2' }));
	};
</script>

<dialog
	class="whole"
	{@attach modal(() => done())}
	aria-label="Welcome"
	oncancel={(e) => {
		if (e.target !== e.currentTarget) return;
		e.preventDefault();
		done();
	}}
>
	<div class="page" out:lift|global>
		<Light lit={{ mood, strength: 1 }} {busy} />
		{#if ready}
			<div class="side">
				<div class="steps" role="img" aria-label="Step {at + 1} of {STEPS.length}">{#each STEPS as name, i (name)}<i class={{ on: i <= at }}></i>{/each}</div>
				<div class="stage">{#key step}
					<div class={['step', { long: step === 'books' }]} {@attach enter} out:glide={{ by: -48 * way, duration: 240 }}>
						{#if back && !at && step !== 'you'}<p class="back">Welcome back, @{auth.username}. Your account is not quite set up yet.</p>{/if}
						{#if step === 'you'}
							<h2 tabindex="-1" {@attach heading}><Words text="Welcome{back ? ' back' : ''}{auth.username ? `, @${auth.username}` : ''}" /></h2>
							<p>{me.avatarUrl ? 'Your profile takes its colours from this photo.' : 'This pattern was made for you. It is your profile picture until you add a photo.'}</p>
							<div class="row">
								<input bind:this={picker} type="file" accept="image/*" hidden onchange={(e) => (upload(e.currentTarget.files?.[0]), (e.currentTarget.value = ''))} />
								{#if !me.avatarUrl}<button type="button" class="btn" onclick={() => wear(uuid())}><span class="arrows" style:rotate="{turns * 180}deg"><Shuffle size={16} /></span>Another pattern</button>{/if}
								<button type="button" class="btn" disabled={busy} onclick={() => picker?.click()}><Upload size={16} />{me.avatarUrl ? 'Change photo' : 'Use a photo'}</button>
							</div>
							<label class="field">
								<span>A line about you</span>
								<textarea class="input" rows="2" maxlength="300" placeholder="Reads slowly. Writes about logic and silence." bind:value={bio}></textarea>
							</label>
						{:else if step === 'books'}
							<h2 tabindex="-1" {@attach heading}><Words text="Four books you love" /></h2>
							<p>They go at the top of your profile. You can change them whenever you like.</p>
							<div class="row"><button type="button" class="btn" disabled={favorites.length >= 4} onclick={() => (finding = true)}><Search size={16} />Find a book</button></div>
							<ul class={['offered', { full: favorites.length >= 4 }]}>
								{#each offered as book (book.bookId)}
									{const chosen = $derived(favorites.some(({ bookId }) => bookId === book.bookId))}
									<li><button type="button" class={{ chosen }} disabled={!chosen && favorites.length >= 4} aria-label={chosen ? `${book.title}, chosen` : `Choose ${book.title}`} title="{book.title}, {book.bookAuthor}" onclick={(e) => choose(e, book)}><Cover src={book.coverUrl} title={book.title} author={book.bookAuthor} /></button></li>
								{/each}
							</ul>
						{:else if step === 'goal'}
							<h2 tabindex="-1" {@attach heading}><Words text="A goal for {year}" /></h2>
							<p>How many books do you want to finish this year?</p>
							<div class="goal">
								<button type="button" class="btn" aria-label="One fewer" disabled={goal <= 1} {@attach held(-1)}><Minus size={18} /></button>
								<label><input type="number" inputmode="numeric" min="1" max="1000" aria-label="Books this year" bind:this={figure} bind:value={goal} /><span>{goal === 1 ? 'book' : 'books'}</span></label>
								<button type="button" class="btn" aria-label="One more" disabled={goal >= 1000} {@attach held(1)}><Plus size={18} /></button>
							</div>
							<div class="goals">{#each GOALS as many (many)}<button type="button" class="btn" aria-pressed={goal === many} aria-label="{many} books" onclick={() => count(many - (goal || 0))}>{many}</button>{/each}</div>
							<p class="pace">{pace}</p>
						{:else if step === 'people'}
							<h2 tabindex="-1" {@attach heading}><Words text="Readers to follow" /></h2>
							<p>What they write and finish shows up in your feed.</p>
							{#if people.data}
								<ul>
									{#each people.data as { person, note }, i (person.userId)}
										<li class="arrive person" style:--i={i}><Avatar of={person} size={44} /><span><b>@{person.username}</b><small>{note}</small></span><FollowButton {person} /></li>
									{:else}<li class="person">You are among the first here.</li>{/each}
								</ul>
							{:else if people.error}<p class="help">{people.error}</p>
							{:else}<Skeleton kind="people" rows={4} />{/if}
						{:else}
							<h2 tabindex="-1" {@attach heading}><Words text="Your recovery code" /></h2>
							<RecoveryCode bind:code />
						{/if}
						<Note of={error} />
					</div>
				{/key}</div>
				<footer>
					{#if at}<button type="button" class="btn btn--quiet" onclick={() => turn(at - 1)}>Back</button>
					{:else}<button type="button" class="btn btn--quiet" onclick={done}>{back ? 'Not now' : 'Skip setup'}</button>{/if}
					{#if error && at < STEPS.length - 1}<button type="button" class="btn btn--quiet" onclick={() => next(false)}>Skip this step</button>{/if}
					<button type="button" class="btn btn--primary" disabled={busy} onclick={() => next(true)}>{at < STEPS.length - 1 ? 'Continue' : code && !back ? 'Start reading' : 'Finish'}</button>
				</footer>
			</div>
		{/if}
		<!-- After the words, so that they are read first, and beside or above them all the same. -->
		<Gathering bind:this={scene} at={step} {me} {past} line={bio} books={favorites} {goal} {readers} safe={Boolean(code)} {mood}
			onready={() => (ready = true)} onshuffle={() => wear(uuid())} onback={wear} onadd={() => (finding = true)} onremove={(book) => (favorites = favorites.filter((one) => one !== book))} />
	</div>
	{#if finding}
		<Sheet title="Find a book" onclose={() => (finding = false)} wide>
			<BookPicker onpick={found} taken={favorites.map((one) => one.bookId)} />
		</Sheet>
	{/if}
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
		overflow: clip;
	}
	.page {
		position: relative;
		isolation: isolate;
		display: grid;
		grid-template: auto clamp(12rem, 39dvh, 24rem) minmax(0, 1fr) auto / minmax(0, 1fr);
		height: 100%;
		padding-top: var(--safe-top);
		background: var(--bg);
		animation: fade-in 0.4s;
	}
	.page > :global(.gathering) {
		grid-area: 2 / 1;
	}
	.side {
		display: contents;
	}
	.steps {
		grid-area: 1 / 1;
		display: flex;
		gap: 0.375rem;
		padding: 0.875rem var(--pad) 0;
		animation: fade-in 0.6s;
	}
	.steps i {
		flex: 1;
		height: 3px;
		border-radius: 99px;
		background: var(--btn);
		overflow: hidden;
	}
	.steps i::before {
		content: '';
		display: block;
		height: 100%;
		border-radius: inherit;
		background: var(--accent);
		scale: 0 1;
		transform-origin: 0;
		transition: scale 0.7s var(--ease);
	}
	.steps .on::before {
		scale: 1;
	}
	/* The one that leaves and the one that comes lie over each other. */
	.stage {
		grid-area: 3 / 1;
		display: grid;
		grid-template: minmax(0, 1fr) / minmax(0, 1fr);
		overflow: clip;
	}
	.step {
		grid-area: 1 / 1;
		display: grid;
		grid-template-columns: minmax(0, 1fr);
		align-content: start;
		gap: 1rem;
		width: 100%;
		max-width: 34rem;
		margin-inline: auto;
		overflow-y: auto;
		overscroll-behavior: contain;
		scrollbar-width: none;
		padding: 0.75rem var(--pad) 1.25rem;
	}
	h2 {
		margin-bottom: -0.5rem;
		font-size: clamp(2.125rem, 1.4rem + 2.8vw, 3.5rem);
		font-weight: 370;
		line-height: 1.04;
		letter-spacing: -0.032em;
		outline: none;
		overflow-wrap: anywhere;
		text-wrap: balance;
	}
	p {
		color: var(--muted);
		text-wrap: pretty;
	}
	.step > p {
		font: 400 1.125rem/1.45 var(--text);
	}
	.step > .back {
		font: 450 0.9375rem/1.4 var(--ui);
		color: var(--hint);
	}
	.row {
		display: flex;
		flex-wrap: wrap;
		gap: 0.5rem;
	}
	.arrows {
		display: grid;
		transition: rotate 0.8s var(--spring);
	}
	/* It goes on for as long as someone cares to look, under the four that are kept in sight. */
	.long {
		mask-image: linear-gradient(#000 calc(100% - 2.5rem), transparent);
	}
	.offered {
		display: grid;
		grid-template-columns: repeat(auto-fill, minmax(4.5rem, 1fr));
		align-items: end;
		gap: 1rem 0.75rem;
		padding-block: 0.25rem 1.5rem;
	}
	.offered li {
		content-visibility: auto;
		contain-intrinsic-size: auto 7rem;
	}
	.offered button {
		display: block;
		width: 100%;
		transition: opacity 0.3s, translate 0.35s var(--ease), scale 0.3s var(--spring);
	}
	.offered button:hover:enabled {
		translate: 0 -4px;
	}
	.offered button:active:enabled {
		scale: 0.94;
	}
	.offered .chosen {
		opacity: 0.22;
	}
	.full button:not(.chosen) {
		opacity: 0.45;
	}
	.goal {
		margin-top: 0.5rem;
		display: flex;
		align-items: center;
		justify-content: space-between;
	}
	.goal .btn {
		width: 3.5rem;
		height: 3.5rem;
		padding: 0;
		border-radius: 50%;
		touch-action: manipulation;
		user-select: none;
	}
	.goal label {
		display: grid;
		justify-items: center;
		color: var(--hint);
	}
	.goal input {
		width: 12rem;
		font: 330 clamp(5rem, 12vh, 7rem) / 0.95 var(--title) !important;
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
	.goals {
		display: grid;
		grid-template-columns: repeat(4, minmax(0, 1fr));
		gap: 0.5rem;
	}
	.goals .btn {
		padding-inline: 0;
		font-variant-numeric: lining-nums tabular-nums;
	}
	.goals [aria-pressed='true'] {
		background: var(--chosen);
	}
	.pace {
		text-align: center;
	}
	.person {
		display: flex;
		align-items: center;
		gap: 0.75rem;
		padding-block: 0.5rem;
	}
	.person > span {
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
		grid-area: 4 / 1;
		display: flex;
		justify-content: space-between;
		gap: 0.5rem;
		width: 100%;
		max-width: 34rem;
		margin-inline: auto;
		padding: 0.625rem var(--pad) calc(0.875rem + var(--safe-bottom));
		animation: fade-in 0.6s 0.3s backwards;
	}
	footer .btn {
		min-height: 3rem;
	}
	footer .btn--quiet {
		margin-left: -1rem;
	}
	footer .btn--primary {
		min-width: 9rem;
	}
	/* With the keyboard up there is only room for what is being filled in. */
	@media (max-height: 30rem) and (max-width: 899px) {
		.page {
			grid-template-rows: auto 0 minmax(0, 1fr) auto;
		}
		.page > :global(.gathering) {
			display: none;
		}
	}
	@media (min-width: 900px) {
		.page {
			grid-template: minmax(0, 1fr) / minmax(0, 1fr) minmax(0, 1.15fr);
			column-gap: 2rem;
			max-width: none;
		}
		.page > :global(.gathering) {
			grid-area: 1 / 2;
		}
		.side {
			grid-area: 1 / 1;
			display: grid;
			grid-template: auto auto auto / minmax(0, 1fr);
			align-content: center;
			justify-self: end;
			width: 100%;
			max-width: 34rem;
			padding-left: var(--pad);
		}
		.steps i {
			max-width: 3rem;
		}
		.stage {
			grid-area: 2 / 1;
		}
		.step {
			align-content: safe center;
			gap: 1.25rem;
			height: min(34rem, calc(100dvh - 9rem));
			padding-block: 1.5rem;
		}
		footer {
			grid-area: 3 / 1;
		}
	}
</style>
