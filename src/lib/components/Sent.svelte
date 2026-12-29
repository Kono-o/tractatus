<script lang="ts">
	import type { Ref } from '$lib/api/schema';
	import { count, readTime } from '$lib/format';
	import { refHref } from '$lib/refs';
	import { glowOf, moodOf } from '$lib/stores/hues.svelte';
	import { theme } from '$lib/stores/theme.svelte';
	import Avatar from './Avatar.svelte';
	import Linked from './Linked.svelte';
	import RefCard from './RefCard.svelte';
	import Stars from './Stars.svelte';
	import Still from './Still.svelte';

	/**
	 * Something sent to somebody: the picture that goes with a link to it, made for a conversation. The
	 * thing lies on its paper above the words. In
	 * half the width, when several were sent at once, only the name is left.
	 */
	let { of, quiet = false }: { of: Ref; /** From a stranger. */ quiet?: boolean } = $props();
	const href = $derived(refHref(of));
	const passage = $derived(of.gone ? null : of.kind === 'comment' ? of.body : 'quote' in of ? of.quote : null);
	const glow = $derived.by(() => {
		const mood = moodOf(of);
		return mood && glowOf(mood, theme.light);
	});
</script>

{#snippet by(username: string, note = '')}
	<span class="by">{#if !of.gone && 'author' in of}<Avatar of={of.author} size={20} />{/if}<span>@{username}</span>{#if note}<small>{note}</small>{/if}</span>
{/snippet}

{#if of.gone}<RefCard {of} />
{:else if of.kind === 'link'}<Linked {of} {quiet} />
{:else}
	<div class={['sent', of.kind, { quoting: passage }]} style:--glow={glow?.[0]} style:--hot={glow?.[1]}>
		<a {href} draggable="false">
			<span class="scene"><Still {of} whole /></span>
			<span class="words">
				{#if of.kind === 'essay'}
					<b>{of.title || 'Untitled'}</b>
					{#if of.cover && of.excerpt && !passage}<span class="more">{of.excerpt}</span>{/if}
					{@render by(of.author.username, readTime(of.wordCount))}
				{:else if of.kind === 'log'}
					{#if of.rating}<Stars value={of.rating} size={14} />{/if}
					{#if of.review && !passage}<span class="more said">{of.review}</span><small class="about">{of.title}{of.bookAuthor ? `, ${of.bookAuthor}` : ''}</small>
					{:else}<b>{of.title}</b>{#if of.bookAuthor}<small class="about">{of.bookAuthor}</small>{/if}{/if}
					{@render by(of.author.username, 'Review')}
				{:else if of.kind === 'list'}
					<b>{of.title}</b>
					{@render by(of.author.username, count(of.bookCount, 'book'))}
				{:else if of.kind === 'comment'}
					{@render by(of.author.username)}
					<small class="about">Comment on {of.title || 'an essay'}</small>
				{:else if of.kind === 'reader'}
					<span class="face"><Avatar of={of.author} size={64} /></span>
					<b class="name">@{of.author.username}</b>
					<span class="more">{of.bio || 'Reader'}</span>
				{:else}
					<b>{of.title}</b>
					<small class="about">{of.bookAuthor ?? 'Book'}</small>
				{/if}
			</span>
		</a>
	</div>
{/if}

<style>
	.sent {
		height: 100%;
		container-type: inline-size;
	}
	/* It stands in a little of its own light, which comes from below the words. */
	a {
		display: flex;
		flex-direction: column;
		height: 100%;
		padding: 0.375rem;
		border-radius: 1.375rem;
		background:
			radial-gradient(90% 6.5rem at 76% 100%, var(--hot, transparent), transparent),
			radial-gradient(130% 9rem at 24% 100%, var(--glow, transparent), transparent),
			var(--surf);
		text-align: left;
		color: inherit;
		text-decoration: none;
		-webkit-user-drag: none;
	}
	.scene {
		display: block;
		flex: none;
		aspect-ratio: 4 / 3;
		border-radius: 1rem;
		overflow: hidden;
	}
	.book .scene { aspect-ratio: 5 / 4; }
	.essay .scene, .log .scene, .list .scene { aspect-ratio: 7 / 5; }
	.reader .scene { aspect-ratio: 5 / 2; }
	.quoting .scene { aspect-ratio: auto; }
	.words {
		flex: 1;
		display: flex;
		flex-direction: column;
		align-items: start;
		gap: 0.3125rem;
		min-width: 0;
		padding: 0.6875rem 0.5rem 0.4375rem;
	}
	b,
	.more,
	.about {
		max-width: 100%;
		display: -webkit-box;
		-webkit-box-orient: vertical;
		-webkit-line-clamp: 3;
		line-clamp: 3;
		overflow: hidden;
		overflow-wrap: anywhere;
	}
	b {
		font: 430 1.25rem/1.16 var(--title);
		letter-spacing: -0.018em;
		text-wrap: balance;
		color: var(--ink);
	}
	.name {
		font: 560 1.0625rem/1.25 var(--ui);
		letter-spacing: 0;
	}
	/* Over the edge of the paper, as on their own page. */
	.face {
		position: relative;
		margin: -2.875rem 0 0.125rem;
		border-radius: 50%;
		box-shadow: 0 0 0 0.25rem var(--surf);
	}
	.more {
		-webkit-line-clamp: 2;
		line-clamp: 2;
		font: 400 0.9375rem/1.4 var(--text);
		color: var(--muted);
	}
	.said {
		-webkit-line-clamp: 4;
		line-clamp: 4;
		font-size: 1.0625rem;
		line-height: 1.36;
		color: var(--ink);
	}
	small {
		font: 400 0.8125rem/1.4 var(--ui);
		color: var(--muted);
	}
	.about {
		-webkit-line-clamp: 2;
		line-clamp: 2;
	}
	.by {
		display: flex;
		align-items: center;
		gap: 0.4375rem;
		width: 100%;
		min-width: 0;
		margin-top: auto;
		padding-top: 0.1875rem;
		font: 500 0.8125rem/1.4 var(--ui);
		color: var(--ink);
	}
	.by > span:not(:global(.avatar)) {
		overflow: hidden;
		text-overflow: ellipsis;
		white-space: nowrap;
	}
	.by small {
		flex: none;
		margin-left: auto;
	}

	/* Beside another one. */
	@container (max-width: 11rem) {
		.sent > a {
			border-radius: 1.125rem;
			padding: 0.3125rem;
		}
		.sent .scene {
			aspect-ratio: 1;
			border-radius: 0.8125rem;
		}
		.words {
			gap: 0.1875rem;
			padding: 0.5rem 0.3125rem 0.3125rem;
		}
		b {
			-webkit-line-clamp: 2;
			line-clamp: 2;
			font-size: 1rem;
		}
		.name {
			font-size: 0.875rem;
		}
		.more,
		.by small,
		.by :global(.avatar) {
			display: none;
		}
		.about {
			display: block;
			text-overflow: ellipsis;
			white-space: nowrap;
		}
		.by {
			font-weight: 400;
			color: var(--muted);
		}
	}
</style>
