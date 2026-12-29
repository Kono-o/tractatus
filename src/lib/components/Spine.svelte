<script lang="ts" module>
	/** One of them watches over all, since there may be hundreds. */
	const told = new WeakMap<Element, (w: number, h: number) => void>();
	let watcher: ResizeObserver | undefined;
	function watch(frame: Element, tell: (w: number, h: number) => void) {
		watcher ??= new ResizeObserver((all) => {
			for (const { target, contentRect: { width, height } } of all) told.get(target)?.(width, height);
		});
		told.set(frame, tell);
		watcher.observe(frame);
		return () => (watcher!.unobserve(frame), void told.delete(frame));
	}
</script>

<script lang="ts">
	import { resizeCover } from '$lib/api/books';
	import { coverColours, isMissing, near, readCover } from '$lib/covers';
	import { EDGE, FACES, drawBack, footing, skinOf, type Skin } from '$lib/spine';

	/**
	 * A book seen from its back, standing or `lying`. It fills whatever it is put in. The picture on its
	 * front goes on round the edge, so every one of them is its own.
	 */
	let { title, author = null, src = null, lying = false, plain = false }: {
		title: string; author?: string | null; src?: string | null; lying?: boolean;
		/** Too small for anything to be read on it. */
		plain?: boolean;
	} = $props();

	const cover = $derived(resizeCover(src, 'M'));
	let read = $state.raw<{ of: string; skin: Skin } | null>(null);
	const found = $derived(cover ? ((read?.of === cover ? read.skin : null) ?? coverColours(cover)?.skin ?? null) : null);
	const skin = $derived(found ?? skinOf(title));
	$effect(() => {
		const of = cover;
		if (!of || isMissing(near(of))) return;
		let wanted = true;
		void readCover(of).then(({ skin }) => wanted && skin && (read = { of, skin }));
		return () => (wanted = false);
	});

	let size = $state.raw({ w: 0, h: 0 });
	const measured = (frame: HTMLElement) => watch(frame, (w, h) => Math.abs(w - size.w) + Math.abs(h - size.h) > 0.4 && (size = { w, h }));
	/** Letters are set so many times larger and drawn smaller, because some browsers have a smallest size for them, and these are smaller. */
	const T = 10;
	const [w, h] = $derived(lying ? [size.h, size.w] : [size.w, size.h]);
	const back = $derived(w && h ? drawBack({ title, author, skin, pictured: Boolean(found), w, h, flat: lying, plain }) : null);
	const art = $derived(found && cover && back?.art ? back.art : null);
	const picture = $derived(cover ? near(cover) : '');
</script>

<span class={['spine', { lying }]} data-title={title} style:background={back?.paper ?? skin.paper} {@attach measured}>
	{#if back}
		<svg viewBox="0 0 {size.w} {size.h}" aria-hidden="true">
			<g transform={lying ? `translate(0 ${w}) rotate(-90)` : undefined}>
				{#if art?.whole}
					<image href={picture} width={w / EDGE} height={h} preserveAspectRatio="none" />
					<rect width={w} height={h} fill={back.paper} opacity={art.veil} />
				{:else if art}
					<svg y={art.y} width={w} height={art.h}><image href={picture} width="100%" height="100%" preserveAspectRatio="xMidYMid slice" /></svg>
				{/if}
				{#each back.shapes as { x, y, w, h, fill, round, line, opacity, turned }, i (i)}
					<rect {x} {y} width={w} height={h} rx={round} {opacity} fill={line ? 'none' : fill} stroke={line ? fill : undefined} stroke-width={line} transform={turned ? `rotate(45 ${x + w / 2} ${y + h / 2})` : undefined} />
				{/each}
				{#each back.lines as { text, x, y, size, long, face, track, fill, across, capitals }, i (i)}
					<text transform="translate({x} {y}){across ? '' : ' rotate(90)'} scale({1 / T})" y={footing(face, capitals) * size * T} text-anchor="middle" font-size={size * T} textLength={long * T} lengthAdjust="spacingAndGlyphs" letter-spacing={track ? track * size * T : undefined} {fill} font-family="'{FACES[face].family}', var(--title)" font-weight={FACES[face].weight}>{text}</text>
				{/each}
			</g>
		</svg>
	{/if}
	<i></i>
</span>

<style>
	.spine {
		position: relative;
		display: block;
		width: 100%;
		height: 100%;
		border-radius: 2px;
		overflow: hidden;
		contain: strict;
	}
	.lying {
		border-radius: 3px;
	}
	.spine > svg {
		position: absolute;
		inset: 0;
		width: 100%;
		height: 100%;
	}
	text {
		white-space: pre;
	}
	/* It is a little round, and next to another one. */
	i {
		position: absolute;
		inset: 0;
		/* Where there is a `--weave` it is bound in cloth. */
		background: linear-gradient(90deg, rgb(0 0 0 / 0.26), rgb(255 255 255 / 0.13) 22%, transparent 46%, rgb(0 0 0 / 0.2)), var(--weave, none) 0 0 / 4.5rem;
		box-shadow: inset 0 0 0 0.5px rgb(128 128 128 / 0.28);
	}
	.lying i {
		background: linear-gradient(rgb(255 255 255 / 0.17), transparent 34%, rgb(0 0 0 / 0.22)), var(--weave, none) 0 0 / 4.5rem;
	}
</style>
