<script lang="ts">
	import { SvelteSet } from 'svelte/reactivity';
	import { onMount, untrack } from 'svelte';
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
	import { deleteOwnAccount, saveAvatarSeed, saveProfile, setMessagePolicy } from '$lib/api/mutations';
	import { dataUsage, exportOwnData, getProfile, myBlocks } from '$lib/api/queries';
	import type { Favorite, MessagePolicy } from '$lib/api/schema';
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
	import Eye from '$lib/components/Eye.svelte';
	import FavoritesPicker from '$lib/components/FavoritesPicker.svelte';
	import Meta from '$lib/components/Meta.svelte';
	import Note from '$lib/components/Note.svelte';
	import Sections from '$lib/components/Sections.svelte';
	import SignInGate from '$lib/components/SignInGate.svelte';

	// What was here until it had a page of its own.
	const moved = () => {
		if (['#keys', '#stats'].includes(location.hash)) void goto(location.hash.replace('#', '/'), { replaceState: true });
	};
	onMount(moved);
	onMount(readyToStir);

	/** The page fills in after it loads, when the browser has given up looking for the #. */
	const toHash = (node: HTMLElement) => {
		if (location.hash === `#${node.id}`) node.scrollIntoView();
	};

	/** By how much depends on them. */
	const PLACES = $derived([
		{ id: 'profile', label: 'Profile', icon: CircleUserRound },
		{ id: 'account', label: 'Signing in', icon: KeyRound, alert: social.ready && !social.hasRecoveryCode ? 'No recovery code yet' : undefined },
		{ id: 'privacy', label: 'Privacy', icon: LockKeyhole },
		{ id: 'look', label: 'Appearance', icon: Palette },
		{ id: 'device', label: 'This device', icon: SlidersHorizontal },
		{ id: 'devices', label: 'Devices', icon: MonitorSmartphone },
		{ id: 'import', label: 'Import', icon: BookDown },
		{ id: 'data', label: 'Your data', icon: PackageOpen },
		{ id: 'about', label: 'About', icon: Info }
	]);
	const POLICIES = [
		{ id: 'everyone', label: 'Everyone', line: 'Readers you do not follow send a request, and you accept or decline it.' },
		{ id: 'following', label: 'Following', line: 'Only readers you follow can start a chat with you.' },
		{ id: 'nobody', label: 'Nobody', line: 'Nobody can start a chat with you. The ones you have go on.' }
	] as const;
	/** Seen at once, and put back if it could not be saved. */
	const allow = (who: MessagePolicy) =>
		run('policy', async () => {
			const reader = auth.userId;
			const before = social.messagesFrom;
			if (who === before) return;
			const finish = social.changingPreference('messagesFrom');
			social.messagesFrom = who;
			buzz('tick');
			try {
				const result = await setMessagePolicy(who);
				if (!result.ok) throw new Error(result.message);
			} catch (e) {
				if (reader === auth.userId) social.messagesFrom = before;
				throw e;
			} finally {
				finish();
			}
		});

	const usage = resource(() => auth.userId, dataUsage);
	const blocks = resource(() => auth.userId, myBlocks);
	const card = resource(
		() => auth.username,
		() => getProfile(rpc, auth.username!)
	);
	let about = $state<{ bio: string; link: string; favorites: Favorite[] }>({ bio: '', link: '', favorites: [] });
	const busy = new SvelteSet<string>();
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
	let account = 0;
	let savedTimer: ReturnType<typeof setTimeout>;
	$effect(() => {
		void auth.userId;
		account++;
		filled = null;
		about = { bio: '', link: '', favorites: [] };
		password = '';
		errors = {};
		untrack(() => busy.clear());
		sending = saving = deleting = securing = false;
		kept = '';
		return () => clearTimeout(savedTimer);
	});
	$effect(() => {
		if (!card.data || filled === auth.userId) return;
		filled = auth.userId;
		about = { bio: card.data.bio, link: card.data.link ?? '', favorites: card.data.favorites };
	});

	/** What was saved a moment ago. Its button says so. */
	let kept = $state('');
	function saved(section: string) {
		kept = section;
		clearTimeout(savedTimer);
		savedTimer = setTimeout(() => (kept = ''), 2400);
	}

	/** One action at a time per section, with its failure shown beside it. */
	async function run(section: string, action: () => Promise<string | void>) {
		if (busy.has(section) || !auth.userId) return;
		const scope = account;
		const reader = auth.userId;
		busy.add(section);
		errors[section] = '';
		try {
			const news = await action();
			if (news && scope === account && reader === auth.userId) toasts.show(news);
		} catch (e) {
			if (scope === account && reader === auth.userId) errors[section] = errorMessage(e);
		} finally {
			if (scope === account) busy.delete(section);
		}
	}

	let sending = $state(false);
	const upload = (file: File | undefined) =>
		file &&
		run('avatar', async () => {
			const reader = auth.userId;
			const scope = account;
			sending = true;
			const avatarUrl = await uploadAvatar(file, () => reader === auth.userId && scope === account).finally(() => { if (scope === account) sending = false; });
			if (reader === auth.userId) auth.patchProfile({ avatarUrl });
		});

	/** How often, since the arrows on the button go round once for each. */
	let turns = $state(0);
	let face = $state<HTMLElement>();
	let saving = false;
	/** It is seen at once and saved afterwards, and of several in a row only the last. */
	async function shuffle() {
		const scope = account;
		const reader = auth.userId;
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
				if (reader !== auth.userId) return;
				if (!result.ok) throw new Error(result.message);
				kept = seed;
			}
		} catch (e) {
			if (reader !== auth.userId) return;
			errors.avatar = errorMessage(e);
			auth.patchProfile({ avatarSeed: kept });
		} finally {
			if (scope === account) saving = false;
		}
	}

	const clearPicture = () =>
		run('avatar', async () => {
			const reader = auth.userId;
			await removeAvatar();
			if (reader === auth.userId) auth.patchProfile({ avatarUrl: null });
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
			const scope = account;
			const submitted = password;
			await auth.changePassword(submitted);
			if (scope !== account || password !== submitted) return;
			password = '';
			saved('password');
		});
	};

	const saveAbout = (event: SubmitEvent) => {
		event.preventDefault();
		void run('about', async () => {
			const reader = auth.userId;
			const submitted = $state.snapshot(about);
			const result = await saveProfile(submitted);
			if (reader !== auth.userId) return;
			if (!result.ok) throw new Error(result.message);
			if (JSON.stringify(about) !== JSON.stringify(submitted)) return;
			about = { bio: result.bio, link: result.link ?? '', favorites: result.favorites };
			saved('about');
		});
	};

	const download = ({ currentTarget }: MouseEvent) =>
		run('export', async () => {
			const reader = auth.userId;
			const [data, { archive }] = await Promise.all([exportOwnData(), import('$lib/export')]);
			if (reader !== auth.userId) return;
			if (!(await saveFile(`tractatus-${auth.username}-${data.exportedAt.slice(0, 10)}.zip`, archive(data), 'application/zip'))) return;
			if (reader !== auth.userId) return;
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
		const reader = auth.userId;
		if (!reader || !auth.username) return;
		if (auth.profile?.avatarUrl) await removeAvatar().catch(() => {});
		if (reader !== auth.userId) return;
		const result = await deleteOwnAccount(auth.username!);
		if (reader !== auth.userId) return;
		if (!result.ok) throw new Error(result.message);
		await auth.forget();
		toasts.show('Your account is gone', { mark: 'gone' });
		await goto('/');
	}
</script>

<svelte:window onhashchange={moved} />
<Meta title="Settings" description="Your account." noindex />

{#snippet head(Icon: typeof KeyRound, hue: string, title: string, line: string)}
	<div class="head">
		<span class="tile" data-hue={hue}><Icon size={18} strokeWidth={1.75} /></span>
		<h2 tabindex="-1">{title}</h2>
		<p>{line}</p>
	</div>
{/snippet}

{#snippet device()}
	<section id="look" {@attach toHash}>
		{@render head(Palette, 'aqua', 'Appearance', 'On this device.')}
		<div class="panel"><DeviceSettings of="looks" /></div>
	</section>
	<section id="device" {@attach toHash}>
		{@render head(SlidersHorizontal, 'sage', 'This device', 'How it behaves here.')}
		<div class="panel"><DeviceSettings of="habits" /></div>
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

			<div class="columns">
			<Sections name="Settings" of={PLACES} />
			<div class="all">
			<section id="profile" {@attach toHash}>
				{@render head(CircleUserRound, 'indigo', 'Profile', 'What other readers see of you.')}
				<div class="panel">
					<div class="picture">
						<div class="paper"><Banner of={profile} from="3.5rem 100%" /></div>
						<div class="face" bind:this={face}><Avatar of={profile} size={80} eager /></div>
						<div class="buttons">
							<input bind:this={picker} type="file" accept="image/*" hidden onchange={(e) => (upload(e.currentTarget.files?.[0]), (e.currentTarget.value = ''))} />
							{#if profile.avatarUrl}<button type="button" class="iconbtn" aria-label="Remove photo" title="Remove photo" disabled={busy.has('avatar')} onclick={clearPicture}><Trash2 size={16} /></button>{/if}
							<button type="button" class="btn" aria-label={sending ? undefined : profile.avatarUrl ? 'Change photo' : 'Use a photo'} disabled={busy.has('avatar')} onclick={() => picker?.click()}><Upload size={15} />{sending ? 'Uploading…' : profile.avatarUrl ? 'Change' : 'Use a photo'}</button>
						</div>
						<button type="button" class="iconbtn" aria-label="New pattern" title="New pattern" disabled={busy.has('avatar')} onclick={shuffle}><span class="arrows" style:rotate="{turns * 180}deg"><Shuffle size={16} /></span></button>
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
							<div class="end"><button type="submit" class="btn btn--primary" disabled={busy.has('about')}>{#if busy.has('about')}<Eye open={1} from={0} mood="reading" size={16} />Saving…{:else}<Check size={15} />{kept === 'about' ? 'Profile saved' : 'Save profile'}{/if}</button></div>
						</form>
					{:else if card.error}<p>{card.error}</p>
					{:else}<div class="wait" aria-label="Loading"></div>{/if}
				</div>
			</section>

			<section id="account" {@attach toHash}>
				{@render head(KeyRound, 'sky', 'Signing in', 'Your name, your password, and what keeps others out.')}
				<div class="panel">
					<form onsubmit={rename}>
						<label class="label" for="set-name">Username</label>
						<div class="row">
							<span class="handle"><i aria-hidden="true">@</i><input id="set-name" class="input" autocomplete="username" autocapitalize="none" spellcheck="false" maxlength={USERNAME.max + 1} bind:value={() => name, (typed) => (name = typed.replace(/^\s*@+/, ''))} /></span>
							<button type="submit" class="btn" disabled={busy.has('name') || name.trim().toLowerCase() === auth.username}><PenLine size={15} />Rename</button>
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
								<button type="submit" class="btn" disabled={busy.has('password') || password.length < PASSWORD.min}>{#if kept === 'password'}<Check size={15} />Changed{:else}<LockKeyhole size={15} />Change{/if}</button>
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

			<section id="privacy" {@attach toHash}>
				{@render head(LockKeyhole, 'lilac', 'Privacy', 'Who can reach you here.')}
				<div class="panel">
					<div class="line">
						<div>
							<h3>Who can write to you</h3>
							<p>{POLICIES.find(({ id }) => id === social.messagesFrom)!.line}</p>
							<Note of={errors.policy} top="0.75rem" />
						</div>
						<div class="segments" role="radiogroup" aria-label="Who can write to you" style:--at={POLICIES.findIndex(({ id }) => id === social.messagesFrom)} style:--of={POLICIES.length}>
							{#each POLICIES as { id, label } (id)}<button type="button" role="radio" aria-checked={social.messagesFrom === id} disabled={!social.ready || busy.has('policy')} onclick={() => allow(id)}>{label}</button>{/each}
						</div>
					</div>
					<div>
						<h3>Blocked readers</h3>
						<p>{blocks.data?.length ? 'You do not see each other here.' : blocks.error || 'Nobody. You can block a reader from the menu on their profile.'}</p>
						{#if blocks.data?.length}
							<ul transition:unfold>
								{#each blocks.data as person (person.userId)}
									<li out:unfold><Avatar of={person} size={36} /><span>@{person.username}</span><button type="button" class="btn btn--quiet" disabled={busy.has('blocks')} onclick={() => unblock(person)}><UserRoundCheck size={15} />Unblock</button></li>
								{/each}
							</ul>
						{/if}
						<Note of={errors.blocks} top="0.75rem" />
					</div>
					<div class="line">
						<div>
							<h3>What others can see</h3>
							<p>Published essays, your diary and public lists. Drafts, your shelf, stats and messages are yours alone.</p>
						</div>
						<a class="btn" href="/privacy"><Eye open={0.5} size={16} />Read more</a>
					</div>
				</div>
			</section>

			{@render device()}

			<section id="devices" {@attach toHash}>
				{@render head(MonitorSmartphone, 'indigo', 'Devices', 'Where you are signed in.')}
				<div class="panel"><Devices /></div>
			</section>

			<section id="import" {@attach toHash}>
				{@render head(BookDown, 'sage', 'Import your reading', 'From Goodreads or StoryGraph.')}
				<div class="panel">{#key auth.userId}<ImportLibrary ondone={() => usage.reload()} />{/key}</div>
			</section>

			<section id="data" {@attach toHash}>
				{@render head(PackageOpen, 'aqua', 'Your data', 'It is yours. Take it, or take it down.')}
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
						<button type="button" class="btn" disabled={busy.has('export')} onclick={download}>{#if busy.has('export')}<Eye open={1} from={0} mood="reading" size={16} />Packing…{:else if kept === 'export'}<Check size={15} />Packed{:else}<Download size={15} />Download{/if}</button>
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

			<section id="about" {@attach toHash}>
				{@render head(Info, 'violet', 'About', 'Who made this, and where to reach them.')}
				<Credits />
			</section>
			</div>
			</div>
		</div>

		{#if securing}
			{#await import('$lib/components/TwoFactorSheet.svelte') then { default: TwoFactorSheet }}<TwoFactorSheet onclose={() => (securing = false)} />{/await}
		{/if}
		{#if deleting}
			<Confirm title="Delete your account?" body="Your essays, diary, shelf, lists, comments and name will be erased now, for everyone." action="Delete everything" phrase="@{auth.username}" onconfirm={deleteAccount} onclose={() => (deleting = false)} />
		{/if}
	{/if}
</SignInGate>
{#if auth.ready && !auth.signedIn}<div class="shell page"><div class="all alone">{@render device()}</div></div>{/if}

<style>
	.page {
		max-width: 64rem;
	}
	.page .pagehead {
		flex-wrap: nowrap;
		align-items: center;
	}
	.columns {
		display: grid;
		grid-template-columns: minmax(0, 1fr);
		gap: 1.25rem;
	}
	.all {
		display: grid;
		grid-template-columns: minmax(0, 1fr);
		gap: 2.25rem;
		min-width: 0;
	}
	section {
		display: grid;
		grid-template-columns: minmax(0, 1fr);
		gap: 0.75rem;
	}
	:is(section, .panel)[id] {
		scroll-margin-top: calc(var(--header-h) + var(--safe-top) + 4.5rem);
	}
	h2:focus {
		outline: none;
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
		color: var(--indigo);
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
	.panel > :global(:not(dialog)) {
		padding-block: 0.875rem;
	}
	.panel > :global(* + :not(dialog)) {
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
	.line > div:first-child {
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
	ul {
		padding-top: 0.5rem;
	}
	@media (min-width: 900px) {
		.columns {
			grid-template-columns: 11rem minmax(0, 1fr);
			gap: 4rem;
			padding-top: 0.75rem;
		}
		.all {
			gap: 3rem;
			max-width: 44rem;
		}
		.alone {
			margin-inline: auto;
		}
		:is(section, .panel)[id] {
			scroll-margin-top: calc(var(--header-h) + 1.5rem);
		}
	}
</style>
