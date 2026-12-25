<script lang="ts">
	import RefreshCw from '@lucide/svelte/icons/refresh-cw';
	import Upload from '@lucide/svelte/icons/upload';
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
	import { bytes, count, monthYear } from '$lib/format';
	import { uuid } from '$lib/id';
	import { profileHref } from '$lib/links';
	import { APP_VERSION } from '$lib/native';
	import { resource } from '$lib/resource.svelte';
	import { theme } from '$lib/stores/theme.svelte';
	import { toasts } from '$lib/stores/toasts.svelte';
	import { dialogs } from '$lib/stores/dialogs.svelte';
	import { social } from '$lib/stores/social.svelte';
	import Avatar from '$lib/components/Avatar.svelte';
	import Confirm from '$lib/components/Confirm.svelte';
	import ImportLibrary from '$lib/components/ImportLibrary.svelte';
	import FavoritesPicker from '$lib/components/FavoritesPicker.svelte';
	import Meta from '$lib/components/Meta.svelte';
	import SignInGate from '$lib/components/SignInGate.svelte';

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
	let confirming = $state<'everywhere' | 'delete' | null>(null);
	let picker = $state<HTMLInputElement>();

	$effect(() => {
		name = auth.username ?? '';
	});

	$effect(() => {
		if (card.data) about = { bio: card.data.bio, link: card.data.link ?? '', favorites: card.data.favorites };
	});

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

	const upload = (file: File | undefined) =>
		file &&
		run('avatar', async () => {
			auth.patchProfile({ avatarUrl: await uploadAvatar(file) });
			return 'Picture updated';
		});

	const shuffle = () =>
		run('avatar', async () => {
			const result = await saveAvatarSeed(uuid());
			if (!result.ok) throw new Error(result.message);
			auth.patchProfile({ avatarSeed: result.avatarSeed });
			return 'New pattern';
		});

	const clearPicture = () =>
		run('avatar', async () => {
			await removeAvatar();
			auth.patchProfile({ avatarUrl: null });
			return 'Picture removed';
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
			return 'Password changed';
		});
	};

	const saveAbout = (event: SubmitEvent) => {
		event.preventDefault();
		void run('about', async () => {
			const result = await saveProfile(about);
			if (!result.ok) throw new Error(result.message);
			about = { bio: result.bio, link: result.link ?? '', favorites: result.favorites };
			return 'Profile saved';
		});
	};

	const download = () =>
		run('export', async () => {
			const [data, { archive }] = await Promise.all([exportOwnData(), import('$lib/export')]);
			await saveFile(`tractatus-${auth.username}-${data.exportedAt.slice(0, 10)}.zip`, archive(data), 'application/zip');
			return 'Your archive is ready';
		});

	const unblock = (person: { userId: string; username: string }) =>
		run('blocks', async () => {
			await social.setBlock(person, false);
			blocks.reload();
		});

	async function signOut(scope: 'local' | 'global') {
		await auth.signOut(scope);
		toasts.show(scope === 'global' ? 'Signed out everywhere' : 'Signed out');
		await goto('/');
	}

	async function deleteAccount() {
		// The picture lives outside the database, and only this session may remove it.
		if (auth.profile?.avatarUrl) await removeAvatar().catch(() => {});
		const result = await deleteOwnAccount(auth.username!);
		if (!result.ok) throw new Error(result.message);
		await auth.forget();
		toasts.show('Your account is gone');
		await goto('/');
	}
</script>

<Meta title="Settings" description="Your account." noindex />

<SignInGate title="Settings" reason="Sign in to change your account.">
	{#if auth.profile && auth.username}
		{const profile = $derived(auth.profile)}
		<div class="shell page">
			<header class="pagehead">
				<div>
					<h1>Settings</h1>
					<p>Member since {monthYear(profile.joinedAt)}. <a class="link" href={profileHref(auth.username)}>View your profile</a></p>
				</div>
			</header>

			<section>
				<h2>Picture</h2>
				<div class="picture">
					<Avatar of={profile} size={72} eager />
					<div class="buttons">
						<input bind:this={picker} type="file" accept="image/*" hidden onchange={(e) => (upload(e.currentTarget.files?.[0]), (e.currentTarget.value = ''))} />
						<button type="button" class="btn" disabled={busy === 'avatar'} onclick={() => picker?.click()}><Upload size={15} />{busy === 'avatar' ? 'Working…' : 'Upload'}</button>
						{#if profile.avatarUrl}<button type="button" class="btn btn--quiet" disabled={busy === 'avatar'} onclick={clearPicture}>Remove</button>
						{:else}<button type="button" class="btn btn--quiet" disabled={busy === 'avatar'} onclick={shuffle}><RefreshCw size={15} />New pattern</button>{/if}
					</div>
				</div>
				{#if errors.avatar}<p class="alert" role="alert">{errors.avatar}</p>{/if}
			</section>

			<section>
				<h2>About you</h2>
				{#if card.data}
					<form class="about" onsubmit={saveAbout}>
						<label class="field">
							<span>Bio</span>
							<textarea class="input" rows="3" maxlength="300" placeholder="A line or two for your profile" bind:value={about.bio}></textarea>
						</label>
						<label class="field">
							<span>Link</span>
							<input class="input" type="text" inputmode="url" autocapitalize="none" spellcheck="false" maxlength="200" placeholder="example.com" bind:value={about.link} />
						</label>
						<div class="field">
							<span class="label">Favourite books</span>
							<FavoritesPicker bind:value={about.favorites} />
						</div>
						{#if errors.about}<p class="alert" role="alert">{errors.about}</p>{/if}
						<button type="submit" class="btn" disabled={busy === 'about'}>{busy === 'about' ? 'Saving…' : 'Save profile'}</button>
					</form>
				{:else}<p>{card.error || 'Loading…'}</p>{/if}
			</section>

			<section>
				<h2>Username</h2>
				<form onsubmit={rename}>
					<div class="row">
						<input class="input" aria-label="Username" autocomplete="username" autocapitalize="none" spellcheck="false" maxlength={USERNAME.max} bind:value={name} />
						<button type="submit" class="btn" disabled={busy === 'name' || name.trim().toLowerCase() === auth.username}>Rename</button>
					</div>
					<p class="help">You sign in with this name, and it is part of your links. Old links stop working.</p>
					{#if errors.name}<p class="alert" role="alert">{errors.name}</p>{/if}
				</form>
			</section>

			{#if hasPassword(auth.user)}
				<section>
					<h2>Password</h2>
					<form onsubmit={changePassword}>
						<input class="sr-only" type="text" autocomplete="username" value={auth.username} readonly tabindex="-1" aria-hidden="true" />
						<div class="row">
							<input class="input" type="password" aria-label="New password" placeholder="New password" autocomplete="new-password" minlength={PASSWORD.min} maxlength={PASSWORD.max} bind:value={password} />
							<button type="submit" class="btn" disabled={busy === 'password' || password.length < PASSWORD.min}>Change</button>
						</div>
						<p class="help">At least {PASSWORD.min} characters.</p>
						{#if errors.password}<p class="alert" role="alert">{errors.password}</p>{/if}
					</form>
				</section>
			{/if}

			<section>
				<h2>Recovery code</h2>
				<div>
					<p>
						{#if social.hasRecoveryCode}You have one. It resets your password once if you forget it.
						{:else}There is no email on your account, so without a recovery code a forgotten password means a lost account.{/if}
					</p>
					<button type="button" class={['btn', { 'btn--primary': !social.hasRecoveryCode }]} onclick={() => (dialogs.recovery = true)}>{social.hasRecoveryCode ? 'Replace it' : 'Get a recovery code'}</button>
				</div>
			</section>

			<section>
				<h2>Theme</h2>
				<button type="button" class="btn" onclick={() => theme.toggle()}>{theme.light ? 'Switch to dark' : 'Switch to light'}</button>
			</section>

			<section>
				<h2>Your data</h2>
				<div>
				{#if usage.data}
					<p>{count(usage.data.essays, 'essay')}, {count(usage.data.logs, 'diary entry', 'diary entries')} and {count(usage.data.shelf, 'book')} on your shelf. About {bytes(usage.data.estimatedBytes)}.</p>
				{:else}<p>{usage.error || 'Counting…'}</p>{/if}
					<button type="button" class="btn" disabled={busy === 'export'} onclick={download}>{busy === 'export' ? 'Packing…' : 'Download everything'}</button>
					<p class="help">A zip with your essays and drafts as markdown, your diary and shelf as spreadsheets, and the rest, lists included, as JSON.</p>
					{#if errors.export}<p class="alert" role="alert">{errors.export}</p>{/if}
				</div>
			</section>

			<section id="import" {@attach (node) => { if (location.hash === '#import') node.scrollIntoView(); }}>
				<h2>Import your reading</h2>
				<ImportLibrary ondone={() => usage.reload()} />
			</section>

			{#if blocks.data?.length}
				<section>
					<h2>Blocked readers</h2>
					<ul>
						{#each blocks.data as person (person.userId)}
							<li><Avatar of={person} size={28} /><span>{person.username}</span><button type="button" class="btn btn--quiet" disabled={busy === 'blocks'} onclick={() => unblock(person)}>Unblock</button></li>
						{/each}
					</ul>
					{#if errors.blocks}<p class="alert" role="alert">{errors.blocks}</p>{/if}
				</section>
			{/if}

			<section>
				<h2>Session</h2>
				<div class="buttons">
					<button type="button" class="btn" onclick={() => signOut('local')}>Sign out</button>
					<button type="button" class="btn btn--quiet" onclick={() => (confirming = 'everywhere')}>Sign out everywhere</button>
				</div>
			</section>

			<section>
				<h2>Delete account</h2>
				<div>
					<p>Removes your essays, diary, shelf, lists, comments and name. There is no way back.</p>
					<button type="button" class="btn btn--danger" onclick={() => (confirming = 'delete')}>Delete account</button>
				</div>
			</section>
			<p class="version">Tractatus {APP_VERSION}</p>
		</div>

		{#if confirming === 'everywhere'}
			<Confirm title="Sign out everywhere?" body="Every browser and phone signed in to this account will need your password again." action="Sign out" onconfirm={() => signOut('global')} onclose={() => (confirming = null)} />
		{:else if confirming === 'delete'}
			<Confirm title="Delete your account?" body="Your essays, diary, shelf, lists, comments and name will be erased now, for everyone." action="Delete everything" phrase={auth.username} onconfirm={deleteAccount} onclose={() => (confirming = null)} />
		{/if}
	{/if}
</SignInGate>

<style>
	.page {
		max-width: 52rem;
	}
	section {
		display: grid;
		gap: 0.75rem;
		padding-block: 1.5rem;
		border-top: 1px solid var(--rule);
	}
	#import {
		scroll-margin-top: calc(var(--header-h) + 1rem);
	}
	h2 {
		font-size: 1.0625rem;
	}
	section p {
		color: var(--muted);
	}
	section p.help {
		color: var(--hint);
	}
	section .alert {
		margin-top: 0.75rem;
		color: var(--danger);
	}
	.about {
		display: grid;
		gap: 1rem;
	}
	section li {
		display: flex;
		align-items: center;
		gap: 0.75rem;
		padding-block: 0.375rem;
	}
	section li button {
		margin-left: auto;
	}
	.picture,
	.buttons,
	.row {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		gap: 0.5rem;
	}
	.picture {
		gap: 1.25rem;
	}
	.row {
		flex-wrap: nowrap;
	}
	section .btn {
		justify-self: start;
	}
	section div > p + .btn {
		margin-top: 0.875rem;
	}
	.version {
		padding-top: 1rem;
		border-top: 1px solid var(--rule);
		font: 0.6875rem var(--mono);
		color: var(--hint);
	}
	@media (min-width: 900px) {
		section {
			grid-template-columns: 13rem minmax(0, 1fr);
			column-gap: 3rem;
			padding-block: 1.75rem;
		}
		section > :global(:not(h2)) {
			grid-column: 2;
		}
	}
</style>
