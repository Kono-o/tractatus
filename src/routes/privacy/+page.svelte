<script lang="ts">
	import Cloud from '@lucide/svelte/icons/cloud';
	import Database from '@lucide/svelte/icons/database';
	import Globe from '@lucide/svelte/icons/globe';
	import Landmark from '@lucide/svelte/icons/landmark';
	import LibraryBig from '@lucide/svelte/icons/library-big';
	import Clause from '$lib/components/Clause.svelte';
	import Eye from '$lib/components/Eye.svelte';
	import Meta from '$lib/components/Meta.svelte';
	import Paper from '$lib/components/Paper.svelte';
	import Says from '$lib/components/Says.svelte';
	import { ISSUES } from '$lib/maker';

	const WHO = [
		{ open: 1, name: 'Everyone', hue: 'aqua', line: 'Search engines too.', things: ['Your profile and username', 'Published essays', 'Diary entries, ratings and reviews', 'Comments', 'Public lists and reading goals', 'Whom you follow, and who follows you', 'How many books are on your shelf'] },
		{ open: 0.5, name: 'Those you write to', hue: 'sky', line: 'And nobody else here.', things: ['Your messages', 'What you attach to them', 'That you have read theirs', 'Who is in a group with you'] },
		{ open: 0, name: 'Only you', hue: 'lilac', line: 'When you are signed in.', things: ['Drafts and earlier versions', 'The books on your shelf', 'Private lists', 'Saved essays', 'Your stats, and time spent here', 'Notifications', 'Whom you blocked', 'Your devices'] }
	];
	const OTHERS = [
		{ icon: Database, hue: 'sage', name: 'Supabase', line: 'Hosts the database and signs you in.' },
		{ icon: Globe, hue: 'sky', name: 'Vercel', line: 'Hosts the website.' },
		{ icon: Cloud, hue: 'indigo', name: 'Cloudflare', line: 'Stores the pictures you upload.' },
		{ icon: LibraryBig, hue: 'aqua', name: 'Open Library', line: 'Knows the books. Covers load straight from it, so it sees your IP address.' },
		{ icon: Landmark, hue: 'lilac', name: 'Wikimedia', line: 'Has the portraits of writers. Our server asks for them, so it learns nothing about you.' }
	];
</script>

<Meta title="Privacy" image="/api/og?of=privacy" description="What Tractatus keeps about you, who can see it, and how to remove it." />
<Paper title="Privacy" updated="29 December 2026" open={0}>
	{#snippet lead()}We keep what you write and what you do here, and nothing that says who you are elsewhere. There are no ads, no analytics and no trackers, and we do not sell data.{/snippet}

	<Clause n={1} title="Who can see what" wide>
		<div class="who">
			{#each WHO as { open, name, hue, line, things } (name)}
				<div data-hue={hue}>
					<Eye {open} from={0} size={52} stroke={1.5} />
					<h3>{name}</h3>
					<small>{line}</small>
					<ul>{#each things as thing (thing)}<li>{thing}</li>{/each}</ul>
				</div>
			{/each}
		</div>
		<div class="says">
			<Says n="1.1">The person you like, follow, mention or quote is told that it was you. If you like a comment on your own essay or review, everyone can see that you do. People you block or report are not told.</Says>
			<Says n="1.2">Those who run the site can reach the database. They read what was reported, in order to deal with it.</Says>
		</div>
	</Clause>

	<Clause n={2} title="What we keep">
		<Says n="2.1">Your username, the last five you had before it, and a scrambled form of your password. We do not ask for your name, email address or phone number.</Says>
		<Says n="2.2">Your essays and drafts, with up to fifty earlier versions of each, the pictures you add, your diary, shelf, lists, reading goals, profile text and picture.</Says>
		<Says n="2.3">Your follows, likes, saved essays, comments, messages, blocks and reports.</Says>
		<Says n="2.4">How many seconds a day you read essays and write here, and which essays by others you read, for <a href="/stats">your stats</a>. Writers see how many people read them, never who. <a href="/settings#stats">Settings</a> stops the counting and deletes what was counted.</Says>
		<Says n="2.5">Your stats for a year, open to anyone with the link, if you choose to share them. Your followers then also see it on their feed. Messages and whom you talk to are left out. You can stop sharing at any time.</Says>
		<Says n="2.6">A scrambled form of your recovery code, if you made one, and the key of your authenticator app, if you turned on two-factor authentication.</Says>
		<Says n="2.7">For each device you are signed in on, what it calls itself, its IP address and when it was last used. <a href="/settings#devices">Settings</a> shows them, and signs them out.</Says>
		<Says n="2.8">If you allow notifications, an address at the push service of your browser or phone, which belongs to Google, Mozilla, Apple or Microsoft. They carry what we send there and see when, but it is encrypted and they cannot read it. <a href="/settings#device">Settings</a> turns them off and deletes the address.</Says>
		<Says n="2.9">Technical logs of the companies that host the site, with IP addresses in them. When a page breaks we also log the error, without your username.</Says>
	</Clause>

	<Clause n={3} title="Messages">
		<Says n="3.1">Messages are encrypted on their way and where they are stored, but not from end to end. The database can be read by those who run it, so do not send passwords or anything of that kind.</Says>
		<Says n="3.2">A message you unsend is gone for everyone in the conversation. They may have read it before, there or in a notification. Deleting a conversation removes it for you, and the others keep theirs.</Says>
		<Says n="3.3">If you report a message, that one message is copied to the report. Nothing else of the conversation is.</Says>
		<Says n="3.4"><a href="/settings#privacy">Settings</a> has who may write to you. Pictures and links from somebody you have not accepted yet do not load.</Says>
	</Clause>

	<Clause n={4} title="Pictures and links">
		<Says n="4.1">A picture you upload can be opened by anyone who has its address, even while the essay is a draft. We remove the location and camera details first. One that no essay has used for a month is deleted.</Says>
		<Says n="4.2">Songs, videos, posts and pictures from other sites load from those sites, which then see your IP address. Players and posts load as you come near them, and a video only when you press it.</Says>
		<Says n="4.3">When you paste a link, our server opens the page once to read its title and picture. The page does not learn that it was you.</Says>
	</Clause>

	<Clause n={5} title="On your device">
		<Says n="5.1">We set no cookies. Your browser stores your sign-in, how you set up the app, drafts you are working on and your last few searches. So that Tractatus works offline, it also keeps copies of what you opened lately, your diary, shelf, saved essays and messages, and what you did while offline until it is sent.</Says>
		<Says n="5.2">Signing out removes the sign-in, your searches and those copies.</Says>
	</Clause>

	<Clause n={6} title="Who else is involved" wide>
		<ul class="others">
			{#each OTHERS as { icon: Icon, hue, name, line } (name)}<li data-hue={hue}><span class="tile"><Icon size={18} strokeWidth={1.75} /></span><div><b>{name}</b><p>{line}</p></div></li>{/each}
		</ul>
	</Clause>

	<Clause n={7} title="Taking it with you, or away">
		<Says n="7.1"><a href="/settings#data">Settings</a> lets you download everything, as files that open anywhere.</Says>
		<Says n="7.2">You can delete your account there too. Your essays, diary, shelf, lists, comments, messages, likes, follows and profile picture are gone straight away.</Says>
		<Says n="7.3">Pictures you added to essays stay in storage, under a random name, until they are cleared by hand. If something you wrote was reported, a copy stays with the report. Backups may hold older copies for a short time.</Says>
	</Clause>

	<Clause n={8} title="Questions">
		<Says n="8.1">Ask on <a href={ISSUES} target="_blank" rel="noopener">GitHub</a>. Issues there are public, so leave out anything private.</Says>
		<Says n="8.2">If this page changes in a way that matters, the date at the top changes too.</Says>
	</Clause>
</Paper>

<style>
	.who {
		display: grid;
		gap: 0.75rem;
	}
	.who > div {
		padding: 1.125rem 1.375rem 1.375rem;
		border-radius: 1.5rem;
		background: linear-gradient(170deg, color-mix(in srgb, var(--hue) 13%, var(--surf)), var(--surf) 55%);
	}
	.who :global(svg) {
		display: block;
		margin: -0.25rem 0 0.25rem -0.25rem;
		color: var(--hue);
	}
	h3 {
		font: 430 1.375rem/1.2 var(--title);
		letter-spacing: -0.02em;
	}
	small {
		font-size: 0.875rem;
		color: var(--hint);
	}
	.who ul {
		display: grid;
		gap: 0.4375rem;
		margin-top: 0.875rem;
		font-size: 0.9375rem;
		line-height: 1.35;
		color: var(--muted);
	}
	.says {
		display: grid;
		gap: 0.875rem;
		margin-top: 0.5rem;
	}
	.others {
		display: grid;
		gap: 0.5rem;
	}
	.others li {
		display: flex;
		align-items: center;
		gap: 0.875rem;
		padding: 0.875rem 1rem;
		border-radius: 1.25rem;
		background: var(--surf);
	}
	b {
		font: 540 0.9375rem/1.4 var(--ui);
	}
	.others p {
		font-size: 0.875rem;
		line-height: 1.4;
		color: var(--hint);
	}
	@media (min-width: 700px) {
		.who {
			grid-template-columns: repeat(3, minmax(0, 1fr));
		}
		.others {
			grid-template-columns: 1fr 1fr;
		}
	}
	@media (min-width: 900px) {
		.says {
			grid-template-columns: 1fr 1fr;
			gap: 2.5rem;
			margin-top: 1rem;
		}
	}
</style>
