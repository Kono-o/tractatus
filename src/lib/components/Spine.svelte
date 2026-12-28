<script lang="ts">
	import { resizeCover } from '$lib/api/books';
	import { coverColours, isMissing, near, readCover } from '$lib/covers';
	import { EDGE, dress, lettering, skinOf, type Skin } from '$lib/spine';

	/**
	 * A book seen from its back, standing or `lying`. It fills whatever it is put in. The picture on its
	 * front goes on round the edge, so every one of them is its own.
	 */
	let { title, src = null, lying = false, plain = false }: {
		title: string; src?: string | null; lying?: boolean;
		/** Too small for anything to be read on it. */
		plain?: boolean;
	} = $props();

	const cover = $derived(resizeCover(src, 'M'));
	let read = $state.raw<{ of: string; skin: Skin } | null>(null);
	const found = $derived(cover ? ((read?.of === cover ? read.skin : null) ?? coverColours(cover)?.skin ?? null) : null);
	const skin = $derived(found ?? skinOf(title));
	const { look, luck } = $derived(dress(title));
	const words = $derived(lettering(title));
	$effect(() => {
		const of = cover;
		if (!of || isMissing(near(of))) return;
		let wanted = true;
		void readCover(of).then(({ skin }) => wanted && skin && (read = { of, skin }));
		return () => (wanted = false);
	});
</script>

<span class={['spine', look, { lying, pictured: found }]} data-title={title} style:--paper={skin.paper} style:--ink={skin.ink} style:--band={skin.band} style:--print={skin.print} style:--luck={luck} style:--len={Math.max(7, words.length)} style:--edge={EDGE}
	style:--art={found && cover ? `url("${near(cover)}")` : undefined}>
	{#if found && look !== 'bands'}<i class="front"></i>{/if}
	{#if look === 'bands' || look === 'label'}<i class="band"></i>{/if}
	{#if !plain}<b><span>{words}</span></b>{/if}
	<i class="light"></i>
</span>

<style>
	/* Everything is measured by how thick it is and how long. */
	.spine {
		--by: 100cqw;
		--long: 100cqh;
		container-type: size;
		position: relative;
		display: block;
		width: 100%;
		height: 100%;
		border-radius: 2px;
		overflow: hidden;
		background: var(--paper);
		color: var(--ink);
		contain: strict;
	}
	.lying {
		border-radius: 3px;
	}
	i {
		position: absolute;
		inset: 0;
	}
	/* The edge of the cover, drawn out. Lying down it is the same strip, turned with the book. */
	.front {
		background: var(--art) 0 50% / calc(100% / var(--edge)) 100%;
	}
	.lying .front {
		inset: 50% auto auto 50%;
		width: 100cqh;
		height: 100cqw;
		translate: -50% -50%;
		rotate: -90deg;
	}
	.wrap .front::after,
	.label .front::after {
		content: '';
		position: absolute;
		inset: 0;
		background: var(--paper);
		opacity: 0.4;
	}
	/* A piece of the picture itself, let in at the head or the foot. */
	.art .front {
		inset: 0 0 auto;
		height: 27%;
		background: var(--art) calc(30% + var(--luck) * 40%) 34% / auto 210%;
	}
	.lying.art .front {
		inset: 0 auto 0 0;
		width: 24%;
		height: 100%;
		translate: none;
		rotate: none;
		background-size: 130% auto;
	}
	.band {
		background: linear-gradient(var(--band) 0 0) 0 calc(7% + var(--luck) * 5%) / 100% 3.5% no-repeat, linear-gradient(var(--band) 0 0) 0 91% / 100% 5% no-repeat;
	}
	.lying .band {
		background: linear-gradient(var(--band) 0 0) calc(4% + var(--luck) * 3%) 0 / 2% 100% no-repeat, linear-gradient(var(--band) 0 0) 95% 0 / 2.6% 100% no-repeat;
	}
	.label .band {
		inset: 14% 9% 22%;
		border-radius: 1.5px;
		background: var(--band);
	}
	.lying.label .band {
		inset: 12% 16% 12% 10%;
	}
	.label b {
		color: var(--print);
	}
	b {
		position: absolute;
		inset: 11% 0 13%;
		display: flex;
		align-items: center;
		justify-content: center;
		writing-mode: vertical-rl;
		font: 480 min(58cqw, 72cqh / (var(--len) * 0.53), 1.5rem) / 1 var(--title);
		letter-spacing: -0.01em;
		white-space: nowrap;
	}
	.bands b {
		inset: 16% 0 15%;
		font-size: min(58cqw, 65cqh / (var(--len) * 0.53), 1.5rem);
	}
	.art b {
		inset-block: 31% 7%;
		font-size: min(58cqw, 59cqh / (var(--len) * 0.53), 1.5rem);
	}
	.label b {
		inset: 15% 0 23%;
		font-size: min(52cqw, 57cqh / (var(--len) * 0.53), 1.375rem);
	}
	.lying b {
		inset: 0 5% 0 6%;
		justify-content: flex-start;
		writing-mode: horizontal-tb;
		font-size: min(62cqh, 80cqw / (var(--len) * 0.53), 1.25rem);
	}
	.lying.bands b {
		inset-inline: 11% 6%;
	}
	.lying.art b {
		inset-inline: 28% 4%;
		font-size: min(62cqh, 64cqw / (var(--len) * 0.53), 1.25rem);
	}
	.lying.label b {
		inset-inline: 10% 16%;
		justify-content: center;
		font-size: min(54cqh, 66cqw / (var(--len) * 0.53), 1.25rem);
	}
	/* It is a little round, and next to another one. */
	.light {
		background: linear-gradient(90deg, rgb(0 0 0 / 0.26), rgb(255 255 255 / 0.13) 22%, transparent 46%, rgb(0 0 0 / 0.2));
		box-shadow: inset 0 0 0 0.5px rgb(128 128 128 / 0.28);
	}
	.lying .light {
		background: linear-gradient(rgb(255 255 255 / 0.17), transparent 34%, rgb(0 0 0 / 0.22));
	}
	@container (max-width: 11px) or (max-height: 9px) {
		b {
			visibility: hidden;
		}
	}
</style>
