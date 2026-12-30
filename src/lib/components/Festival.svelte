<script lang="ts">
	import { EVENTS, type EventId } from '$lib/icons';
	import { isStill } from '$lib/paint';

	let { day }: { day: EventId } = $props();

	// Small enough for the space above the type. Keep the letters and the hit area intact.
	const motifs = {
		newyear: 'burst', reyes: 'crown', christmas: 'snow', diwali: 'lamp', gurpurab: 'lamp',
		dussehra: 'flower', thanksgiving: 'leaf', halloween: 'bat', republic: 'flag', lunar: 'lantern',
		valentine: 'heart', shivaratri: 'moon', women: 'flower', holi: 'paint', eid: 'moon',
		sankranti: 'kite', carnival: 'paint', patrick: 'leaf', fallas: 'flame', nowruz: 'leaf',
		baisakhi: 'leaf', earth: 'leaf', easter: 'flower', books: 'book', sanjuan: 'flame',
		midsummer: 'flower', pride: 'rainbow', sanfermin: 'scarf', independence: 'flag', rakhi: 'flower',
		janmashtami: 'feather', ganesh: 'flower', onam: 'flower', tomatina: 'tomato', autumn: 'moon',
		dead: 'flower', hanukkah: 'lamp'
	} as const satisfies Record<EventId, string>;
	const motif = $derived(motifs[day]);
	const colour = $derived(day === 'hanukkah' ? '#6498ec' : day === 'patrick' || day === 'earth' ? '#48b789' :
		day === 'women' || day === 'shivaratri' ? '#b18bf2' : day === 'books' || day === 'valentine' ? '#ef5978' : '#f6aa35');
	const botanical = $derived(motif === 'flower' || motif === 'leaf' || motif === 'book' || motif === 'feather');
	const petals = $derived(day === 'onam' || day === 'dead' ? '#f57524' : day === 'women' ? '#ac77ee' :
		day === 'ganesh' || day === 'books' ? '#ea4963' : day === 'easter' ? '#ea90bc' : '#ffbb42');
	const foliage = $derived(day === 'thanksgiving' ? '#cf713d' : day === 'baisakhi' ? '#d89a30' : '#43996e');
</script>

{#snippet bloom()}
	{#each Array(8) as _, i (i)}
		<ellipse cy="-4" rx="1.85" ry="3.4" fill={petals} transform="rotate({i * 45})" />
	{/each}
	<circle r="3.7" fill="#b84b32" /><circle r="2.5" fill="#ffdf78" />
{/snippet}

<svg viewBox="0 0 110 44" aria-hidden="true" data-event={day} class={{ still: isStill() }} style:color={colour} stroke-linecap="round" stroke-linejoin="round">
	<title>{EVENTS.find(({ id }) => id === day)?.name}</title>
	{#if botanical}
		<!-- A flowering vine follows the baseline, clear of the type. -->
		<path class="thread" d="M1 40C27 29 64 49 106 36" stroke={foliage} stroke-width="1.1" fill="none" />
		{#each [[9,38],[24,37],[39,38.5],[56,40.5],[73,41],[91,39.5]] as [x,y], i (x)}
			<g transform="translate({x} {y}) rotate({i % 2 ? -12 : 12})">
				<g class="sprig" style:animation-delay={-i * 0.68 + 's'} fill={foliage}>
					<path d="M0 0Q-6 1-7-4Q-2-4 0 0M0 0Q5-1 7 3Q2 4 0 0" />
					{#if i % 2 && (motif === 'flower' || motif === 'book')}
						<g transform="scale(.58)">{@render bloom()}</g>
					{/if}
				</g>
			</g>
		{/each}
	{:else if motif === 'snow' || motif === 'lantern' || motif === 'lamp'}
		<g transform="translate(0 {motif === 'lantern' ? -2 : 0})">
			<path d="M1 1Q23 9 47 2Q69 10 93 1" stroke={motif === 'snow' ? '#589b75' : '#d79645'} stroke-width="1" fill="none" />
			{#each [9,24,39,55,71,86] as x, i (x)}
				<g transform="translate({x} {[3,5,4,4,5.5,3.5][i]})">
					<g class="pendant" style:animation-delay={i * -0.7 + 's'}>
						{#if motif === 'lantern' && i % 2}
							<rect x="-3.8" y=".5" width="7.6" height="6.5" rx="3" fill="#ec4031" />
							<path d="M-2 .5H2M-2 7H2M0 1V6M0 7v2" stroke="#ffcc5c" />
						{:else}
							<path d="M0 0V2" stroke="#98794a" />
							<g transform="translate(0 3)" fill={motif === 'snow' ? ['#f14e4c','#ffcc64','#55bd96'][i % 3] : colour}>
								<circle class="glint" r="4.4" fill-opacity=".25" style:animation-delay={-i * .9 + 's'} />
								<circle r="2" /><circle r=".88" fill="#fff6c5" />
							</g>
						{/if}
					</g>
				</g>
			{/each}
		</g>
	{:else if motif === 'rainbow' || motif === 'flag'}
		{#each motif === 'flag' ? ['#ed8c36','#dedede','#30a566'] : ['#ef5350','#fb9636','#eabe39','#36b57b','#518bf0','#ae75df'] as ink, i (ink)}
			<path class="thread" d="M2 36Q23 33 54 37T107 36" transform="translate(0 {i * 1.1})" stroke={ink} stroke-width="1.4" fill="none" style:animation-delay={i * 0.08 + 's'} />
		{/each}
		{#if motif === 'flag'}
			<circle cx="54" cy="38" r="4.2" fill="white" stroke="#315aa1" />
			<path d="M50 38h8M54 34v8M51 35l6 6m0-6-6 6" stroke="#315aa1" stroke-width=".8" />
		{/if}
	{:else if motif === 'burst' || motif === 'paint'}
		{#each [26,54,80] as x, i (x)}
			<g transform="translate({x} {i === 1 ? 5 : 7})">
				<g class="burst" style:animation-delay={-i * 1.2 + 's'}>
					{#each Array(8) as _, j (j)}
						<path d="M0-2.5V-5" transform="rotate({j * 45})" stroke={['#f65a87','#f9b436','#41bea8','#ab83ed'][(i+j)%4]} stroke-width="1.6" />
					{/each}
				</g>
			</g>
		{/each}
	{:else}
		{#each [12,36,67,83] as x, i (x)}
			<g transform="translate({x} {[5,10,5,11][i]})">
				<path class="glint" style:animation-delay={i * -0.85 + 's'} fill="currentColor" d="M0-3Q.5-.5 2.6 0Q.5.5 0 3Q-.5.5-2.6 0Q-.5-.5 0-3" />
			</g>
		{/each}
	{/if}
	{#if motif !== 'flag' && motif !== 'rainbow'}
		<g transform="translate(103 7)">
			<g class="charm">
				{#if motif === 'lamp' || motif === 'flame'}
					<g class="flame">
						<path d="M0 2Q-6 0 1-8Q1-5 3-3Q6 1 0 2" fill="#ff922c" />
						<path d="M0 2Q-3 0 0-4Q3 0 0 2" fill="#ffeb86" />
					</g>
					<path d="M-7 1Q0 4 7 1Q0 13-7 1" fill={day === 'hanukkah' ? colour : '#df6337'} />
					<path d="M-6 2Q0 5 6 2" stroke="#ffd770" fill="none" />
				{:else if day === 'autumn'}
					<circle r="7" fill="#ffd270" /><path d="M-9 4h5q2-5 5 0h5" fill="none" stroke="#86aee4" stroke-width="1.6" />
				{:else if motif === 'moon'}
					<path class="glint" d="M4-6L5-4L7-3L5-2L4 0L3-2L1-3L3-4Z" fill="currentColor" />
					<path d="M3-6A7 7 0 1 0 7 3A6.5 6.5 0 0 1 3-6" fill="currentColor" />
				{:else if motif === 'burst' || motif === 'paint'}
					{#each Array(10) as _, i (i)}<path d="M0-3V-7" transform="rotate({i * 36})" stroke={i % 2 ? '#ef7188' : colour} stroke-width="1.6" />{/each}
				{:else if motif === 'crown'}
					<path d="M-6 4L-8-4L-3 0L0-6L3 0L8-4L6 4Z" fill="currentColor" />
				{:else if motif === 'snow'}
					<path d="M-7 0H7M-4-6L4 6M4-6L-4 6" stroke="#7dbbe9" stroke-width="1.6" />
				{:else if motif === 'bat'}
					<circle r="7" fill="#ff9937" /><path d="M-8-3Q-5-5-2-2L-1-4L1-2L2-4V-2Q5-5 8-3Q5-2 6 1Q2 0 0 4Q-2 0-6 1Q-5-2-8-3" fill="#372048" />
				{:else if motif === 'heart'}
					<path d="M0 6C-15-4-4-10 0-4C4-10 15-4 0 6" fill="currentColor" />
				{:else if motif === 'book'}
					<path d="M0-3Q-3-6-7-5V4Q-3 3 0 6Q3 3 7 4V-5Q3-6 0-3V6" fill="none" stroke="currentColor" stroke-width="1.6" />
				{:else if motif === 'kite'}
					<path d="M0 6Q-2 10-9 6" stroke="#d28847" fill="none" /><path d="M0-7L6-1L0 7L-6-1Z" fill="#ec6361" /><path d="M0-7L6-1H-6Z" fill="#ffc650" />
				{:else if motif === 'leaf' || motif === 'feather'}
					<path d="M-5 6Q-8-5 6-7Q8 4-5 6" fill={day === 'thanksgiving' ? '#e28247' : '#42af82'} />
					<path d="M-7 8L2-3" stroke="#306954" />
					{#if motif === 'feather'}<circle cx="1" cy="-2" r="3" fill="#164cb6" stroke="#edbe58" />{/if}
				{:else if motif === 'tomato'}
					<circle r="6" fill="#ea473e" /><path d="M-5-6L0-5L4-7L2-4L4-2L0-3L-4-2L-2-4Z" fill="#44914b" />
				{:else if motif === 'scarf'}
					<path d="M-8-4L4 0L8-5L5 2L7 7L1 3Z" fill="#e83543" />
				{:else if motif === 'flower'}
					{@render bloom()}
				{/if}
			</g>
		</g>
	{/if}
</svg>

<style>
	svg { position: absolute; width: 100%; height: auto; left: 0; top: 42%; translate: 0 -50%; pointer-events: none; overflow: visible; }
	.charm { animation: sway 4s ease-in-out infinite alternate; }
	.pendant, .sprig { animation: swing 2.8s ease-in-out infinite alternate; }
	.flame { animation: flicker 1.1s ease-in-out infinite alternate; transform-origin: 0 2px; }
	.burst { animation: blossom 3.6s ease-out infinite; }
	.glint { animation: twinkle 2.6s ease-in-out infinite alternate; }
	.thread { stroke-dasharray: 120; animation: trace 1.3s var(--ease) backwards; }
	.still * { animation: none; }
	@keyframes swing { from { transform: rotate(-10deg); } to { transform: rotate(10deg); } }
	@keyframes flicker { from { transform: skewX(-9deg) scaleY(.84); } to { transform: skewX(8deg); } }
	@keyframes blossom {
		0%, 100% { opacity: 0; transform: scale(.35); }
		18%, 60% { opacity: 1; transform: scale(.9); }
		85% { opacity: 0; transform: scale(1.3); }
	}
	@keyframes sway { from { transform: rotate(-9deg); } to { transform: translateY(-1.2px) rotate(8deg); } }
	@keyframes twinkle { from { opacity: 0.4; transform: scale(0.7); } to { opacity: 1; transform: scale(1.05); } }
	@keyframes trace { from { stroke-dashoffset: 120; } }
</style>
