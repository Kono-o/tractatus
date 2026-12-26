<script lang="ts">
	import { onMount } from 'svelte';
	import { Spring } from 'svelte/motion';
	import { buzz } from '$lib/touch';
	import Eye from './Eye.svelte';

	/** Pulled down from the top of a page, the eye comes out from behind the bar, opens, and reads it again. */
	let { onrefresh, enabled = true }: { onrefresh: () => Promise<unknown>; enabled?: boolean } = $props();

	/** How far it has to come for letting go to mean something. */
	const FAR = 68;
	const pulled = new Spring(0, { stiffness: 0.2, damping: 0.8 });
	let busy = $state(false);
	let held = $state(false);
	const share = $derived(Math.min(1, pulled.current / FAR));

	async function refresh() {
		busy = true;
		buzz('tap');
		pulled.target = FAR * 0.86;
		// An answer that comes at once would look like nothing had happened.
		await Promise.all([onrefresh(), new Promise((done) => setTimeout(done, 650))]).catch(() => {});
		busy = false;
		pulled.target = 0;
	}

	onMount(() => {
		if (!matchMedia('(pointer: coarse)').matches) return;
		let start: { x: number; y: number } | null = null;
		let ready = false;
		const down = (e: TouchEvent) => {
			start = null;
			if (!enabled || busy || e.touches.length > 1 || scrollY > 0) return;
			// Something under the finger may have its own way of being pulled.
			if ((e.target as Element).closest('dialog, [popover], input, textarea, [contenteditable], [data-no-pull]')) return;
			start = { x: e.touches[0].clientX, y: e.touches[0].clientY };
		};
		const move = (e: TouchEvent) => {
			if (!start) return;
			const [dx, dy] = [e.touches[0].clientX - start.x, e.touches[0].clientY - start.y];
			if (!held) {
				if (Math.hypot(dx, dy) < 8) return;
				if (dy < Math.abs(dx) * 1.3 || scrollY > 0) return void (start = null);
				held = true;
			}
			if (e.cancelable) e.preventDefault();
			// Harder the further it goes.
			const far = Math.max(0, 118 * (1 - Math.exp(-dy / 170)));
			void pulled.set(far, { instant: true });
			if (far >= FAR !== ready) {
				ready = !ready;
				if (ready) buzz('tick');
			}
		};
		const up = () => {
			if (held) {
				if (ready) void refresh();
				else pulled.target = 0;
			}
			start = null;
			held = ready = false;
		};
		addEventListener('touchstart', down, { passive: true });
		addEventListener('touchmove', move, { passive: false });
		addEventListener('touchend', up);
		addEventListener('touchcancel', up);
		return () => {
			removeEventListener('touchstart', down);
			removeEventListener('touchmove', move);
			removeEventListener('touchend', up);
			removeEventListener('touchcancel', up);
		};
	});
</script>

{#if pulled.current > 0.5 || busy}
	<div class="pull" style:transform="translate3d(0, {(pulled.current - 20).toFixed(1)}px, 0) scale({(0.7 + share * 0.3).toFixed(3)})" style:opacity={Math.min(1, share * 1.5)} role="status" aria-label={busy ? 'Refreshing' : undefined}>
		<Eye open={busy ? 1 : share < 0.25 ? 0 : (share - 0.25) / 0.75} mood={busy ? 'reading' : 'still'} size={24} />
	</div>
{/if}

<style>
	.pull {
		position: fixed;
		z-index: 19;
		top: calc(var(--header-h) + var(--safe-top));
		left: calc(50% - 1.375rem);
		display: grid;
		place-items: center;
		width: 2.75rem;
		height: 2.75rem;
		border-radius: 50%;
		background: var(--accent);
		color: var(--bg);
		box-shadow: 0 6px 22px -6px rgb(0 0 0 / 0.5);
		pointer-events: none;
	}
</style>
