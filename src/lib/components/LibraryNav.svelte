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
		margin-top: 0.125rem;
	}
	@media (max-width: 599px) {
		.library {
			justify-content: space-between;
			gap: 0;
		}
		a {
			padding-inline: clamp(0.5rem, 3vw, 0.875rem);
			font-size: clamp(0.8125rem, 3.8vw, 0.9375rem);
		}
	}
	@media (min-width: 900px) {
		.library { padding-top: 0.75rem; }
	}
</style>
