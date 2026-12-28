<script lang="ts">
	import type { Component } from 'svelte';
	import { onMount } from 'svelte';
	import { prefersReducedMotion } from 'svelte/motion';

	/** The way about a long page: beside it on a wide screen, and on a phone a strip that stays under the header. */
	let { name, of }: { name: string; of: { id: string; label: string; icon: Component<{ size?: number; strokeWidth?: number }>; alert?: string }[] } = $props();

	let now = $state('');
	let strip = $state<HTMLElement>();
	/** On the way to a section that was asked for, the ones it passes are not where one is. */
	let heading = '';

	/** The last one whose top has come up to where one reads. The end of the page belongs to the last. */
	function look() {
		if (heading) return;
		const line = innerHeight * 0.3;
		const end = scrollY > 0 && scrollY + innerHeight >= document.documentElement.scrollHeight - 4;
		now = (end ? of.at(-1) : of.findLast(({ id }) => (document.getElementById(id)?.getBoundingClientRect().top ?? Infinity) < line))?.id ?? of[0].id;
	}
	onMount(look);
	$effect(() => {
		const [bar, chip] = [strip, strip?.querySelector<HTMLElement>(`[href="#${now}"]`)];
		// By hand, since scrollIntoView would move the page as well.
		if (bar && chip) bar.scrollTo({ left: chip.offsetLeft - (bar.clientWidth - chip.offsetWidth) / 2, behavior: prefersReducedMotion.current ? 'auto' : 'smooth' });
	});

	function go(event: MouseEvent, id: string) {
		const section = document.getElementById(id);
		if (!section || event.metaKey || event.ctrlKey) return;
		event.preventDefault();
		now = heading = id;
		history.replaceState(history.state, '', `#${id}`);
		section.scrollIntoView({ behavior: prefersReducedMotion.current ? 'auto' : 'smooth' });
		section.querySelector<HTMLElement>('h2')?.focus({ preventScroll: true });
		// Where it is already there, nothing scrolls and nothing ends.
		setTimeout(() => heading === id && (heading = ''), 900);
	}
</script>

<svelte:window onscroll={look} onscrollend={() => ((heading = ''), look())} />

<nav aria-label={name}>
	<div bind:this={strip}>
		{#each of as { id, label, icon: Icon, alert } (id)}
			<a href="#{id}" aria-current={now === id ? 'true' : undefined} onclick={(event) => go(event, id)}><Icon size={16} strokeWidth={1.75} />{label}{#if alert}<i title={alert}><span class="sr-only">{alert}</span></i>{/if}</a>
		{/each}
	</div>
</nav>

<style>
	nav {
		position: sticky;
		top: calc(var(--header-h) + var(--safe-top) + 0.25rem);
		z-index: 11;
		min-width: 0;
	}
	div {
		position: relative;
		isolation: isolate;
		display: flex;
		gap: 0.125rem;
		padding: 0.25rem;
		border-radius: 99px;
		overflow-x: auto;
		scrollbar-width: none;
		background: var(--card);
		box-shadow: 0 0 0 1px var(--rule), 0 0.5rem 1.5rem -0.75rem rgb(0 0 0 / 0.4);
		anchor-scope: --section;
	}
	a {
		position: relative;
		display: flex;
		flex: none;
		align-items: center;
		gap: 0.5rem;
		min-height: 2.5rem;
		padding-inline: 0.875rem;
		border-radius: 99px;
		font: 500 0.875rem/1.3 var(--ui);
		color: var(--hint);
		transition: color 0.25s;
	}
	a:hover,
	a[aria-current] {
		color: var(--ink);
	}
	a[aria-current] {
		background: var(--btn);
	}
	i {
		width: 0.4375rem;
		height: 0.4375rem;
		border-radius: 50%;
		background: var(--heart);
	}
	/* What marks the one it is at slides there from the one before. */
	@supports (left: anchor(left)) and (anchor-scope: --section) {
		a[aria-current] {
			anchor-name: --section;
			background: none;
		}
		div:has([aria-current])::after {
			content: '';
			position: absolute;
			z-index: -1;
			position-anchor: --section;
			inset: anchor(top) anchor(right) anchor(bottom) anchor(left);
			border-radius: 99px;
			background: var(--btn);
			transition: inset 0.42s var(--spring);
		}
	}
	@media (min-width: 900px) {
		nav {
			top: calc(var(--header-h) + 1.5rem);
			align-self: start;
		}
		div {
			display: grid;
			padding: 0;
			margin-inline: -0.875rem 0;
			border-radius: 0;
			overflow: visible;
			background: none;
			box-shadow: none;
		}
		i {
			margin-left: auto;
		}
	}
</style>
