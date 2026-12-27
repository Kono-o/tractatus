<script lang="ts">
	import Meta from '$lib/components/Meta.svelte';
	import { ISSUES } from '$lib/maker';
	import Paper from '$lib/components/Paper.svelte';
</script>

<Meta title="Privacy" image="/api/og?of=privacy" description="What Tractatus keeps about you, who can see it, and how to remove it." />
<Paper title="Privacy" updated="26 December 2026">
	<p>In short: we keep what you write and what you do here, and nothing that says who you are elsewhere. There are no ads, no analytics and no trackers, and we do not sell data.</p>

	<h2>What we keep</h2>
	<ul>
		<li>Your username and a scrambled form of your password. We do not ask for your name, email address or phone number.</li>
		<li>The last five usernames you had before, so that links with them still lead to you.</li>
		<li>Your essays and drafts, with up to fifty earlier versions of each, the pictures you add to them, your diary, shelf, lists, reading goals, profile text and picture.</li>
		<li>Your follows, likes, saved essays, comments, blocks and reports.</li>
		<li>If you make a recovery code, a scrambled form of it.</li>
		<li>If you turn on two-factor authentication, the key your authenticator app makes its codes from.</li>
		<li>For each browser and phone you are signed in on, what it calls itself, its IP address, and when it was last used. You see them in the settings, and can sign them out there.</li>
		<li>Technical logs kept by the companies that host the site. These include IP addresses. When a page breaks we also log the error, without your username.</li>
	</ul>

	<h2>Who can see it</h2>
	<p>Anyone on the internet can see your profile, published essays, diary entries, public lists, reading goals, comments, and whom you follow. Search engines can too. The number of books on your shelf is public.</p>
	<p>Drafts and earlier versions, private lists, the essays you save, the books on your shelf, your notifications and your list of blocked readers are shown only to you. The person you like or follow is told that it was you. People you block or report are not told.</p>
	<p>A picture you upload can be opened by anyone who has its address, even while the essay is a draft. We remove the location and camera details from it first. A picture that no essay has used for a month is deleted.</p>
	<p>Those who run the site can reach the database, and read reported content in order to deal with it.</p>

	<h2>On your device</h2>
	<p>We set no cookies. Your browser stores your sign-in, your theme and text size, copies of drafts and reviews you are working on, your last few searches, and recently opened pages so they work offline. Signing out removes the sign-in and your searches.</p>

	<h2>Other companies</h2>
	<ul>
		<li>A song, a video or a post inside an essay comes from the site it lives on, such as Spotify or YouTube. A video is only loaded when you press it; its still picture, players and posts load as you scroll near them, and that site then sees your visit.</li>
		<li><strong>Supabase</strong> hosts the database and sign-in.</li>
		<li><strong>Vercel</strong> hosts the website.</li>
		<li><strong>Cloudflare</strong> stores the pictures you upload.</li>
		<li><strong>Open Library</strong> provides book details. Your browser loads covers straight from it, so it sees your IP address.</li>
	</ul>
	<p>An essay can include pictures from other websites. Opening it loads them from there, and that website sees your IP address.</p>

	<h2>Taking it with you, or away</h2>
	<p><a href="/settings">Settings</a> lets you download everything and delete your account. Deleting removes your essays, diary, shelf, lists, comments, likes, follows and profile picture straight away. Pictures you added to essays stay in storage, under a random name, until they are cleared by hand. If something you wrote was reported, a copy stays with the report. Hosting backups may hold older copies for a short time.</p>

	<h2>Questions</h2>
	<p>Ask on <a href={ISSUES} target="_blank" rel="noopener">GitHub</a>. Issues there are public, so leave out anything private. If this page changes in a way that matters, the date at the top will change too.</p>
</Paper>
