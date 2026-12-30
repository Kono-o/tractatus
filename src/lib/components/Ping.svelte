<script lang="ts">
	import { cubicOut } from 'svelte/easing';
	import { prefersReducedMotion } from 'svelte/motion';
	import AppIcon from './AppIcon.svelte';
	import { fly } from 'svelte/transition';
	import { goto } from '$app/navigation';
	import { dialogs } from '$lib/stores/dialogs.svelte';
	import { ping } from '$lib/stores/ping.svelte';

	/** A notification for whoever is looking at the app already. Pressed it leads to what it is about, and pushed up it goes. */
	let broken = $state('');
	let pull = $state<{ from: number; by: number } | null>(null);
	/** The press that ends a pull is not meant for what is under it. */
	let pulled = false;

	function open(event: MouseEvent, path: string) {
		event.preventDefault();
		if (pulled) return void (pulled = false);
		ping.drop();
		dialogs.closeAll();
		void goto(path);
	}
	function end() {
		if (!pull) return;
		pulled = Math.abs(pull.by) > 6;
		if (pull.by < -24) ping.drop();
		else ping.release();
		pull = null;
	}
	const ms = (n: number) => (prefersReducedMotion.current ? 0 : n);
</script>

<div class="top" aria-live="polite">
	{#if ping.now}
		{const news = $derived(ping.now)}
		{#key news.tag}
			<!-- eslint-disable-next-line svelte/no-navigation-without-resolve -->
			<a
				href={news.path} draggable="false" class={{ held: pull }}
				style:translate={pull ? `0 ${Math.min(pull.by, 10)}px` : undefined}
				in:fly={{ y: -90, duration: ms(420), easing: cubicOut }} out:fly={{ y: -90, duration: ms(260) }}
				onclick={(e) => open(e, news.path)}
				onpointerenter={(e) => e.pointerType === 'mouse' && ping.hold()} onpointerleave={(e) => e.pointerType === 'mouse' && ping.release()}
				onpointerdown={(e) => {
					if (e.pointerType === 'mouse') return;
					pulled = false;
					pull = { from: e.clientY, by: 0 };
					ping.hold();
				}}
				onpointermove={(e) => pull && (pull = { ...pull, by: e.clientY - pull.from })}
				onpointerup={end} onpointercancel={end}
			>
				{#if news.face && broken !== news.face}<img src={news.face} alt="" width="40" height="40" onerror={() => (broken = news.face)} />{:else}<AppIcon size="2.5rem" />{/if}
				<span><b>{news.title}</b>{#if news.body}{#key news.n}<span class="said">{news.body}</span>{/key}{/if}</span>
			</a>
		{/key}
	{/if}
</div>

<style>
	.top {
		position: fixed;
		z-index: 70;
		top: calc(var(--safe-top) + 0.625rem);
		left: 50%;
		translate: -50%;
		display: grid;
		width: min(24rem, 100vw - 1.25rem);
		pointer-events: none;
	}
	a {
		grid-area: 1 / 1;
		display: flex;
		align-items: center;
		gap: 0.75rem;
		min-height: 4rem;
		padding: 0.75rem 1.125rem 0.75rem 0.75rem;
		border-radius: 1.375rem;
		background: var(--card);
		color: var(--ink);
		box-shadow: var(--shadow);
		pointer-events: auto;
		touch-action: none;
		user-select: none;
		transition: translate 0.3s var(--ease);
	}
	:global(.dark) a {
		background: var(--chosen);
	}
	.held {
		transition: none;
	}
	img {
		flex: none;
		width: 2.5rem;
		height: 2.5rem;
		border-radius: 50%;
		object-fit: cover;
		background: var(--btn);
	}
	a > span {
		min-width: 0;
		flex: 1;
	}
	b {
		display: block;
		overflow: hidden;
		font: 560 0.875rem/1.35 var(--ui);
		text-overflow: ellipsis;
		white-space: nowrap;
	}
	.said {
		display: -webkit-box;
		overflow: hidden;
		-webkit-box-orient: vertical;
		-webkit-line-clamp: 2;
		line-clamp: 2;
		font: 400 0.875rem/1.35 var(--ui);
		color: var(--muted);
		overflow-wrap: anywhere;
		animation: said 0.3s var(--ease);
	}
	@keyframes said {
		from {
			opacity: 0;
			translate: 0 6px;
		}
	}
	@media (min-width: 900px) {
		.top {
			left: auto;
			right: 1.25rem;
			translate: none;
			top: 4.75rem;
		}
	}
</style>
