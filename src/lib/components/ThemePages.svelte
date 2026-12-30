<script lang="ts">
	import { isStill } from '$lib/paint';
</script>

<span class={['pages', { still: isStill() }]} aria-hidden="true">
	<i></i><i></i><i>Aa</i>
</span>

<style>
	.pages {
		position: relative;
		flex: none;
		display: grid;
		place-items: center;
		width: 3.75rem;
		height: 3rem;
	}
	i {
		grid-area: 1 / 1;
		display: grid;
		place-items: center;
		width: 1.875rem;
		height: 2.5rem;
		border-radius: 0.28rem;
		box-shadow: 0 2px 6px #0003, inset 0 0 0 1px #ffffff38;
		transform-origin: 50% 90%;
	}
	i:first-child { background: linear-gradient(155deg, #ffcc87, #bd4560); transform: translateX(-0.4rem) rotate(-19deg); }
	i:nth-child(2) { background: linear-gradient(155deg, #96edce, #2264af); transform: translateX(0.4rem) rotate(19deg); }
	i:last-child {
		position: relative;
		z-index: 1;
		background: radial-gradient(140% 95% at 65% 0%, #bd94ff, #6049db 45%, #151839 100%);
		background-size: 145% 110%;
		color: #fff;
		font: 440 1.0625rem/1 var(--title);
		letter-spacing: -0.045em;
	}
	.pages:not(.still) i:last-child { animation: light 5s ease-in-out infinite alternate; }
	@keyframes light { to { background-position: 100% 100%; } }
</style>
