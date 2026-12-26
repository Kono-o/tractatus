<script lang="ts">
	import type { Snippet } from 'svelte';
	import type { Attachment } from 'svelte/attachments';
	import { prefersReducedMotion } from 'svelte/motion';

	/** Holds something whose height changes at once, and lets what is around it make room without a jump. */
	let { children }: { children: Snippet } = $props();

	const eased: Attachment<HTMLElement> = (box) => {
		const inside = box.firstElementChild as HTMLElement;
		let last = inside.offsetHeight;
		let going: Animation | undefined;
		const sizes = new ResizeObserver(() => {
			const now = inside.offsetHeight;
			if (now === last) return;
			// It was not on the screen until now.
			if (!last) return void (last = now);
			// Wherever it had got to is where it goes on from.
			const from = going?.playState === 'running' ? box.offsetHeight : last;
			last = now;
			going?.cancel();
			// Something in it that is already growing by itself is left to it.
			const jump = !prefersReducedMotion.current && Math.abs(now - from) >= 24;
			box.classList.toggle('going', jump);
			if (!jump) return;
			going = box.animate([{ height: `${from}px` }, { height: `${now}px` }], { duration: 340, easing: 'cubic-bezier(0.22, 1, 0.36, 1)' });
			going.onfinish = () => box.classList.remove('going');
		});
		sizes.observe(inside);
		return () => sizes.disconnect();
	};
</script>

<div class="grow" {@attach eased}><div>{@render children()}</div></div>

<style>
	.grow > div {
		display: flow-root;
	}
	/* Cut off below only, so that a glow at the sides stays whole. */
	.grow:global(.going) {
		overflow-y: clip;
	}
</style>
