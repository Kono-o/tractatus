<script lang="ts">
	import ArrowUpRight from '@lucide/svelte/icons/arrow-up-right';
	import MessageSquareWarning from '@lucide/svelte/icons/message-square-warning';
	import RefreshCw from '@lucide/svelte/icons/refresh-cw';
	import { MAKER, SOURCE, reportHref } from '$lib/maker';
	import { errorMessage } from '$lib/api/errors';
	import { APP_VERSION, isNativeApp } from '$lib/native';
	import { updates } from '$lib/native/updates.svelte';
	import { toasts } from '$lib/stores/toasts.svelte';
	import Eye from './Eye.svelte';

	/** Who made this, what it is made of, and where to say that something is wrong. */
	const native = isNativeApp();

	async function look() {
		try {
			if (!(await updates.check(true))) toasts.show('This is the newest version');
		} catch (e) {
			toasts.error(errorMessage(e));
		}
	}
</script>

<div class="credits">
	<a class="maker" href={MAKER.href} target="_blank" rel="noopener">
		<span class="face"><img src={MAKER.face} alt="" width="200" height="200" loading="lazy" decoding="async" /></span>
		<span><b>Made by {MAKER.name}</b><small>@{MAKER.handle}</small></span>
		<ArrowUpRight size={18} />
	</a>
	<a href={SOURCE} target="_blank" rel="noopener">
		<i class="tile">
			<svg viewBox="0 0 24 24" width="18" height="18" fill="currentColor" aria-hidden="true"><path d="M12 .8a11.3 11.3 0 0 0-3.6 22c.6.1.8-.2.8-.5v-2c-3.1.7-3.8-1.4-3.8-1.4-.5-1.3-1.3-1.7-1.3-1.7-1-.7.1-.7.1-.7 1.2.1 1.8 1.2 1.8 1.2 1 1.8 2.7 1.3 3.3 1 .1-.8.4-1.3.7-1.6-2.5-.3-5.2-1.3-5.2-5.6 0-1.2.4-2.3 1.2-3.1-.1-.3-.5-1.5.1-3 0 0 1-.3 3.1 1.2a10.8 10.8 0 0 1 5.7 0c2.2-1.5 3.1-1.2 3.1-1.2.6 1.6.2 2.7.1 3 .7.8 1.2 1.9 1.2 3.1 0 4.4-2.7 5.3-5.2 5.6.4.4.8 1.1.8 2.1v3.1c0 .3.2.7.8.6A11.3 11.3 0 0 0 12 .8Z" /></svg>
		</i>
		<span>Source code<small>All of it, on GitHub</small></span>
		<ArrowUpRight size={18} />
	</a>
	<a href={reportHref(isNativeApp() ? 'Android' : 'web')} target="_blank" rel="noopener">
		<i class="tile"><MessageSquareWarning size={18} strokeWidth={1.75} /></i>
		<span>Report a problem<small>Or ask for something new</small></span>
		<ArrowUpRight size={18} />
	</a>
	{#if native}
		<div class="updates">
			<label><span>Update by itself<small>Downloads on Wi-Fi{updates.silent ? ', and goes in while you are away' : ''}</small></span><input type="checkbox" role="switch" checked={updates.auto} onchange={(e) => updates.setAuto(e.currentTarget.checked)} /></label>
			<button type="button" class="btn" disabled={updates.checking} onclick={look}>{#if updates.checking}<Eye open={1} from={0} mood="searching" size={16} />Looking…{:else}<RefreshCw size={15} />Look for a new version{/if}</button>
		</div>
	{/if}
	<p><b>Tractatus {APP_VERSION}{#if native} · <button type="button" class="link" disabled={updates.loadingNotes} onclick={() => updates.readNews(true).catch((e) => toasts.error(errorMessage(e)))}>What’s new</button>{/if}</b>Books and covers come from Open Library. The words are set in Newsreader and Instrument Sans.</p>
</div>

<style>
	.credits {
		overflow: hidden;
		border-radius: 1.375rem;
		background: var(--surf);
		font: 520 0.9375rem/1.4 var(--ui);
	}
	a {
		display: grid;
		grid-template-columns: auto minmax(0, 1fr) auto;
		align-items: center;
		gap: 1rem;
		padding: 1rem clamp(1.125rem, 4vw, 1.625rem);
		transition: background-color 0.2s;
	}
	a + a,
	.updates,
	p {
		border-top: 1px solid;
		border-image: var(--hair);
	}
	a:hover {
		background: var(--btn-over);
	}
	a > :global(svg) {
		color: var(--hint);
		transition: translate 0.3s var(--ease), color 0.2s;
	}
	a:hover > :global(svg) {
		translate: 2px -2px;
		color: var(--ink);
	}
	.updates {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		gap: 0.75rem 1.5rem;
		padding: 1rem clamp(1.125rem, 4vw, 1.625rem);
	}
	.updates label {
		display: flex;
		flex: 1 1 15rem;
		align-items: center;
		justify-content: space-between;
		gap: 1rem;
		min-height: 2.75rem;
	}
	.maker {
		padding-block: 1.375rem;
	}
	/* The picture was drawn on black, whatever the page is. */
	.face {
		display: grid;
		place-items: center;
		width: 4.75rem;
		height: 4.75rem;
		border-radius: 50%;
		background: #000;
		box-shadow: 0 0 0 1px var(--rule);
	}
	.face img {
		width: 78%;
		height: 78%;
		transition: rotate 0.6s var(--spring), scale 0.6s var(--spring);
	}
	.maker:hover img {
		rotate: -12deg;
		scale: 1.1;
	}
	.maker b {
		display: block;
		font: 400 1.75rem/1.15 var(--title);
		letter-spacing: -0.022em;
	}
	small {
		display: block;
		font-weight: 400;
		font-size: 0.875rem;
		color: var(--hint);
	}
	p {
		padding: 1.125rem clamp(1.125rem, 4vw, 1.625rem) 1.25rem;
		font-weight: 400;
		font-size: 0.875rem;
		color: var(--hint);
		text-wrap: pretty;
	}
	p b {
		display: block;
		font-weight: 520;
		color: var(--ink);
	}
</style>
