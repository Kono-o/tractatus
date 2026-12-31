<script lang="ts">
	import { MAKER, SOURCE } from '$lib/maker';
	import '../styles/app.css';
	import { onMount, tick, untrack } from 'svelte';
	import { beforeNavigate, goto, onNavigate, preloadCode, preloadData } from '$app/navigation';
	import { navigating, page, updated } from '$app/state';
	import { auth } from '$lib/api/auth.svelte';
	import { errorMessage } from '$lib/api/errors';
	import { sendWaiting } from '$lib/api/supabase';
	import { outdate } from '$lib/era';
	import { count } from '$lib/format';
	import { net } from '$lib/offline/net.svelte';
	import { stock } from '$lib/offline/stock';
	import { faceOf, setFace } from '$lib/covers';
	import { arrive, bloom, direction, hintFrom, pick, setDown } from '$lib/journey';
	import { lightOf } from '$lib/light';
	import { profileHref } from '$lib/links';
	import { isNativeApp, opening, startNativeShell } from '$lib/native';
	import { isNew, met } from '$lib/met';
	import { hold, isStill, makeReady, wake } from '$lib/paint';
	import { wakeSheets } from '$lib/sheets';
	import { apiDocs } from '$lib/site';
	import { forgetResources, refreshResources } from '$lib/resource.svelte';
	import { leaving, startViews, type View } from '$lib/view.svelte';
	import { sendLeft } from '$lib/stores/clock';
	import { dialogs } from '$lib/stores/dialogs.svelte';
	import { dyeOf } from '$lib/stores/dyes.svelte';
	import { chats } from '$lib/stores/chats.svelte';
	import { diary } from '$lib/stores/diary.svelte';
	import { light } from '$lib/stores/light.svelte';
	import type { News } from '$lib/push';
	import { ping } from '$lib/stores/ping.svelte';
	import { push } from '$lib/stores/push.svelte';
	import { apiKey } from '$lib/stores/apikey.svelte';
	import { sessions } from '$lib/stores/sessions.svelte';
	import { recent } from '$lib/stores/recent.svelte';
	import { shelf } from '$lib/stores/shelf.svelte';
	import { social } from '$lib/stores/social.svelte';
	import { yearly } from '$lib/stores/yearly.svelte';
	import { theme } from '$lib/stores/theme.svelte';
	import { tint } from '$lib/stores/tint.svelte';
	import { toasts } from '$lib/stores/toasts.svelte';
	import Eye from '$lib/components/Eye.svelte';
	import Ahead, { type Hint } from '$lib/components/Ahead.svelte';
	import AuthForm from '$lib/components/AuthForm.svelte';
	import BlockReader from '$lib/components/BlockReader.svelte';
	import Boot from '$lib/components/Boot.svelte';
	import Empty from '$lib/components/Empty.svelte';
	import GetApp from '$lib/components/GetApp.svelte';
	import Header from '$lib/components/Header.svelte';
	import LibraryNav from '$lib/components/LibraryNav.svelte';
	import Light from '$lib/components/Light.svelte';
	import ListSheet from '$lib/components/ListSheet.svelte';
	import LogSheet from '$lib/components/LogSheet.svelte';
	import PickSheet from '$lib/components/PickSheet.svelte';
	import PullToRefresh from '$lib/components/PullToRefresh.svelte';
	import RecoverySheet from '$lib/components/RecoverySheet.svelte';
	import ReportSheet from '$lib/components/ReportSheet.svelte';
	import Ping from '$lib/components/Ping.svelte';
	import Sheet from '$lib/components/Sheet.svelte';
	import TabBar from '$lib/components/TabBar.svelte';
	import Toasts from '$lib/components/Toasts.svelte';
	import UpdatePrompt from '$lib/components/UpdatePrompt.svelte';
	import titleFont from '@fontsource-variable/newsreader/files/newsreader-latin-opsz-normal.woff2?url';
	import uiFont from '@fontsource-variable/instrument-sans/files/instrument-sans-latin-wght-normal.woff2?url';

	let { children } = $props();

	/** One conversation takes a phone's whole screen, with its own way back. */
	const talking = $derived(page.route.id === '/messages/[id]' && auth.signedIn);
	const messages = $derived(page.route.id?.startsWith('/messages') ?? false);

	/** Only downloaded when first opened. */
	const quickSearch = () => import('$lib/components/QuickSearch.svelte');
	const welcome = () => import('$lib/components/Welcome.svelte');
	const shareSheet = () => import('$lib/components/ShareSheet.svelte');
	const moreSheet = () => import('$lib/components/MoreSheet.svelte');
	const sendSheet = () => import('$lib/components/SendSheet.svelte');
	const newChat = () => import('$lib/components/NewChat.svelte');
	const offlineSheet = () => import('$lib/components/OfflineSheet.svelte');
	const signOutSheet = () => import('$lib/components/SignOutSheet.svelte');
	const intro = () => import('$lib/components/Intro.svelte');
	let native = $state(false);
	/** The app has just been opened. A website is simply there. */
	let booting = $state(isNativeApp());
	/** And for the first time ever, by somebody we do not know. */
	let meeting = $state(isNativeApp() && isNew());

	/** The eye that woke up has not gone anywhere, and the first pages go on from there. */
	let woken = $state(false);
	/** Whether they come next. It is not long before we know, and longer than that nobody should wait. */
	async function greet(): Promise<boolean> {
		const wait = (ms: number) => new Promise<void>((done) => setTimeout(done, ms));
		await Promise.race([opening, wait(1500)]);
		if (!meeting || page.url.pathname !== '/') return false;
		for (let waited = 0; !auth.ready && waited < 1500; waited += 50) await wait(50);
		if (!auth.ready || auth.signedIn) return false;
		return (woken = await Promise.race([intro().then(() => true, () => false), wait(1500).then(() => false)]));
	}

	/** What the page shows. It may still be on its way, and the page waits for it here. */
	const view = $derived(page.error ? undefined : (page.data.view as View<Record<string, any>> | undefined));
	const waiting = $derived(Boolean(view && !view.ready));
	/** The editor brings its own bar and hides everything else, and so do the slides of a year. */
	const focused = $derived(['/write/[id]', '/write/new', '/year/[year]', '/[username]/year/[year]'].includes(page.route.id ?? '') && !page.error && !view?.problem);
	let hint = $state.raw<Hint>({});
	let stage = $state<HTMLElement>();
	/** The rooms of the library keep their tabs while what is under them changes. */
	const room = $derived(/^\/(diary|shelf|lists|write|stats)$/.test(page.route.id ?? '') || (page.route.id === '/[username]' && auth.username !== null && page.params.username === `@${auth.username}`));

	/** The server cannot know the hour where the reader is. */
	let hour = $state(18);
	const face = $derived(view?.ready && view.value.book?.olid ? faceOf(view.value.book.olid) : undefined);
	/** What the light is made of. Before the page is there, what its link gave away is enough. */
	const known = $derived.by<Record<string, any>>(() => {
		if (view?.ready) return face ? { ...view.value, book: { ...view.value.book, cover: face } } : view.value;
		if (!waiting) return {};
		const { title, cover, seed, picture } = hint;
		return { ...(title && { book: { title, cover }, log: { title, coverUrl: cover } }), ...(seed && { profile: { avatarSeed: seed, avatarUrl: picture } }) };
	});
	const lit = $derived(tint.over(lightOf(page.error ? null : page.route.id, page.params.part ? { part: page.params.part } : known, hour, dyeOf)));
	// What glows elsewhere takes its colours from the same light.
	$effect(() => void (light.colours = lit.mood.slice(1)));

	// Whoever wants movement again should not have to scroll for it.
	$effect(() => {
		if (!isStill()) wake(), wakeSheets();
	});

	onMount(() => {
		theme.start();
		hour = new Date().getHours();
		auth.start(lost);
		native = isNativeApp();
		void startNativeShell(() => dialogs.closeTop(), () => dialogs.closeAll());
		startViews();
		// A notification of the browser was pressed, and this tab was open already.
		navigator.serviceWorker?.addEventListener('message', ({ data }) => {
			if (data?.type !== 'open') return;
			dialogs.closeAll();
			void goto(data.path);
		});
		document.documentElement.classList.remove('tinted');
		warmUp();
		const stops = [social.watch(), net.start(), yearly.watch()];
		return () => stops.forEach((stop) => stop());
	});

	/** An address can name a place in its page. When the page comes after the jump, so does the place. */
	let late = false;
	$effect(() => {
		if (waiting) return void (late = true);
		if (late) {
			if (stage) bloom(stage, untrack(() => Boolean(hint.title || hint.seed)));
			try {
				document.getElementById(decodeURIComponent(untrack(() => page.url.hash)).slice(1))?.scrollIntoView();
			} catch {
				/* a stray percent sign names nothing */
			}
		}
		late = false;
	});

	$effect(() => {
		if (view?.moved) void goto(view.moved, { replaceState: true });
	});

	/** Their session is over and they did not end it here. Said once they are looking. */
	async function lost(): Promise<void> {
		if (document.hidden) return document.addEventListener('visibilitychange', lost, { once: true });
		await tick();
		if (auth.signedIn) return;
		// A page that belongs to somebody has the form on it already.
		const action = document.querySelector('.gate') ? undefined : { label: 'Sign in', run: () => void (dialogs.signIn = { reason: 'Sign in again to go on where you were.' }) };
		toasts.show('You were signed out', { mark: 'out', action });
	}

	$effect(() => {
		if (auth.userId && social.countsTime) sendLeft();
	});

	/** While nobody is waiting for anything, what is most likely to be opened next is fetched. */
	function warmUp() {
		if ((navigator as Navigator & { connection?: { saveData?: boolean } }).connection?.saveData) return;
		const idle = window.requestIdleCallback ?? ((run: () => void) => setTimeout(run, 1500));
		idle(makeReady, { timeout: 2500 });
		idle(() => {
			for (const path of ['/', '/books', '/diary', '/search', '/book/OL1W', '/@reader', '/@reader/essay', '/settings', '/stats']) void preloadCode(path).catch(() => {});
			if (matchMedia('(pointer: coarse)').matches && page.url.pathname !== '/books') void preloadData('/books').catch(() => {});
			diary.need(auth.userId);
			// Panels that should be there the moment they are asked for.
			void Promise.all([shareSheet(), moreSheet(), signOutSheet(), offlineSheet()]).catch(() => {});
			if (isNativeApp()) void import('$lib/native/sharing').then(({ onPhone }) => onPhone.ask());
			// The website keeps itself, so that it can be opened without a connection, but not from somebody who only looks in. The app is all there.
			else setTimeout(() => void navigator.serviceWorker?.ready.then(({ active }) => active?.postMessage({ type: 'keep' })).catch(() => {}), 12_000);
		}, { timeout: 4000 });
	}

	/** What a reader is likely to want when there is no connection. */
	$effect(() => {
		if (!auth.userId || !auth.username || !net.online) return;
		const timer = setTimeout(() => void stock(), 9000);
		return () => clearTimeout(timer);
	});

	/** The connection went, or it is back: then what was done without one is sent, and everything is read again. */
	let away = false;
	$effect(() => {
		const { online } = net;
		untrack(() => {
			if (!online && !away) toasts.show(auth.signedIn ? 'You are offline. What you do is kept on this device' : 'You are offline. Pages you have opened are still here', { mark: 'offline' });
			if (online && away) void comeBack();
			away = !online;
		});
	});
	/** Also when the app was closed before anything could be sent. */
	$effect(() => {
		if (auth.userId && net.online && net.waiting.length) untrack(() => void comeBack());
	});
	let coming: string | null | undefined;
	async function comeBack(): Promise<void> {
		const reader = auth.userId;
		if (coming === reader) return;
		coming = reader;
		try {
			await syncChanges(reader);
		} finally {
			if (coming === reader) coming = undefined;
		}
	}
	async function syncChanges(reader: string | null): Promise<void> {
		toasts.drop('offline');
		dialogs.offline = false;
		chats.resume();
		const { done, refused } = await sendWaiting();
		if (reader !== auth.userId) return;
		for (const { fn, args, says, why } of refused) {
			// Nothing that was written is thrown away without their knowing.
			const lost = fn === 'save_reading_log' && args.p_review ? { label: 'Open it', run: () => reopen(args) } : undefined;
			toasts.show(`${says} could not be saved. ${why}`, { mark: 'error', action: lost });
		}
		if (done) toasts.show(`Back online. ${count(done, 'change')} saved`, { mark: 'done' });
		outdate();
		if (diary.status === 'failed') diary.need(auth.userId, true);
		await refresh();
		if (done && reader === auth.userId) dialogs.logsRevision++;
	}
	function reopen(a: Record<string, any>): void {
		dialogs.editLog({ bookId: a.p_book_id, title: a.p_title, bookAuthor: a.p_author, coverUrl: a.p_cover_url }, {
			id: a.p_id, bookId: a.p_book_id, title: a.p_title, bookAuthor: a.p_author, coverUrl: a.p_cover_url, rating: a.p_rating, liked: a.p_liked, reread: a.p_reread, review: a.p_review,
			spoilers: a.p_spoilers, page: a.p_page, pageCount: a.p_page_count, startDate: a.p_start_date, endDate: a.p_end_date, createdAt: new Date().toISOString()
		});
	}

	async function refresh() {
		const reader = auth.userId;
		const results = await Promise.all([
			view?.refresh() ?? true,
			refreshResources(),
			reader && diary.status === 'ready' && diary.need(reader, true),
			reader && shelf.load(reader, true),
			reader && social.load(reader)
		]).catch((e) => [toasts.error(errorMessage(e))]);
		if (results[0] === false && net.online) toasts.error('Could not refresh. Check your connection and try again.');
	}

	// Whoever is signed in knows what this is, also after they have signed out.
	$effect(() => {
		if (meeting && auth.signedIn) (meeting = false), met();
	});

	/** A notification, while they are looking at the app. */
	function heard(news: News): void {
		void social.load(auth.userId);
		if (news.channel === 'messages') chats.heard(news.path, page.url.pathname);
		if (!focused) ping.show(news, page.url.pathname);
	}
	$effect(() => ping.drop(page.url.pathname));

	let last: string | null = null;
	$effect(() => {
		const reader = auth.userId;
		untrack(() => {
			if (last && last !== reader) {
				// Whoever is next at this computer need not know what was looked for.
				apiKey.value = '';
				sessions.reset();
				toasts.clear();
				recent.clear();
				dialogs.forget();
				yearly.forget();
				ping.drop();
			}
			last = reader;
			forgetResources();
			diary.follow(reader);
			chats.follow(reader);
			void shelf.load(reader);
			void social.load(reader);
			void push.follow(reader, heard).catch(() => {});
		});
	});

	$effect(() => {
		const reader = auth.userId;
		if (reader && yearly.year !== null && net.online) {
			untrack(() => void yearly.tell().then((told) => {
				if (told && reader === auth.userId) void social.load(reader);
			}));
		}
	});

	// Notifications are on from the start. The phone or browser asks once whether that is all right, when nothing else is asked.
	$effect(() => {
		if (booting || !auth.signedIn || !push.open || dialogs.busy || focused) return;
		if (push.needsPress) {
			const offer = () => void push.offer();
			document.addEventListener('click', offer, { once: true });
			return () => document.removeEventListener('click', offer);
		}
		const timer = setTimeout(() => void push.offer(), 1200);
		return () => clearTimeout(timer);
	});

	// After a release the old files are gone from the server, so take the new ones between two pages.
	beforeNavigate(({ from, to, type, willUnload, cancel }) => {
		leaving(from?.url.href ?? '', to?.url.href ?? '', type === 'popstate');
		if (!updated.current || willUnload || !to?.url || focused) return;
		cancel();
		location.href = to.url.href;
	});

	const isBook = (route?: string | null) => /\/book\/\[olid\]$/.test(route ?? '');
	onNavigate(({ from, to, type, ...navigation }) => {
		const [here, there] = [from?.url.pathname, to?.url.pathname];
		// Typing in search rewrites the address; that is not a page change.
		if (!here || !there || here === there) return;
		// Long enough for the new page to be put together.
		hold(90);
		const back = type === 'popstate';
		const pressed = type === 'link' ? ((navigation as { event?: Event }).event?.target as Element | null) : null;
		hint = hintFrom(pressed);
		// A cover that was pressed is carried to its place on the book's page, and on the way back returned to its own.
		const opening = isBook(to?.route.id) && !isBook(from?.route.id);
		if (to?.route.id === '/book/[olid]') setFace(to.params?.olid, hint.cover);
		const carried = opening ? pick(pressed?.closest('a, article, li')?.querySelector<HTMLElement>('span.cover'))
			: back && isBook(from?.route.id) ? pick(stage?.querySelector<HTMLElement>('.jacket span.cover')) : null;
		const part = stage?.querySelector('[data-stage]');
		return () => {
			const kept = part?.isConnected ? part : null;
			if (carried) setDown(carried, () => stage?.querySelector(opening ? '.jacket span.cover' : `a[href="${CSS.escape(here)}"] span.cover`));
			// Some pages keep what is around them, and only a part of them is new.
			if (stage) arrive(kept ?? stage, direction(here, there, back, auth.username ? profileHref(auth.username) : undefined));
		};
	});

	function onkeydown(event: KeyboardEvent) {
		const palette = (event.ctrlKey || event.metaKey) && event.key.toLowerCase() === 'k';
		if (!palette && (event.key !== '/' || event.ctrlKey || event.metaKey || event.altKey)) return;
		if (focused || (event.target as HTMLElement).closest(palette ? 'dialog' : 'input, textarea, select, [contenteditable], dialog')) return;
		event.preventDefault();
		if (!palette && page.route.id === '/search') document.querySelector<HTMLInputElement>('main input[type=search]')?.focus();
		else dialogs.search = true;
	}
</script>

<svelte:window {onkeydown} />
<svelte:head>
	<link rel="preload" href={titleFont} as="font" type="font/woff2" crossorigin="anonymous" />
	<link rel="preload" href={uiFont} as="font" type="font/woff2" crossorigin="anonymous" />
</svelte:head>

<Light page {lit} busy={waiting || Boolean(navigating.to)} />
{#if focused}
	{#if waiting}<div class="soon" aria-busy="true"><Eye open={1} from={0} mood="reading" size={64} /></div>{:else}{@render children()}{/if}
{:else}
	<a class="skip" href="#main">Skip to content</a>
	<div class={['app', { talking, messages }]}>
		<Header />
		<PullToRefresh onrefresh={refresh} enabled={!dialogs.busy && !talking} />
		<main id="main" tabindex="-1">
			{#if room && auth.signedIn}<div class="shell library-page"><LibraryNav /></div>{/if}
			<div bind:this={stage}>
				{#if view?.problem}
					{const missing = $derived(view.problem.status === 404)}
					{const cut = $derived(!missing && !net.online)}
					<div class="shell">
						<Empty title={missing ? 'Whereof one cannot speak' : cut ? 'You are offline' : 'Could not open this'} body={cut ? 'This page has not been opened on this device yet. It loads by itself when you are back online.' : view.problem.message} eye={missing ? 'searching' : cut ? 'dozing' : 'still'}>
							{#if missing}<a class="btn" href="/">Back to the feed</a><a class="btn btn--quiet" href="/search">Search</a>
							{:else}<button type="button" class="btn" onclick={() => view?.refresh()}>Try again</button>{#if cut}<button type="button" class="btn btn--quiet" onclick={() => (dialogs.offline = true)}>What still works</button>{/if}{/if}
						</Empty>
					</div>
				{:else if waiting}
					<Ahead route={page.route.id} params={page.params as Record<string, string>} {hint} />
				{:else}
					{@render children()}
				{/if}
			</div>
		</main>
		<footer>
			<p><a href="/about">About</a>{#if !native}<a href="/app">App</a>{/if}<a {...apiDocs()}>API</a><a href="/privacy">Privacy</a><a href="/terms">Terms</a>{#if !native}<a href="/feed.xml" data-sveltekit-reload>RSS</a>{/if}</p>
			<a class="maker" href={MAKER.href} target="_blank" rel="noopener">Made by<img src={MAKER.face} alt="" width="20" height="20" loading="lazy" /><b>{MAKER.name}</b></a>
			<a href={SOURCE} target="_blank" rel="noopener">Version {__APP_VERSION__}</a>
		</footer>
	</div>
	{#if !native}<GetApp />{/if}
{/if}
<!-- By itself, so that it can sink out of sight while the editor is already there. -->
{#if !focused}<div class={{ talking }}><TabBar /></div>{/if}

{#if dialogs.signIn}
	<Sheet title="Tractatus" onclose={() => (dialogs.signIn = null)}>
		<AuthForm reason={dialogs.signIn.reason} join={dialogs.signIn.join} ondone={() => (dialogs.signIn = null)} />
	</Sheet>
{/if}
{#if dialogs.log}
	{#key dialogs.log}
		<LogSheet {...dialogs.log} />
	{/key}
{/if}
{#if dialogs.pick}<PickSheet {...dialogs.pick} />{/if}
{#if dialogs.lists && auth.signedIn}{#key dialogs.lists}<ListSheet book={dialogs.lists} />{/key}{/if}
{#if dialogs.search}
	{#await quickSearch() then { default: QuickSearch }}<QuickSearch />{/await}
{/if}
{#if dialogs.share}
	{#key dialogs.share}{#await shareSheet() then { default: ShareSheet }}<ShareSheet {...dialogs.share} />{/await}{/key}
{/if}
{#if dialogs.send && auth.signedIn}
	{#key dialogs.send}{#await sendSheet() then { default: SendSheet }}<SendSheet of={dialogs.send} />{/await}{/key}
{/if}
{#if dialogs.newChat && auth.signedIn}
	{#await newChat() then { default: NewChat }}<NewChat />{/await}
{/if}
{#if dialogs.more}
	{#key dialogs.more}{#await moreSheet() then { default: MoreSheet }}<MoreSheet about={dialogs.more} />{/await}{/key}
{/if}
{#if dialogs.block && auth.signedIn}<BlockReader person={dialogs.block} />{/if}
{#if dialogs.report}<ReportSheet {...dialogs.report} />{/if}
{#if dialogs.offline && !net.online}
	{#await offlineSheet() then { default: OfflineSheet }}<OfflineSheet />{/await}
{/if}
{#if dialogs.signOut && auth.signedIn}
	{#await signOutSheet() then { default: SignOutSheet }}<SignOutSheet />{/await}
{/if}
{#if dialogs.recovery && auth.signedIn}<RecoverySheet />{/if}
{#if dialogs.welcome && auth.signedIn}
	{#await welcome() then { default: Welcome }}<Welcome />{/await}
{/if}
{#if meeting && !booting && auth.ready && !auth.signedIn && page.url.pathname === '/'}
	{#await intro() then { default: Intro }}<Intro {woken} onend={() => (meeting = false)} />{/await}
{/if}
{#if native && !booting}<UpdatePrompt writing={focused} />{/if}
<Toasts />
<Ping />
{#if booting}<Boot ready={!waiting} stay={greet} onend={() => (booting = false)} />{/if}

<style>
	.soon {
		display: grid;
		place-items: center;
		min-height: 100dvh;
	}
	.app {
		display: flex;
		flex-direction: column;
		min-height: 100dvh;
		padding-bottom: calc(var(--tabbar-h) + var(--safe-bottom));
	}
	.messages footer {
		display: none;
	}
	@media (max-width: 899px) {
		.app.talking > :global(header),
		div.talking:not(.app) {
			display: none;
		}
		.app.talking {
			padding-bottom: 0;
		}
	}
	main {
		flex: 1;
		width: 100%;
		/* A page that comes in from the side would make the screen wider on its way. */
		overflow-x: clip;
		outline: none;
	}
	footer {
		padding: 2.25rem var(--pad) 1.25rem;
		font: 0.8125rem var(--ui);
		text-align: center;
		color: var(--hint);
	}
	footer p {
		display: flex;
		flex-wrap: wrap;
		justify-content: center;
		gap: 0.375rem 1.25rem;
		margin-bottom: 0.375rem;
		color: var(--muted);
	}
	.maker {
		display: inline-flex;
		align-items: center;
		gap: 0.375rem;
		margin-right: 0.75rem;
	}
	.maker b {
		font-weight: 520;
		color: var(--ink);
	}
	.maker img {
		width: 1.375rem;
		height: 1.375rem;
		padding: 0.125rem;
		border-radius: 50%;
		background: #000;
		transition: rotate 0.5s var(--spring);
	}
	.maker:hover img {
		rotate: -14deg;
	}
	footer a:hover {
		color: var(--ink);
	}
	.skip {
		position: fixed;
		z-index: 40;
		top: -4rem;
		left: 1rem;
		padding: 0.5rem 1rem;
		background: var(--ink);
		color: var(--bg);
		border-radius: 0 0 0.75rem 0.75rem;
	}
	.skip:focus {
		top: 0;
	}
</style>
