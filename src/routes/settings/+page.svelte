<script lang="ts">
	import { onMount } from 'svelte';
	import BookDown from '@lucide/svelte/icons/book-down';
	import CircleUserRound from '@lucide/svelte/icons/circle-user-round';
	import Info from '@lucide/svelte/icons/info';
	import KeyRound from '@lucide/svelte/icons/key-round';
	import MonitorSmartphone from '@lucide/svelte/icons/monitor-smartphone';
	import PackageOpen from '@lucide/svelte/icons/package-open';
	import Palette from '@lucide/svelte/icons/palette';
	import SlidersHorizontal from '@lucide/svelte/icons/sliders-horizontal';
	import Shuffle from '@lucide/svelte/icons/shuffle';
	import RefreshCw from '@lucide/svelte/icons/refresh-cw';
	import Upload from '@lucide/svelte/icons/upload';
	import UserRoundX from '@lucide/svelte/icons/user-round-x';
	import Check from '@lucide/svelte/icons/check';
	import Download from '@lucide/svelte/icons/download';
	import LockKeyhole from '@lucide/svelte/icons/lock-keyhole';
	import PenLine from '@lucide/svelte/icons/pen-line';
	import Trash2 from '@lucide/svelte/icons/trash-2';
	import ShieldCheck from '@lucide/svelte/icons/shield-check';
	import ShieldOff from '@lucide/svelte/icons/shield-off';
	import TriangleAlert from '@lucide/svelte/icons/triangle-alert';
	import User from '@lucide/svelte/icons/user';
	import UserRoundCheck from '@lucide/svelte/icons/user-round-check';
	import { goto } from '$app/navigation';
	import { auth } from '$lib/api/auth.svelte';
	import { removeAvatar, uploadAvatar } from '$lib/api/avatar';
	import { hasPassword, PASSWORD, USERNAME, usernameProblem } from '$lib/api/credentials';
	import { errorMessage } from '$lib/api/errors';
	import { deleteOwnAccount, saveAvatarSeed, saveProfile } from '$lib/api/mutations';
	import { dataUsage, exportOwnData, getProfile, myBlocks } from '$lib/api/queries';
	import type { Favorite } from '$lib/api/schema';
	import { rpc } from '$lib/api/supabase';
	import { saveFile } from '$lib/download';
	import { readyToStir } from '$lib/sheets';
	import { buzz, spark } from '$lib/touch';
	import { squash, unfold } from '$lib/motion';
	import { bytes, count, monthYear } from '$lib/format';
	import { uuid } from '$lib/id';
	import { profileHref } from '$lib/links';
	import { resource } from '$lib/resource.svelte';
	import { toasts } from '$lib/stores/toasts.svelte';
	import { dialogs } from '$lib/stores/dialogs.svelte';
	import { social } from '$lib/stores/social.svelte';
	import Avatar from '$lib/components/Avatar.svelte';
	import Banner from '$lib/components/Banner.svelte';
	import Confirm from '$lib/components/Confirm.svelte';
	import Credits from '$lib/components/Credits.svelte';
	import DeviceSettings from '$lib/components/DeviceSettings.svelte';
	import Devices from '$lib/components/Devices.svelte';
	import ImportLibrary from '$lib/components/ImportLibrary.svelte';
	import LightPicker from '$lib/components/LightPicker.svelte';
	import Eye from '$lib/components/Eye.svelte';
	import FavoritesPicker from '$lib/components/FavoritesPicker.svelte';
	import Meta from '$lib/components/Meta.svelte';
	import Note from '$lib/components/Note.svelte';
	import SignInGate from '$lib/components/SignInGate.svelte';

	// Where the API keys were until they had a page of their own.
	const toKeys = () => {
		if (location.hash === '#keys') void goto('/keys', { replaceState: true });
	};
	onMount(toKeys);
	onMount(readyToStir);

	/** The page fills in after it loads, when the browser has given up looking for the #. */
	const toHash = (node: HTMLElement) => {
		if (location.hash === `#${node.id}`) node.scrollIntoView();
	};

	const usage = resource(() => auth.userId, dataUsage);
	const blocks = resource(() => auth.userId, myBlocks);
	const card = resource(
		() => auth.username,
		() => getProfile(rpc, auth.username!)
	);
	let about = $state<{ bio: string; link: string; favorites: Favorite[] }>({ bio: '', link: '', favorites: [] });
	let busy = $state('');
	let errors = $state<Record<string, string>>({});
	let name = $state('');
	let password = $state('');
	let deleting = $state(false);
	let securing = $state(false);
	let picker = $state<HTMLInputElement>();

	$effect(() => {
		name = auth.username ?? '';
	});

	// Filled in once per reader: a later read must not overwrite what is being typed.
	let filled: string | null = null;
	$effect(() => {
		if (!card.data || filled === auth.userId) return;
		filled = auth.userId;
		about = { bio: card.data.bio, link: card.data.link ?? '', favorites: card.data.favorites };
	});

	/** What was saved a moment ago. Its button says so. */
	let kept = $state('');
	function saved(section: string) {
		kept = section;
		setTimeout(() => kept === section && (kept = ''), 2400);
	}

	/** One action at a time per section, with its failure shown beside it. */
	async function run(section: string, action: () => Promise<string | void>) {
		if (busy) return;
		busy = section;
		errors[section] = '';
		try {
			const news = await action();
			if (news) toasts.show(news);
		} catch (e) {
			errors[section] = errorMessage(e);
		} finally {
			busy = '';
		}
	}

	let sending = $state(false);
	const upload = (file: File | undefined) =>
		file &&
		run('avatar', async () => {
			sending = true;
			auth.patchProfile({ avatarUrl: await uploadAvatar(file).finally(() => (sending = false)) });
		});

	/** How often, since the arrows on the button go round once for each. */
	let turns = $state(0);
	let face = $state<HTMLElement>();
	let saving = false;
	/** It is seen at once and saved afterwards, and of several in a row only the last. */
	async function shuffle() {
		let kept = auth.profile!.avatarSeed;
		auth.patchProfile({ avatarSeed: uuid() });
		turns++;
		buzz('tick');
		if (!auth.profile!.avatarUrl) squash(face);
		if (saving) return;
		saving = true;
		errors.avatar = '';
		try {
			for (let seed = auth.profile?.avatarSeed; seed && seed !== kept; seed = auth.profile?.avatarSeed) {
				const result = await saveAvatarSeed(seed);
				if (!result.ok) throw new Error(result.message);
				kept = seed;
			}
		} catch (e) {
			errors.avatar = errorMessage(e);
			auth.patchProfile({ avatarSeed: kept });
		} finally {
			saving = false;
		}
	}

	const clearPicture = () =>
		run('avatar', async () => {
			await removeAvatar();
			auth.patchProfile({ avatarUrl: null });
		});

	const rename = (event: SubmitEvent) => {
		event.preventDefault();
		const problem = usernameProblem(name);
		if (problem) return void (errors.name = problem);
		void run('name', async () => `You are now @${await auth.rename(name)}`);
	};

	const changePassword = (event: SubmitEvent) => {
		event.preventDefault();
		void run('password', async () => {
			await auth.changePassword(password);
			password = '';
			saved('password');
		});
	};

	const saveAbout = (event: SubmitEvent) => {
		event.preventDefault();
		void run('about', async () => {
			const result = await saveProfile(about);
			if (!result.ok) throw new Error(result.message);
			about = { bio: result.bio, link: result.link ?? '', favorites: result.favorites };
			saved('about');
		});
	};

	const download = ({ currentTarget }: MouseEvent) =>
		run('export', async () => {
			const [data, { archive }] = await Promise.all([exportOwnData(), import('$lib/export')]);
			if (!(await saveFile(`tractatus-${auth.username}-${data.exportedAt.slice(0, 10)}.zip`, archive(data), 'application/zip'))) return;
			saved('export');
			spark(currentTarget as Element, 'glints');
		});

	const unblock = (person: { userId: string; username: string }) =>
		run('blocks', async () => {
			await social.setBlock(person, false);
			blocks.reload();
		});

	async function deleteAccount() {
		// The picture lives outside the database, and only this session may remove it.
		if (auth.profile?.avatarUrl) await removeAvatar().catch(() => {});
		const result = await deleteOwnAccount(auth.username!);
		if (!result.ok) throw new Error(result.message);
		await auth.forget();
		toasts.show('Your account is gone', { mark: 'gone' });
		await goto('/');
	}
</script>

<svelte:window onhashchange={toKeys} />
<Meta title="Settings" description="Your account." noindex />

{#snippet head(Icon: typeof KeyRound, hue: string, title: string, line: string)}
	<div class="head">
		<span class="tile" data-hue={hue}><Icon size={18} strokeWidth={1.75} /></span>
		<h2>{title}</h2>
		<p>{line}</p>
	</div>
{/snippet}

{#snippet device()}
	<section id="device" {@attach toHash}>
		{@render head(SlidersHorizontal, 'butter', 'This device', 'How it looks and feels here.')}
		<div class="panel"><DeviceSettings /></div>
	</section>
	<section id="light" {@attach toHash}>
		{@render head(Palette, 'lilac', 'Light', 'The colours behind every page.')}
		<div class="panel"><LightPicker /></div>
	</section>
{/snippet}

<SignInGate title="Your account" reason="Sign in to change your profile, password and data.">
	{#if auth.profile && auth.username}
		{const profile = $derived(auth.profile)}
		<div class="shell page">
			<header class="pagehead">
				<div>
					<h1>Settings</h1>
					<p>Member since {monthYear(profile.joinedAt)}</p>
				</div>
				<a class="btn" href={profileHref(auth.username)}><User size={15} />View profile</a>
			</header>

			{@render device()}

			<section>
				{@render head(CircleUserRound, 'apricot', 'Profile', 'What other readers see of you.')}
				<div class="panel">
					<div class="picture">
						<div class="paper"><Banner of={profile} from="3.5rem 100%" /></div>
						<div class="face" bind:this={face}><Avatar of={profile} size={80} eager /></div>
						<div class="buttons">
							<input bind:this={picker} type="file" accept="image/*" hidden onchange={(e) => (upload(e.currentTarget.files?.[0]), (e.currentTarget.value = ''))} />
							{#if profile.avatarUrl}<button type="button" class="iconbtn" aria-label="Remove photo" title="Remove photo" disabled={busy === 'avatar'} onclick={clearPicture}><Trash2 size={16} /></button>{/if}
							<button type="button" class="btn" aria-label={sending ? undefined : profile.avatarUrl ? 'Change photo' : 'Use a photo'} disabled={busy === 'avatar'} onclick={() => picker?.click()}><Upload size={15} />{sending ? 'Uploading…' : profile.avatarUrl ? 'Change' : 'Use a photo'}</button>
						</div>
						<button type="button" class="iconbtn" aria-label="New pattern" title="New pattern" disabled={busy === 'avatar'} onclick={shuffle}><span class="arrows" style:rotate="{turns * 180}deg"><Shuffle size={16} /></span></button>
						<Note of={errors.avatar} top="0.75rem" />
					</div>
					{#if card.data}
						<form class="about" onsubmit={saveAbout}>
							<label class="field">
								<span>Bio</span>
								<textarea class="input" rows="3" maxlength="300" placeholder="A line or two about you" bind:value={about.bio}></textarea>
							</label>
							<label class="field">
								<span>Link</span>
								<input class="input" type="text" inputmode="url" autocapitalize="none" spellcheck="false" maxlength="200" placeholder="example.com" bind:value={about.link} />
							</label>
							<div class="field">
								<span class="label">Favourite books</span>
								<FavoritesPicker bind:value={about.favorites} />
							</div>
							<Note of={errors.about} top="0.75rem" />
							<div class="end"><button type="submit" class="btn btn--primary" disabled={busy === 'about'}>{#if busy === 'about'}<Eye open={1} from={0} mood="reading" size={16} />Saving…{:else}<Check size={15} />{kept === 'about' ? 'Profile saved' : 'Save profile'}{/if}</button></div>
						</form>
					{:else if card.error}<p>{card.error}</p>
					{:else}<div class="wait" aria-label="Loading"></div>{/if}
				</div>
			</section>

			<section>
				{@render head(KeyRound, 'sky', 'Signing in', 'Your name, your password, and what keeps others out.')}
				<div class="panel">
					<form onsubmit={rename}>
						<label class="label" for="set-name">Username</label>
						<div class="row">
							<span class="handle"><i aria-hidden="true">@</i><input id="set-name" class="input" autocomplete="username" autocapitalize="none" spellcheck="false" maxlength={USERNAME.max + 1} bind:value={() => name, (typed) => (name = typed.replace(/^\s*@+/, ''))} /></span>
							<button type="submit" class="btn" disabled={busy === 'name' || name.trim().toLowerCase() === auth.username}><PenLine size={15} />Rename</button>
						</div>
						<p class="help">You sign in with this name, and it is part of your links. Links with your old name will still lead to you.</p>
						<Note of={errors.name} top="0.75rem" />
					</form>

					{#if hasPassword(auth.user)}
						<form onsubmit={changePassword}>
							<input class="sr-only" type="text" autocomplete="username" value={auth.username} readonly tabindex="-1" aria-hidden="true" />
							<label class="label" for="set-password">New password</label>
							<div class="row">
								<input id="set-password" class="input" type="password" autocomplete="new-password" minlength={PASSWORD.min} maxlength={PASSWORD.max} bind:value={password} />
								<button type="submit" class="btn" disabled={busy === 'password' || password.length < PASSWORD.min}>{#if kept === 'password'}<Check size={15} />Changed{:else}<LockKeyhole size={15} />Change{/if}</button>
							</div>
							<p class="help">At least {PASSWORD.min} characters.</p>
							<Note of={errors.password} top="0.75rem" />
						</form>
					{/if}

					<div class="line">
						<div>
							<h3>Recovery code</h3>
							<p>
								{#if social.hasRecoveryCode}You have one. It resets your password once if you forget it.
								{:else}<TriangleAlert size={14} />There is no email on your account, so without a recovery code a forgotten password means a lost account.{/if}
							</p>
						</div>
						<button type="button" class={['btn', { 'btn--primary': !social.hasRecoveryCode }]} onclick={() => (dialogs.recovery = true)}>{#if social.hasRecoveryCode}<RefreshCw size={15} />Replace it{:else}<KeyRound size={15} />Get a code{/if}</button>
					</div>

					<div class="line" id="two-factor" {@attach toHash}>
						<div>
							<h3>Two-factor authentication</h3>
							<p>{auth.twoFactor ? 'On. Signing in asks for a code from your authenticator app as well as your password.' : 'Ask for a code from an app such as Authy or Google Authenticator as well as your password.'}</p>
						</div>
						<button type="button" class="btn" onclick={() => (securing = true)}>{#if auth.twoFactor}<ShieldOff size={15} />Turn off{:else}<ShieldCheck size={15} />Turn on{/if}</button>
					</div>
				</div>
			</section>

			<section id="import" {@attach toHash}>
				{@render head(BookDown, 'sage', 'Import your reading', 'From Goodreads or StoryGraph.')}
				<div class="panel"><ImportLibrary ondone={() => usage.reload()} /></div>
			</section>

			{#if blocks.data?.length}
				<section transition:unfold>
					{@render head(UserRoundX, 'rose', 'Blocked readers', 'You do not see each other here.')}
					<div class="panel">
						<ul>
							{#each blocks.data as person (person.userId)}
								<li out:unfold><Avatar of={person} size={36} /><span>@{person.username}</span><button type="button" class="btn btn--quiet" disabled={busy === 'blocks'} onclick={() => unblock(person)}><UserRoundCheck size={15} />Unblock</button></li>
							{/each}
						</ul>
						<Note of={errors.blocks} top="0.75rem" />
					</div>
				</section>
			{/if}

			<section>
				{@render head(PackageOpen, 'butter', 'Your data', 'It is yours. Take it, or take it down.')}
				<div class="panel">
					<div class="line">
						<div>
							<h3>Download everything</h3>
							<p>
								{#if usage.data}{count(usage.data.essays, 'essay')}, {count(usage.data.logs, 'diary entry', 'diary entries')} and {count(usage.data.shelf, 'book')} on your shelf, about {bytes(usage.data.estimatedBytes)}.
								{:else}{usage.error || 'Counting…'}{/if}
								Essays come as markdown, your diary and shelf as spreadsheets, the rest as JSON.
							</p>
							<Note of={errors.export} top="0.75rem" />
						</div>
						<button type="button" class="btn" disabled={busy === 'export'} onclick={download}>{#if busy === 'export'}<Eye open={1} from={0} mood="reading" size={16} />Packing…{:else if kept === 'export'}<Check size={15} />Packed{:else}<Download size={15} />Download{/if}</button>
					</div>
					<div class="line">
						<div>
							<h3>Delete account</h3>
							<p>Removes your essays, diary, shelf, lists, comments and name. There is no way back.</p>
						</div>
						<button type="button" class="btn btn--danger" onclick={() => (deleting = true)}><Trash2 size={15} />Delete account</button>
					</div>
				</div>
			</section>

			<section id="devices" {@attach toHash}>
				{@render head(MonitorSmartphone, 'apricot', 'Devices', 'Where you are signed in.')}
				<div class="panel"><Devices /></div>
			</section>

			<section id="about" {@attach toHash}>
				{@render head(Info, 'rose', 'About', 'Who made this, and where to reach them.')}
				<Credits />
			</section>
		</div>

		{#if securing}
			{#await import('$lib/components/TwoFactorSheet.svelte') then { default: TwoFactorSheet }}<TwoFactorSheet onclose={() => (securing = false)} />{/await}
		{/if}
		{#if deleting}
			<Confirm title="Delete your account?" body="Your essays, diary, shelf, lists, comments and name will be erased now, for everyone." action="Delete everything" phrase="@{auth.username}" onconfirm={deleteAccount} onclose={() => (deleting = false)} />
		{/if}
	{/if}
</SignInGate>
{#if auth.ready && !auth.signedIn}<div class="shell page">{@render device()}</div>{/if}

<style>
	.page {
		max-width: 64rem;
	}
	.page .pagehead {
		flex-wrap: nowrap;
		align-items: center;
	}
	section {
		display: grid;
		gap: 0.75rem;
		padding-block: 0.875rem;
	}
	section[id] {
		scroll-margin-top: calc(var(--header-h) + 1rem);
	}
	.head {
		display: grid;
		grid-template-columns: auto minmax(0, 1fr);
		column-gap: 0.875rem;
		align-items: center;
		align-self: start;
	}
	.head .tile {
		grid-row: span 2;
		width: 2.375rem;
		height: 2.375rem;
		transition: scale 0.4s var(--spring);
	}
	section:is(:hover, :focus-within) .tile {
		scale: 1.05;
	}
	.line p > :global(svg) {
		display: inline;
		margin-right: 0.375rem;
		vertical-align: -0.15em;
		color: var(--apricot);
	}
	h2 {
		font-size: 1.25rem;
		line-height: 1.2;
	}
	h3 {
		font: 520 0.9375rem/1.4 var(--ui);
		letter-spacing: -0.005em;
	}
	.panel {
		border-radius: 1.375rem;
		background: var(--surf);
		padding-inline: clamp(1rem, 4vw, 1.5rem);
	}
	/* Everything in a panel is one row of it. */
	.panel > :global(*) {
		padding-block: 0.875rem;
	}
	.panel > :global(* + *) {
		border-top: 1px solid;
		border-image: var(--hair);
	}
	section p {
		font-size: 0.8125rem;
		line-height: 1.4;
		color: var(--hint);
		text-wrap: pretty;
	}
	.line {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		justify-content: space-between;
		gap: 0.625rem 2rem;
	}
	.line > div {
		flex: 1 1 15rem;
	}
	.about {
		display: grid;
		gap: 0.875rem;
	}
	.end {
		display: flex;
		justify-content: flex-end;
	}
	.wait {
		min-height: 22rem;
	}
	.picture {
		display: grid;
		grid-template-columns: auto minmax(0, 1fr);
		gap: 0 0.75rem;
		position: relative;
	}
	/* As it is on the profile itself: the face lies over the edge of its paper. */
	.paper {
		grid-column: 1 / -1;
		height: 6rem;
		border-radius: 0.875rem;
		overflow: hidden;
	}
	.face {
		position: relative;
		width: fit-content;
		margin: -2.25rem 0 0 0.875rem;
		border-radius: 50%;
		box-shadow: 0 0 0 4px var(--surf);
	}
	.picture > .iconbtn {
		position: absolute;
		top: 1.375rem;
		right: 0.5rem;
		background: var(--bg);
		color: var(--ink);
	}
	.arrows {
		display: grid;
		transition: rotate 0.8s var(--spring);
	}
	.picture > :global(.note) {
		grid-column: 1 / -1;
	}
	.buttons {
		display: flex;
		align-items: center;
		justify-content: flex-end;
		gap: 0.25rem;
		padding-top: 0.75rem;
	}
	.buttons .btn {
		padding-inline: 0.875rem;
	}
	.row .handle {
		flex: 1;
		min-width: 0;
	}
	.row {
		display: flex;
		align-items: center;
		gap: 0.5rem;
	}
	li {
		display: flex;
		align-items: center;
		gap: 0.75rem;
		padding-block: 0.375rem;
	}
	li button {
		margin-left: auto;
	}
	@media (min-width: 900px) {
		section {
			grid-template-columns: 17rem minmax(0, 1fr);
			column-gap: 3rem;
			padding-block: 1.125rem;
		}
		.head {
			position: sticky;
			top: calc(var(--header-h) + 1.5rem);
			padding-top: 0.75rem;
		}
	}
</style>
