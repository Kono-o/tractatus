<script lang="ts">
	import { page } from '$app/state';
	import { API_BASE, ENDPOINTS, LANGUAGES, sample, type Endpoint } from '$lib/api/v1';
	import { inked } from '$lib/ink';
	import { docs } from '$lib/stores/docs.svelte';
	import Cover from '../Cover.svelte';
	import Stars from '../Stars.svelte';

	/**
	 * What a few lines of code do. The request writes itself, the answer comes, and there is the thing as
	 * the app shows it. All of it is one run of CSS, begun again when another is chosen.
	 */
	const SHOWS: { name: string; call: Pick<Endpoint, 'method' | 'example'>; path: string; status: string; hue: string }[] = [
		{ name: 'Log a book', call: ENDPOINTS.logBook, path: '/me/diary', status: '201 Created', hue: 'butter' },
		{ name: 'Publish', call: { method: 'POST', example: { title: 'On silence', content: 'Whereof one cannot *speak*…', tags: ['language'], isPublic: true } }, path: '/me/essays', status: '201 Created', hue: 'lilac' },
		{ name: 'Your year', call: ENDPOINTS.stats, path: '/me/stats?year=2026', status: '200 OK', hue: 'sage' }
	];
	const MONTHS = [2, 1, 3, 2, 1, 2, 3, 2, 1, 3, 2, 1];
	const FINISHED = MONTHS.reduce((a, b) => a + b);

	let at = $state(0);
	const show = $derived(SHOWS[at]);
	const lines = $derived(sample(docs.language, show.call, `${page.url.origin}${API_BASE}${show.path}`, 'trt_your_key').split('\n'));
	/** When the last line is written, in seconds. */
	const written = $derived(0.25 + lines.length * 0.09);
</script>

<div class="demo" data-hue={show.hue}>
	<div class="top">
		<div class="segments" role="group" aria-label="What to do" style:--at={at} style:--of={SHOWS.length}>
			{#each SHOWS as { name }, i (name)}<button type="button" aria-pressed={at === i} onclick={() => (at = i)}>{name}</button>{/each}
		</div>
		<div class="tongues" role="group" aria-label="Language of the examples">
			{#each LANGUAGES as l (l)}<button type="button" aria-pressed={docs.language === l} onclick={() => (docs.language = l)}>{l}</button>{/each}
		</div>
	</div>
	{#key `${at} ${docs.language}`}
		<div class="play" style:--written="{written}s">
			<!-- svelte-ignore a11y_no_noninteractive_tabindex -- it scrolls, so the keyboard has to reach it -->
			<pre tabindex="0">{#each lines as line, i (i)}<span class="line" style:--i={i}>{#each inked(line, docs.language) as [piece, ink], j (j)}{#if ink}<span class={ink}>{piece}</span>{:else}{piece}{/if}{/each}{'\n'}</span>{/each}</pre>
			<div class="result">
				<p class="status"><i></i>{show.status}</p>
				<div class="thing">
					{#if at === 0}
						<div class="entry">
							<div class="book"><Cover src="https://covers.openlibrary.org/b/id/11481354-M.jpg" title="Dune" author="Frank Herbert" eager /></div>
							<div>
								<h3>Dune</h3>
								<p>Frank Herbert</p>
								<Stars value={4.5} size={17} />
								<blockquote>Sand gets everywhere.</blockquote>
							</div>
						</div>
					{:else if at === 1}
						<div class="essay">
							<h3>On silence</h3>
							<blockquote>Whereof one cannot <em>speak</em>…</blockquote>
							<p><span>language</span> Published just now</p>
						</div>
					{:else}
						<div class="year">
							<h3>{FINISHED} <small>books in 2026</small></h3>
							<div class="months" role="img" aria-label="{FINISHED} books over twelve months">
								{#each MONTHS as n, month (month)}
									<div style:--m={month}>{#each [2, 1, 0] as row (row)}<b class={{ on: row < n }}></b>{/each}<small>{'JFMAMJJASOND'[month]}</small></div>
								{/each}
							</div>
						</div>
					{/if}
				</div>
			</div>
		</div>
	{/key}
</div>

<style>
	.demo {
		position: relative;
		border-radius: 1.75rem;
		background: var(--card);
		box-shadow: inset 0 0 0 1px var(--rule);
		overflow: hidden;
	}
	.top {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		justify-content: space-between;
		gap: 0.25rem 1rem;
		padding: 0.75rem 0.75rem 0;
	}
	.tongues {
		display: flex;
	}
	.tongues button {
		min-height: 2.25rem;
		padding-inline: 0.625rem;
		font: 450 0.8125rem/1.4 var(--ui);
		color: var(--hint);
		transition: color 0.2s;
	}
	.tongues :is(button:hover, [aria-pressed='true']) {
		color: var(--ink);
	}
	.play {
		display: grid;
		grid-template-columns: minmax(0, 1fr);
		grid-template-rows: auto 1fr;
		min-height: 28rem;
	}
	pre {
		overflow-x: auto;
		padding: 1rem 1.25rem 1.25rem;
		font: 400 0.8125rem/1.7 var(--mono);
		font-variant-ligatures: none;
		scrollbar-width: none;
		tab-size: 2;
		mask-image: linear-gradient(90deg, #000 calc(100% - 1.25rem), transparent);
	}
	/* Each line is uncovered from the left, as if it were being typed. */
	.line {
		display: block;
		width: max-content;
		min-width: 4rem;
		min-height: 1.7em;
		animation: write 0.42s cubic-bezier(0.3, 0.1, 0.4, 1) calc(0.15s + var(--i) * 0.09s) backwards;
	}
	@keyframes write {
		from { clip-path: inset(0 100% 0 0); }
		to { clip-path: inset(0 0 0 0); }
	}
	.word { color: var(--lilac); }
	.text { color: var(--sage); }
	.number { color: var(--apricot); }
	.name { color: var(--sky); }

	/* The answer arrives with a little light of its own colour. */
	.result {
		position: relative;
		display: grid;
		grid-template-rows: auto 1fr;
		gap: 0.75rem;
		min-height: 14.5rem;
		padding: 1.25rem;
		isolation: isolate;
	}
	.result::before {
		content: '';
		position: absolute;
		inset: -3rem -4rem -4rem -3rem;
		z-index: -1;
		background: radial-gradient(60% 60% at 58% 58%, color-mix(in srgb, var(--hue) 24%, transparent), transparent);
		animation: glow 1.4s var(--ease) var(--written) backwards;
	}
	@keyframes glow {
		from { opacity: 0; scale: 0.6; }
	}
	.status {
		justify-self: start;
		display: flex;
		align-items: center;
		gap: 0.5rem;
		font: 400 0.8125rem/1.4 var(--mono);
		color: var(--muted);
		animation: pop 0.45s var(--spring) var(--written) backwards;
	}
	.status i {
		width: 0.4375rem;
		height: 0.4375rem;
		border-radius: 50%;
		background: var(--ok);
		box-shadow: 0 0 0.625rem color-mix(in srgb, var(--ok) 70%, transparent);
	}
	@keyframes pop {
		from { opacity: 0; scale: 0.8; }
	}
	.thing {
		align-self: center;
		justify-self: center;
		animation: land 0.7s var(--ease) calc(var(--written) + 0.12s) backwards;
	}
	@keyframes land {
		from { opacity: 0; transform: translateY(1.5rem) scale(0.96); }
	}
	h3 {
		font-size: 1.625rem;
		font-weight: 390;
		letter-spacing: -0.022em;
	}
	.thing p {
		font-size: 0.875rem;
		color: var(--muted);
	}
	blockquote {
		font: 400 1.0625rem/1.45 var(--text);
	}
	.entry {
		display: flex;
		align-items: center;
		gap: 1.25rem;
	}
	.entry > div {
		min-width: 0;
	}
	.entry :global(.stars) {
		margin-block: 0.625rem 0.5rem;
	}
	.book {
		flex: none;
		width: 6rem;
		rotate: -3deg;
		animation: settle 0.9s var(--spring) calc(var(--written) + 0.12s) backwards;
	}
	@keyframes settle {
		from { rotate: 7deg; }
	}
	.essay {
		max-width: 17rem;
	}
	.essay blockquote {
		padding-block: 0.375rem 0.875rem;
		color: var(--muted);
	}
	.essay span {
		margin-right: 0.5rem;
		padding: 0.1875rem 0.5625rem;
		border-radius: 99px;
		background: var(--tint);
		font-size: 0.8125rem;
		color: var(--ink);
	}
	.year h3 small {
		font: 400 0.875rem/1.4 var(--ui);
		letter-spacing: 0;
		color: var(--muted);
	}
	.months {
		display: flex;
		gap: 0.4375rem;
		padding-top: 1rem;
	}
	.months > div {
		display: grid;
		justify-items: center;
		gap: 0.3125rem;
	}
	.months b {
		width: 0.75rem;
		height: 0.75rem;
		border-radius: 0.25rem;
		background: var(--btn);
	}
	.months .on {
		background: var(--hue);
		animation: pop 0.5s var(--spring) calc(var(--written) + 0.3s + var(--m) * 0.045s) backwards;
	}
	.months small {
		padding-top: 0.125rem;
		font-size: 0.6875rem;
		color: var(--hint);
	}
	@media (max-width: 599px) {
		.segments {
			flex: 1 0 100%;
		}
		.tongues {
			margin-left: 0.25rem;
		}
	}
	@media (min-width: 760px) {
		.play {
			grid-template-columns: minmax(0, 11fr) minmax(0, 9fr);
			grid-template-rows: 1fr;
			min-height: 19rem;
		}
		pre {
			padding: 1.5rem 0 1.5rem 1.5rem;
		}
		.result {
			padding: 1.5rem;
		}
	}
	@media (prefers-reduced-motion: reduce) {
		.demo * ,
		.demo *::before {
			animation: none !important;
		}
	}
</style>
