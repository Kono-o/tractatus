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
			aria-current={page.url.pathname === link.href ? 'page' : undefined}>{link.label}</a>
	{/each}
</nav>

<style>
	.library {
		justify-content: space-between;
		gap: 0.25rem;
	}
	a { padding-inline: 0.125rem; font-size: clamp(0.75rem, 3.35vw, 0.875rem); }
	@media (min-width: 900px) {
		.library {
			justify-content: start;
			gap: 2rem;
			padding-top: 0.5rem;
		}
	}
</style>
