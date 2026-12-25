<script lang="ts">
	import { page } from '$app/state';
	import { auth } from '$lib/api/auth.svelte';
	import { profileHref } from '$lib/links';

	const links = $derived([
		{ label: 'Profile', href: auth.username ? profileHref(auth.username) : '/settings' },
		{ label: 'Diary', href: '/diary' },
		{ label: 'Lists', href: '/lists' },
		{ label: 'Shelf', href: '/shelf' },
		{ label: 'Essays', href: '/write' }
	]);
</script>

<nav aria-label="Your library" class="tabs library">
	{#each links as link (link.label)}
		<a href={link.href} aria-label={link.label === 'Lists' ? 'Your lists' : undefined}
			aria-current={page.url.pathname === link.href ? 'page' : undefined}>{link.label}{#if page.url.pathname === link.href}<i></i>{/if}</a>
	{/each}
</nav>

<style>
	.library {
		justify-content: space-between;
		gap: 0.25rem;
		overflow: visible;
		view-transition-name: rooms;
	}
	a {
		position: relative;
		padding-inline: 0.125rem;
		font-size: clamp(0.8125rem, 3.7vw, 0.9375rem);
	}
	/* Each room is its own page, so the underline crosses over with the page transition. */
	.library::after {
		display: none;
	}
	.library > a[aria-current] {
		border-color: transparent;
	}
	i {
		position: absolute;
		inset: auto 0 -2px;
		height: 2px;
		border-radius: 2px;
		background: var(--accent);
		view-transition-name: room;
	}
	@media (min-width: 900px) {
		.library {
			justify-content: start;
			gap: 2rem;
			padding-top: 0.5rem;
		}
	}
</style>
