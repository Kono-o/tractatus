<script lang="ts">
	import { cloth, fit } from '$lib/cloth';

	/** A book's cover. One without a picture gets a cloth binding with something stamped on it. */
	let {
		src,
		title,
		author = null,
		eager = false
	}: { src: string | null; title: string; author?: string | null; eager?: boolean } = $props();

	const binding = $derived(cloth(title));
	let failed = $state<string | null>(null);
	let loaded = $state<string | null>(null);
	/** The picture has faded in, and what was under it can go. */
	let settled = $state<string | null>(null);
	const pictured = $derived(Boolean(src) && failed !== src);

	function check(event: Event) {
		// Open Library answers some missing covers with a 1×1 pixel instead of an error.
		if ((event.currentTarget as HTMLImageElement).naturalWidth < 5) failed = src;
		else loaded = src;
	}
</script>

<span class="cover" data-title={title} data-author={author}>
	{#if !pictured || settled !== src}
		<span
			class={['plain', binding.stamp, { waiting: pictured }]}
			aria-hidden="true"
			style:--paper={binding.paper}
			style:--print={binding.ink}
			style:--pale={binding.pale}
			style:--deep={binding.deep}
			style:--fit="{(100 * fit(title)).toFixed(1)}cqi"
		>
			<b data-letter={title.match(/[\p{L}\p{N}]/u)?.[0]}><span>{title}</span></b>
			{#if author}<i>{author}</i>{/if}
		</span>
	{/if}
	{#if src && failed !== src}
		<img
			{src}
			alt=""
			width="200"
			height="300"
			loading={eager ? 'eager' : 'lazy'}
			decoding="async"
			class={{ loaded: loaded === src }}
			onload={check}
			onerror={() => (failed = src)}
			ontransitionend={() => loaded === src && (settled = src)}
		/>
	{/if}
</span>

<style>
	.cover {
		display: block;
		position: relative;
		width: 100%;
		aspect-ratio: 2 / 3;
		border-radius: 4px;
		overflow: hidden;
		background: var(--surf);
		box-shadow:
			0 0 0 1px color-mix(in srgb, var(--ink) 9%, transparent),
			0 3px 10px -4px rgb(0 0 0 / 0.35);
		container-type: inline-size;
	}
	/* Art settles onto the binding instead of snapping in. */
	img {
		position: relative;
		width: 100%;
		height: 100%;
		object-fit: cover;
		opacity: 0;
		transition: opacity 0.45s ease-out;
	}
	img.loaded {
		opacity: 1;
	}
	@media (scripting: none) {
		img {
			opacity: 1;
		}
	}
	/* Woven cloth, lit from above, with the hinge pressed in along the spine. */
	.plain {
		--size: var(--fit);
		position: absolute;
		inset: 0;
		display: flex;
		flex-direction: column;
		justify-content: space-between;
		padding: 11cqi 8cqi 8cqi 17cqi;
		color: var(--print);
		background:
			linear-gradient(90deg, rgb(0 0 0 / 0.22), rgb(255 255 255 / 0.2) 3%, rgb(0 0 0 / 0.2) 7%, rgb(255 255 255 / 0.12) 9%, transparent 13%),
			radial-gradient(110% 70% at 30% 0, rgb(255 255 255 / 0.22), transparent),
			linear-gradient(transparent 60%, rgb(0 0 0 / 0.16)),
			repeating-linear-gradient(0deg, rgb(255 255 255 / 0.07) 0 1px, transparent 1px 3px),
			repeating-linear-gradient(90deg, rgb(0 0 0 / 0.06) 0 1px, transparent 1px 3px),
			var(--paper);
		text-align: left;
		overflow: hidden;
	}
	/* What is stamped on it, in the colour of the lettering. */
	.plain::before {
		content: '';
		position: absolute;
		inset: 0;
		background: linear-gradient(150deg, var(--print), color-mix(in srgb, var(--print) 62%, var(--paper)) 55%, var(--print));
		mask: var(--stamp) center / 100% 100% no-repeat;
		opacity: 0.8;
	}
	/* A picture is on its way: only the cloth, unless it takes long. */
	.waiting > *,
	.waiting::before {
		animation: late 0.5s 1.6s backwards;
	}
	@keyframes late {
		from { opacity: 0; }
	}
	b,
	i {
		position: relative;
	}
	b {
		font: 480 max(4px, var(--size)) / 1.08 var(--title);
		letter-spacing: -0.02em;
	}
	b span {
		display: -webkit-box;
		-webkit-box-orient: vertical;
		-webkit-line-clamp: 4;
		line-clamp: 4;
		overflow: hidden;
		padding-bottom: 0.1em;
	}
	i {
		font: 500 max(5px, 6cqi) / 1.3 var(--ui);
		opacity: 0.86;
		white-space: nowrap;
		overflow: hidden;
		text-overflow: ellipsis;
	}
	.frame {
		--stamp: url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 200 300' fill='none' stroke='%23fff' stroke-width='1.6'%3E%3Cpath d='M34 14H188V286H34Z'/%3E%3Cpath stroke-width='.8' d='M39 19H183V281H39Z'/%3E%3Cpath d='M34 34a20 20 0 0 0 20 -20'/%3E%3Cpath d='M188 34a20 20 0 0 1 -20 -20'/%3E%3Cpath d='M34 266a20 20 0 0 1 20 20'/%3E%3Cpath d='M188 266a20 20 0 0 0 -20 20'/%3E%3Cg stroke-width='2.2' stroke-linecap='round'%3E%3Cpath d='M89 214q22-22 44 0q-22 22-44 0Z'/%3E%3Ccircle cx='111' cy='214' r='6'/%3E%3C/g%3E%3C/svg%3E");
	}
	.sun {
		--stamp: url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 200 300' fill='none' stroke='%23fff' stroke-width='1.6'%3E%3Cpath d='M61 192a52 52 0 1 1 102 0Z' fill='%23fff' stroke='none'/%3E%3Ccircle cx='112' cy='186' r='66' opacity='0.55'/%3E%3Ccircle cx='112' cy='186' r='80' opacity='0.35'/%3E%3Ccircle cx='112' cy='186' r='96' opacity='0.2'/%3E%3Cpath d='M61.9 200H162.1' stroke-width='3.4'/%3E%3Cpath d='M57.4 209H166.6' stroke-width='3'/%3E%3Cpath d='M55 218H169' stroke-width='2.6'/%3E%3Cpath d='M56 227H168' stroke-width='2.2'/%3E%3Cpath d='M65.7 236H158.3' stroke-width='1.8'/%3E%3C/svg%3E");
	}
	.waves {
		--stamp: url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 200 300'%3E%3Cdefs%3E%3Cpattern id='p' width='52' height='52' y='144' patternUnits='userSpaceOnUse'%3E%3Cpath d='M0 26a26 26 0 0 1 52 0M8 26a18 18 0 0 1 36 0M16 26a10 10 0 0 1 20 0M-26 52a26 26 0 0 1 52 0M-18 52a18 18 0 0 1 36 0M-10 52a10 10 0 0 1 20 0M26 52a26 26 0 0 1 52 0M34 52a18 18 0 0 1 36 0M42 52a10 10 0 0 1 20 0' fill='none' stroke='%23fff' stroke-width='1.8'/%3E%3C/pattern%3E%3ClinearGradient id='g' x2='0' y2='1'%3E%3Cstop stop-color='%23fff' stop-opacity='.15'/%3E%3Cstop offset='1' stop-color='%23fff'/%3E%3C/linearGradient%3E%3Cmask id='m'%3E%3Cpath d='M0 144H200V300H0Z' fill='url(%23g)'/%3E%3C/mask%3E%3C/defs%3E%3Cpath d='M0 144H200V300H0Z' fill='url(%23p)' mask='url(%23m)'/%3E%3C/svg%3E");
	}
	.plate {
		--stamp: url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 200 300' fill='none' stroke='%23fff' stroke-width='1.6'%3E%3Cpath d='M34 14H188V286H34Z' stroke-dasharray='1.5 5' stroke-linecap='round' stroke-width='2'/%3E%3Cg stroke-width='2'%3E%3Ccircle cx='111' cy='216' r='17'/%3E%3Cpath d='M111 186v60M81 216h60M90 195l42 42M132 195l-42 42' stroke-width='1.2'/%3E%3Ccircle cx='111' cy='216' r='5' fill='%23fff'/%3E%3C/g%3E%3C/svg%3E");
	}
	.quarter {
		--stamp: url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 200 300' fill='none' stroke='%23fff' stroke-width='1.6'%3E%3Cpath d='M8 30H50' stroke-width='2.4'/%3E%3Cpath d='M8 36H50' stroke-width='.8'/%3E%3Cpath d='M8 86H50' stroke-width='2.4'/%3E%3Cpath d='M8 92H50' stroke-width='.8'/%3E%3Cpath d='M8 142H50' stroke-width='2.4'/%3E%3Cpath d='M8 148H50' stroke-width='.8'/%3E%3Cpath d='M8 198H50' stroke-width='2.4'/%3E%3Cpath d='M8 204H50' stroke-width='.8'/%3E%3Cpath d='M8 254H50' stroke-width='2.4'/%3E%3Cpath d='M8 260H50' stroke-width='.8'/%3E%3Cpath d='M58 0V300M62 0V300' stroke-width='1'/%3E%3Cpath transform='translate(29 61)' d='M0-8L8 0L0 8L-8 0Z' fill='%23fff' stroke='none'/%3E%3Cpath transform='translate(29 117)' d='M0-8L8 0L0 8L-8 0Z' fill='%23fff' stroke='none'/%3E%3Cpath transform='translate(29 173)' d='M0-8L8 0L0 8L-8 0Z' fill='%23fff' stroke='none'/%3E%3Cpath transform='translate(29 229)' d='M0-8L8 0L0 8L-8 0Z' fill='%23fff' stroke='none'/%3E%3C/svg%3E");
	}
	.bands {
		--stamp: url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 200 300' fill='none' stroke='%23fff' stroke-width='1.6'%3E%3Cg transform='translate(108 44)'%3E%3Cpath d='M0-24L36 0L0 24L-36 0Z'/%3E%3Cpath d='M0-15L22 0L0 15L-22 0Z' fill='%23fff' stroke='none'/%3E%3C/g%3E%3Cpath d='M20 90H200M20 208H200' stroke-width='2.4'/%3E%3Cpath d='M20 95H200M20 203H200' stroke-width='.8'/%3E%3C/svg%3E");
	}
	.moons {
		--stamp: url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 200 300' fill='none' stroke='%23fff' stroke-width='1.6'%3E%3Ccircle cx='44' cy='176' r='11' stroke-width='.9' opacity='.6'/%3E%3Ccircle cx='75' cy='176' r='11' stroke-width='.9' opacity='.6'/%3E%3Cpath stroke='none' fill='%23fff' d='M75 165A11 11 0 0 1 75 187A9.9 11 0 0 0 75 165Z'/%3E%3Ccircle cx='106' cy='176' r='11' stroke-width='.9' opacity='.6'/%3E%3Cpath stroke='none' fill='%23fff' d='M106 165A11 11 0 0 1 106 187A6.9 11 0 0 0 106 165Z'/%3E%3Ccircle cx='137' cy='176' r='11' stroke-width='.9' opacity='.6'/%3E%3Cpath stroke='none' fill='%23fff' d='M137 165A11 11 0 0 1 137 187A2.4 11 0 0 0 137 165Z'/%3E%3Ccircle cx='168' cy='176' r='11' stroke-width='.9' opacity='.6'/%3E%3Cpath stroke='none' fill='%23fff' d='M168 165A11 11 0 0 1 168 187A2.4 11 0 0 1 168 165Z'/%3E%3Ccircle cx='44' cy='208' r='11' stroke-width='.9' opacity='.6'/%3E%3Cpath stroke='none' fill='%23fff' d='M44 197A11 11 0 0 1 44 219A6.9 11 0 0 1 44 197Z'/%3E%3Ccircle cx='75' cy='208' r='11' stroke-width='.9' opacity='.6'/%3E%3Cpath stroke='none' fill='%23fff' d='M75 197A11 11 0 0 1 75 219A9.9 11 0 0 1 75 197Z'/%3E%3Ccircle cx='106' cy='208' r='11' stroke-width='.9' opacity='.6'/%3E%3Cpath stroke='none' fill='%23fff' d='M106 197A11 11 0 0 0 106 219A11 11 0 0 0 106 197Z'/%3E%3Ccircle cx='137' cy='208' r='11' stroke-width='.9' opacity='.6'/%3E%3Cpath stroke='none' fill='%23fff' d='M137 197A11 11 0 0 0 137 219A9.9 11 0 0 0 137 197Z'/%3E%3Ccircle cx='168' cy='208' r='11' stroke-width='.9' opacity='.6'/%3E%3Cpath stroke='none' fill='%23fff' d='M168 197A11 11 0 0 0 168 219A6.9 11 0 0 0 168 197Z'/%3E%3Ccircle cx='44' cy='240' r='11' stroke-width='.9' opacity='.6'/%3E%3Cpath stroke='none' fill='%23fff' d='M44 229A11 11 0 0 0 44 251A2.4 11 0 0 0 44 229Z'/%3E%3Ccircle cx='75' cy='240' r='11' stroke-width='.9' opacity='.6'/%3E%3Cpath stroke='none' fill='%23fff' d='M75 229A11 11 0 0 0 75 251A2.4 11 0 0 1 75 229Z'/%3E%3Ccircle cx='106' cy='240' r='11' stroke-width='.9' opacity='.6'/%3E%3Cpath stroke='none' fill='%23fff' d='M106 229A11 11 0 0 0 106 251A6.9 11 0 0 1 106 229Z'/%3E%3Ccircle cx='137' cy='240' r='11' stroke-width='.9' opacity='.6'/%3E%3Cpath stroke='none' fill='%23fff' d='M137 229A11 11 0 0 0 137 251A9.9 11 0 0 1 137 229Z'/%3E%3Ccircle cx='168' cy='240' r='11' stroke-width='.9' opacity='.6'/%3E%3C/svg%3E");
	}
	.rays {
		--stamp: url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 200 300' fill='none' stroke='%23fff' stroke-width='1.6'%3E%3Cg stroke-linecap='round'%3E%3Cpath d='M77.2 258.4L-6.4 249.7' stroke-width='2.2'/%3E%3Cpath d='M78.4 252.3L22.8 235.9' stroke-width='1.1'/%3E%3Cpath d='M80.7 246.6L5.9 208.4' stroke-width='2.2'/%3E%3Cpath d='M84 241.3L38 206' stroke-width='1.1'/%3E%3Cpath d='M88.2 236.7L32 174.3' stroke-width='2.2'/%3E%3Cpath d='M93.2 233L62.9 183.6' stroke-width='1.1'/%3E%3Cpath d='M98.8 230.3L68.7 151.8' stroke-width='2.2'/%3E%3Cpath d='M104.8 228.6L94.2 171.5' stroke-width='1.1'/%3E%3Cpath d='M111 228L111 144' stroke-width='2.2'/%3E%3Cpath d='M117.2 228.6L127.8 171.5' stroke-width='1.1'/%3E%3Cpath d='M123.2 230.3L153.3 151.8' stroke-width='2.2'/%3E%3Cpath d='M128.8 233L159.1 183.6' stroke-width='1.1'/%3E%3Cpath d='M133.8 236.7L190 174.3' stroke-width='2.2'/%3E%3Cpath d='M138 241.3L184 206' stroke-width='1.1'/%3E%3Cpath d='M141.3 246.6L216.1 208.4' stroke-width='2.2'/%3E%3Cpath d='M143.6 252.3L199.2 235.9' stroke-width='1.1'/%3E%3Cpath d='M144.8 258.4L228.4 249.7' stroke-width='2.2'/%3E%3C/g%3E%3Cpath d='M85 262a26 26 0 0 1 52 0Z' fill='%23fff' stroke='none'/%3E%3Cpath d='M20 262H200' stroke-width='2'/%3E%3Cpath d='M20 267H200' stroke-width='.8'/%3E%3C/svg%3E");
	}
	.frame,
	.plate {
		align-items: center;
		text-align: center;
		padding: 21cqi 11cqi 12cqi 22cqi;
	}
	.frame {
		--size: calc(var(--fit) * 0.86);
	}
	.plate {
		--size: calc(var(--fit) * 0.8);
	}
	.plate b {
		width: 100%;
		padding: 7cqi 4cqi 6cqi;
		border-radius: 1cqi;
		color: var(--deep);
		background: color-mix(in srgb, var(--pale) 30%, #fffdf6);
		box-shadow: 0 0 0 0.6cqi color-mix(in srgb, var(--deep) 30%, transparent) inset, 0 1px 2px rgb(0 0 0 / 0.3);
	}
	/* The waves come up to the foot, so the name stays with the title. */
	.waves {
		justify-content: flex-start;
		gap: 3cqi;
	}
	.quarter {
		--size: calc(var(--fit) * 0.88);
		padding-left: 37cqi;
		padding-right: 6cqi;
	}
	.quarter::after {
		content: '';
		position: absolute;
		inset: 0 70% 0 0;
		z-index: -1;
		background: linear-gradient(90deg, transparent, rgb(255 255 255 / 0.12) 40%, rgb(0 0 0 / 0.16)), color-mix(in srgb, var(--paper) 55%, var(--deep) 45%);
	}
	.quarter,
	.bands {
		isolation: isolate;
	}
	.bands {
		--size: calc(var(--fit) * 0.92);
		padding-top: 0;
	}
	.bands b {
		display: grid;
		align-content: center;
		margin: 45cqi -8cqi 0 -17cqi;
		height: 59cqi;
		padding: 0 7cqi 0 17cqi;
		color: var(--deep);
		background: linear-gradient(90deg, rgb(0 0 0 / 0.14), transparent 3%, rgb(0 0 0 / 0.12) 7%, transparent 11%), color-mix(in srgb, var(--pale) 34%, #fffdf6);
	}
	/* Too small to read: the ones with a place for it keep a letter, the others their picture. */
	@container (max-width: 56px) {
		i,
		b span {
			display: none;
		}
		.frame b::after,
		.plate b::after,
		.bands b::after {
			content: attr(data-letter);
			font-size: 38cqi;
			line-height: 1;
			text-transform: uppercase;
		}
		.frame b {
			margin-top: 12cqi;
		}
		.bands b {
			justify-content: center;
		}
	}
	/* A gloss goes across it as it turns to whoever picked it up. */
	.cover::after {
		content: '';
		position: absolute;
		inset: 0;
		background: linear-gradient(105deg, transparent 38%, rgb(255 255 255 / 0.32) 49%, rgb(255 255 255 / 0.08) 56%, transparent 66%) 130% 0 / 260% 100% no-repeat;
		opacity: 0;
		pointer-events: none;
	}
	/* Move the jacket, leaving the link and its hit area in place. */
	@media (prefers-reduced-motion: no-preference) {
		:global(a) > .cover {
			transform-origin: 15% 65%;
			transition: transform 360ms var(--ease), box-shadow 360ms var(--ease);
		}
		:global(a:focus-visible) > .cover {
			transform: perspective(700px) translateY(-3px) rotateY(-8deg);
		}
		:global(a:is(:hover, :active, :focus-visible)) > .cover::after {
			opacity: 1;
			background-position: -30% 0;
			transition: background-position 0.9s var(--ease) 0.05s;
		}
		@media (hover: hover) and (pointer: fine) {
			:global(a:hover) > .cover {
				transform: perspective(700px) translateY(-3px) rotateY(-9deg) rotateX(2deg);
				box-shadow: 2px 2px #d9d4c8, 3px 3px #7d786c, 0 14px 22px -8px #0009;
			}
		}
		:global(a:active) > .cover {
			transform: perspective(700px) scale(.97) rotateY(-4deg);
			transition-duration: 90ms;
		}
	}
</style>
