<script lang="ts">
	import { copyText } from '$lib/clipboard';
	import { onDestroy, tick } from 'svelte';
	import ArrowDown from '@lucide/svelte/icons/arrow-down';
	import ArrowUp from '@lucide/svelte/icons/arrow-up';
	import ChevronLeft from '@lucide/svelte/icons/chevron-left';
	import Copy from '@lucide/svelte/icons/copy';
	import Ellipsis from '@lucide/svelte/icons/ellipsis';
	import Flag from '@lucide/svelte/icons/flag';
	import Heart from '@lucide/svelte/icons/heart';
	import Info from '@lucide/svelte/icons/info';
	import Paperclip from '@lucide/svelte/icons/paperclip';
	import Reply from '@lucide/svelte/icons/reply';
	import RotateCcw from '@lucide/svelte/icons/rotate-ccw';
	import Undo2 from '@lucide/svelte/icons/undo-2';
	import X from '@lucide/svelte/icons/x';
	import { goto } from '$app/navigation';
	import { auth } from '$lib/api/auth.svelte';
	import { errorMessage } from '$lib/api/errors';
	import type { Message, Ref } from '$lib/api/schema';
	import { whenViewed } from '$lib/viewed';
	import { anchored } from '$lib/anchored';
	import { count, today } from '$lib/format';
	import { profileHref } from '$lib/links';
	import { swap, unfold } from '$lib/motion';
	import { NAMES, laidOut } from '$lib/refs';
	import { chats, titleOf, type Sending } from '$lib/stores/chats.svelte';
	import { dialogs } from '$lib/stores/dialogs.svelte';
	import { toasts } from '$lib/stores/toasts.svelte';
	import { buzz, spark } from '$lib/touch';
	import Attachments from './Attachments.svelte';
	import Avatar from './Avatar.svelte';
	import ChatFace from './ChatFace.svelte';
	import ChatSheet from './ChatSheet.svelte';
	import Confirm from './Confirm.svelte';
	import Empty from './Empty.svelte';
	import LoadError from './LoadError.svelte';
	import LoadMore from './LoadMore.svelte';
	import Names from './Names.svelte';
	import Said from './Said.svelte';
	import Sent from './Sent.svelte';
	import Skeleton from './Skeleton.svelte';

	/** One conversation. The newest is at the bottom, where it stays while more is written. */
	let { id }: { id: string } = $props();
	// svelte-ignore state_referenced_locally
	const talk = chats.talk(id);
	$effect(() => talk.watch());
	const chat = $derived(talk.chat ?? chats.of(id) ?? null);
	const group = $derived(chat?.kind === 'group');
	const other = $derived(group ? null : (chat?.people[0] ?? null));

	/* ── What was said, in runs ── */
	interface Row {
		m: Sending;
		mine: boolean;
		/** When it was, if it was quiet for a while before. */
		pause: string;
		first: boolean;
		last: boolean;
	}
	const PAUSE = 40 * 60_000;
	const clock = (iso: string) => new Date(iso).toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' });
	const dayOf = (iso: string) => new Date(Date.parse(iso) - new Date(iso).getTimezoneOffset() * 60_000).toISOString().slice(0, 10);
	function when(iso: string): string {
		const day = dayOf(iso);
		const days = Math.round((Date.parse(today()) - Date.parse(day)) / 86_400_000);
		const name = days === 0 ? 'Today' : days === 1 ? 'Yesterday' : new Date(iso).toLocaleDateString('en-GB', days < 7 ? { weekday: 'long' } : { day: 'numeric', month: 'long', ...(day.slice(0, 4) !== today().slice(0, 4) && { year: 'numeric' }) });
		return `${name}, ${clock(iso)}`;
	}
	const rows = $derived.by(() => {
		const all: Sending[] = [...talk.messages, ...talk.sending];
		return all.map((m, i): Row => {
			const [before, after] = [all[i - 1], all[i + 1]];
			const apart = (a: Message | undefined, b: Message | undefined) => !a || !b || a.kind === 'event' || b.kind === 'event' || a.author.userId !== b.author.userId || Date.parse(b.createdAt) - Date.parse(a.createdAt) > PAUSE;
			const quiet = !before || dayOf(before.createdAt) !== dayOf(m.createdAt) || Date.parse(m.createdAt) - Date.parse(before.createdAt) > PAUSE;
			return { m, mine: m.author.userId === auth.userId, pause: quiet ? when(m.createdAt) : '', first: apart(before, m), last: apart(m, after) };
		});
	});
	/** Under which message each of the others has stopped reading. */
	const readers = $derived.by(() => {
		const under = new Map<string, string[]>();
		for (const { userId, at } of talk.seen) {
			const last = talk.messages.findLast((m) => m.createdAt <= at && m.author.userId !== userId);
			if (last) under.set(last.id, [...(under.get(last.id) ?? []), userId]);
		}
		return under;
	});
	/** Two go side by side, but not what is there to be read or played, nor the first of an odd number. */
	const takesAll = (ref: Ref) => ref.gone || ref.kind === 'link' || ref.kind === 'comment' || Boolean('quote' in ref && ref.quote);
	function across(things: Ref[], i: number): boolean {
		const halves = things.filter((ref) => !takesAll(ref));
		return takesAll(things[i]) || (halves.length % 2 === 1 && halves[0] === things[i]);
	}
	const lastMine = $derived(rows.findLast((r) => r.mine && r.m.kind === 'text')?.m.id);
	const likers = (m: Message) => (m.likes ?? []).flatMap((one) => (one === auth.userId ? (auth.profile ?? []) : (chat?.people.find((p) => p.userId === one) ?? [])));

	/* ── Where in it one is ── */
	let scroller = $state<HTMLElement>();
	/** Scrolled up, with the newest out of sight. It counts backwards from the bottom. */
	let away = $state(false);
	let seenLast = $state('');
	const newest = $derived(talk.messages.at(-1)?.id ?? '');
	$effect(() => {
		const id = newest;
		if (!scroller || !id || !talk.chat || talk.missing || talk.error) return;
		const row = document.getElementById(`m-${id}`);
		if (row && scroller.contains(row)) return whenViewed(row, () => talk.viewed(id));
	});
	const below = $derived(away && newest !== seenLast);
	function onscroll() {
		away = (scroller?.scrollTop ?? 0) < -160;
		if (!away) seenLast = newest;
	}
	$effect(() => {
		if (!away) seenLast = newest;
	});
	const down = (smooth = true) => scroller?.scrollTo({ top: 0, behavior: smooth ? 'smooth' : 'auto' });
	let lit = $state('');
	async function find(message: string) {
		// It may be further back than what is here.
		for (let n = 0; n < 8 && talk.hasMore && !talk.messages.some((m) => m.id === message); n++) await talk.older().catch(() => {});
		await tick();
		const there = document.getElementById(`m-${message}`);
		if (!there) return toasts.show('That message is further back', { mark: 'wait' });
		there.scrollIntoView({ block: 'center', behavior: 'smooth' });
		lit = '';
		await tick();
		lit = message;
	}

	/* ── Writing ── */
	let words = $state(talk.draft);
	let refs = $state.raw<Ref[]>(talk.attached);
	let field = $state<HTMLTextAreaElement>();
	let attachments = $state<Attachments>();
	let names = $state<Names>();
	onDestroy(() => ([talk.draft, talk.attached] = [words, refs]));
	const can = $derived(Boolean(words.trim() || refs.length));
	function send(event?: Event) {
		event?.preventDefault();
		if (!can || !auth.profile) return;
		const { userId, username, avatarUrl, avatarSeed } = auth.profile;
		buzz('tap');
		talk.send({ userId, username, avatarUrl, avatarSeed }, words, refs, talk.answering, attachments?.late() ?? undefined);
		words = '';
		refs = [];
		talk.answering = null;
		field?.focus();
		down(false);
	}
	function answer(m: Message) {
		talk.answering = m;
		acting = null;
		field?.focus();
	}

	/* ── What can be done with one message ── */
	let acting = $state.raw<{ m: Sending; mine: boolean; rect: DOMRect } | null>(null);
	let doomed = $state.raw<Message | null>(null);
	const act = (m: Sending, mine: boolean, on: Element) => {
		if (m.kind === 'event' || talk.sending.includes(m)) return;
		acting = { m, mine, rect: on.getBoundingClientRect() };
	};
	/** Whoever was asked has to accept first, and with nobody left to see it there is no point. */
	const canLike = $derived(Boolean(chat && !chat.asked && talk.canWrite));
	async function like(m: Message) {
		acting = null;
		if (!canLike || talk.sending.some((one) => one.id === m.id)) return;
		const on = !m.likes?.includes(auth.userId ?? '');
		buzz(on ? 'tap' : 'tick');
		const done = talk.like(m.id);
		if (on) void tick().then(() => spark(document.getElementById(`m-${m.id}`)?.querySelector('.likes'), 'hearts'));
		await done.catch((e) => toasts.error(errorMessage(e)));
	}
	async function copy(m: Message) {
		acting = null;
		await copyText(m.body).then(() => toasts.copied('Copied'), () => toasts.error('Could not copy.'));
	}
	const popped = (node: HTMLElement) => node.showPopover?.();

	/** Held for a moment it offers what can be done; pushed aside it is answered; tapped twice it is liked. */
	let push = $state<{ id: string; by: number } | null>(null);
	let touch: { x: number; y: number; m: Sending; timer: ReturnType<typeof setTimeout>; swiping: boolean } | null = null;
	function press(event: PointerEvent, m: Sending, mine: boolean) {
		if (event.pointerType === 'mouse') return;
		const on = event.currentTarget as Element;
		touch = { x: event.clientX, y: event.clientY, m, swiping: false, timer: setTimeout(() => (buzz('tap'), act(m, mine, on), (touch = null)), 420) };
	}
	function move(event: PointerEvent) {
		if (!touch) return;
		const [x, y] = [event.clientX - touch.x, event.clientY - touch.y];
		if (Math.abs(x) > 8 || Math.abs(y) > 8) clearTimeout(touch.timer);
		if (!touch.swiping && Math.abs(y) > Math.abs(x)) return;
		if (x > 12) touch.swiping = true;
		if (!touch.swiping) return;
		const by = Math.min(72, Math.max(0, x - 12) * 0.7);
		if (by >= 44 && (push?.by ?? 0) < 44) buzz('tick');
		push = { id: touch.m.id, by };
	}
	let tapped = { id: '', at: 0 };
	function lift(event: PointerEvent) {
		if (!touch) return;
		clearTimeout(touch.timer);
		// Not what was pressed for itself, and not the end of a scroll.
		if (event.type === 'pointerup' && !touch.swiping && Math.hypot(event.clientX - touch.x, event.clientY - touch.y) < 8 && !(event.target as Element).closest('a, button')) {
			if (tapped.id === touch.m.id && event.timeStamp - tapped.at < 320) {
				void like(touch.m);
				tapped = { id: '', at: 0 };
			} else tapped = { id: touch.m.id, at: event.timeStamp };
		}
		if (push && push.by >= 44) answer(touch.m);
		push = null;
		touch = null;
	}

	/* ── Somebody one does not know ── */
	let deciding = $state(false);
	async function decide(accept: boolean) {
		if (deciding) return;
		deciding = true;
		try {
			await chats.answer(id, accept);
			if (!accept) await goto('/messages');
		} catch (e) {
			toasts.error(errorMessage(e));
		} finally {
			deciding = false;
		}
	}
	let about = $state(false);

	/** What the keyboard of a phone leaves of the screen. */
	let room = $state('');
	$effect(() => {
		const view = window.visualViewport;
		if (!view) return;
		const fit = () => (room = innerWidth < 900 && view.height < innerHeight - 60 && view.scale === 1 ? `top:${view.offsetTop}px;height:${view.height}px;bottom:auto` : '');
		view.addEventListener('resize', fit);
		view.addEventListener('scroll', fit);
		return () => (view.removeEventListener('resize', fit), view.removeEventListener('scroll', fit));
	});
	const hand = typeof matchMedia !== 'undefined' && matchMedia('(pointer: coarse)').matches;
</script>

<section class="conversation" style={room} aria-label={chat ? `Conversation with ${titleOf(chat)}` : 'Conversation'}>
	<header>
		<a class="iconbtn back" href="/messages" aria-label="All messages"><ChevronLeft size={22} /></a>
		{#if chat}
			<button type="button" class="with" onclick={() => (about = true)}>
				<ChatFace {chat} size={38} />
				<span><b>{titleOf(chat)}</b>{#if group || other?.asked || chat.muted}<small>{group ? count(chat.people.length + 1, 'person', 'people') : other?.asked ? 'Has not answered yet' : 'Muted'}</small>{/if}</span>
			</button>
			<button type="button" class="iconbtn" aria-label="About this conversation" onclick={() => (about = true)}><Info size={19} strokeWidth={1.75} /></button>
		{/if}
	</header>

	{#if talk.missing}
		<div class="middle"><Empty title="Not here" body="This conversation is gone, or you are not in it." eye="searching"><a class="btn" href="/messages">All messages</a></Empty></div>
	{:else if !talk.ready}
		<div class="middle">{#if talk.error}<LoadError message={talk.error} retry={() => talk.refresh()} />{:else}<Skeleton kind="people" rows={5} />{/if}</div>
	{:else}
		<div class="scroll" bind:this={scroller} {onscroll}>
			<div class="stream">
				{#if talk.hasMore}<LoadMore more={talk.hasMore} load={() => talk.older()} />
				{:else if chat && !group && other}
					<div class="start"><a href={profileHref(other.username)} tabindex="-1" aria-hidden="true"><Avatar of={other} size={72} /></a><b>@{other.username}</b><small>{chat.asked ? 'You have not written with this reader before.' : other.asked ? 'They see what you write as a request until they answer.' : 'This is where your messages begin.'}</small></div>
				{/if}
				<ol>
					{#each rows as { m, mine, pause, first, last } (m.id)}
						{const { reply } = $derived(m)}
						{const { words: said, things } = $derived(laidOut(m.body, m.refs))}
						{const loved = $derived(likers(m))}
						{const seen = $derived(readers.get(m.id) ?? [])}
						{#if pause}<li class="pause"><time datetime={m.createdAt}>{pause}</time></li>{/if}
						{#if m.kind === 'event'}<li id="m-{m.id}" class="event"><Said text={m.body} /></li>
						{:else}
							{const pushed = $derived(push?.id === m.id ? push.by : 0)}
							<li id="m-{m.id}" class={['message', { mine, first, last, loved: loved.length, lit: lit === m.id, away: m.failed, moving: pushed }]} title={clock(m.createdAt)}>
								{#if group && !mine}<span class="face">{#if last}<a href={profileHref(m.author.username)} aria-hidden="true" tabindex="-1"><Avatar of={m.author} size={28} /></a>{/if}</span>{/if}
								<!-- svelte-ignore a11y_no_static_element_interactions -->
								<div class="stack" style:translate={pushed ? `${pushed}px` : undefined} onpointerdown={(e) => press(e, m, mine)} onpointermove={move} onpointerup={lift} onpointercancel={lift} oncontextmenu={(e) => {
									// The browser's own menu would lie over ours. A mouse keeps it.
									if (hand) e.preventDefault();
								}}>
									{#if group && !mine && first}<a class="name" href={profileHref(m.author.username)}>@{m.author.username}</a>{/if}
									{#if reply}
											<button type="button" class="answered" onclick={() => find(reply.id)}><Reply size={13} /><span><b>{reply.username === auth.username ? 'You' : reply.username ? `@${reply.username}` : 'Somebody'}</b> {reply.deleted ? 'Unsent message' : reply.body || `Sent ${NAMES[reply.what ?? 'book']}`}</span></button>
										{/if}
										{#if things.length}<div class={['things', { several: things.length > 1 }]}>{#each things as ref, i (i)}<div class={['thing', { across: across(things, i), link: ref.kind === 'link' }]}><Sent of={ref} quiet={chat?.asked} /></div>{/each}</div>{/if}
									{#if said}<p class="bubble"><Said text={said} /></p>{/if}
									{#if loved.length}
										<button type="button" class="likes" aria-label="Liked by {loved.map((p) => (p.userId === auth.userId ? 'you' : `@${p.username}`)).join(', ')}" onclick={(e) => act(m, mine, e.currentTarget)} in:swap><Heart size={13} fill="currentColor" strokeWidth={0} />{#if group}{#each loved.slice(0, 3) as person (person.userId)}<Avatar of={person} size={16} />{/each}{/if}{#if loved.length > (group ? 3 : 1)}{loved.length}{/if}</button>
									{/if}
								</div>
								{#if !talk.sending.includes(m)}
									<span class="tools">
										{#if canLike}<button type="button" class={['iconbtn', { liked: m.likes?.includes(auth.userId ?? '') }]} aria-label="Like" title="Like" aria-pressed={m.likes?.includes(auth.userId ?? '') ?? false} onclick={() => like(m)}><Heart size={16} fill={m.likes?.includes(auth.userId ?? '') ? 'currentColor' : 'none'} /></button>{/if}
										<button type="button" class="iconbtn" aria-label="Reply" title="Reply" onclick={() => answer(m)}><Reply size={16} /></button>
										<button type="button" class="iconbtn" aria-label="More" title="More" onclick={(e) => act(m, mine, e.currentTarget)}><Ellipsis size={16} /></button>
									</span>
								{/if}
							</li>
							{#if m.failed}
								<li class="failed" role="alert">{m.failed} <button type="button" class="link" onclick={() => talk.retry(m.id)}><RotateCcw size={12} />Try again</button> <button type="button" class="link" onclick={() => ((words ||= m.body), (refs = refs.length ? refs : m.refs), talk.discard(m.id))}>Edit</button></li>
							{:else if (m as Sending).held}
								{#if m.id === lastMine}<li class="state">Sent when you are back online</li>{/if}
							{:else if m.id === lastMine && !group && !other?.asked}
								<li class="state">{talk.sending.includes(m) ? 'Sending…' : seen.length ? 'Seen' : 'Sent'}</li>
							{:else if group && seen.length}
								<li class="state">{#each chat?.people.filter((p) => seen.includes(p.userId)) ?? [] as person (person.userId)}<span title="Seen by @{person.username}"><Avatar of={person} size={16} /></span>{/each}</li>
							{/if}
						{/if}
					{/each}
				</ol>
			</div>
		</div>
		{#if away}<button type="button" class={['iconbtn down', { below }]} aria-label={below ? 'New messages below' : 'To the newest message'} transition:swap onclick={() => down()}><ArrowDown size={18} /></button>{/if}

		{#if chat?.asked}
			<div class="decide">
				<p>{group ? `@${talk.messages[0]?.author.username ?? 'Somebody'} added you to this group.` : `@${other?.username} would like to write to you.`} They cannot see that you have read this.</p>
				<div>
					<button type="button" class="btn btn--primary" disabled={deciding} onclick={() => decide(true)}>Accept</button>
					<button type="button" class="btn" disabled={deciding} onclick={() => decide(false)}>Delete</button>
					{#if other}<button type="button" class="btn btn--quiet" onclick={() => (dialogs.block = other)}>Block</button>{/if}
				</div>
			</div>
		{:else if !talk.canWrite}
			<div class="decide"><p>You cannot write to each other any more.</p></div>
		{:else}
			<form onsubmit={send}>
				{#if talk.answering}
					{const m = $derived(talk.answering)}
					<div class="answering" transition:unfold><Reply size={15} /><span><b>{m.author.userId === auth.userId ? 'You' : `@${m.author.username}`}</b><small>{m.body || `Sent ${NAMES[m.refs[0]?.kind ?? 'book']}`}</small></span><button type="button" class="iconbtn" aria-label="Do not reply to it" onclick={() => (talk.answering = null)}><X size={16} /></button></div>
				{/if}
				<Attachments bind:this={attachments} bind:refs bind:text={words} />
				<Names bind:this={names} {field} bind:text={words} near={chat?.people ?? []} />
				<div class="line">
					<button type="button" class="iconbtn" aria-label="Attach a book, essay, review or list" title="Attach" onclick={() => (hand || field?.focus(), attachments?.open())}><Paperclip size={20} strokeWidth={1.75} /></button>
					<textarea
						bind:this={field}
						bind:value={words}
						rows="1"
						maxlength="4000"
						placeholder="Message"
						aria-label="Message"
						onkeydown={(e) => {
							if (e.isComposing) return;
							if (names?.key(e)) return e.preventDefault();
							// On a phone Enter is the only way to a new line, and there is a button right beside it.
							if (e.key === 'Enter' && !e.shiftKey && (!hand || e.ctrlKey || e.metaKey)) send(e);
							if (e.key === 'Escape' && talk.answering) talk.answering = null;
						}}
						{@attach (node) => void (!hand && node.focus())}
					></textarea>
					<button class={['send', { can }]} aria-label="Send" disabled={!can} onpointerdown={(e) => e.preventDefault()}><ArrowUp size={19} strokeWidth={2.25} /></button>
				</div>
			</form>
		{/if}
	{/if}
</section>

{#if acting}
	{const { m, mine, rect } = $derived(acting)}
	{const loved = $derived(likers(m))}
	{const liked = $derived(m.likes?.includes(auth.userId ?? ''))}
	<div class="action-menu acts" popover {@attach popped} {@attach anchored(rect, 'below')} ontoggle={(e) => e.newState === 'closed' && (acting = null)}>
		{#if group && loved.length}<p><Heart size={13} fill="currentColor" strokeWidth={0} /><span>{loved.map((p) => (p.userId === auth.userId ? 'You' : `@${p.username}`)).join(', ')}</span></p>{/if}
		{#if canLike}<button type="button" onclick={() => like(m)}><Heart size={16} fill={liked ? 'currentColor' : 'none'} />{liked ? 'Unlike' : 'Like'}</button>{/if}
		<button type="button" onclick={() => answer(m)}><Reply size={16} />Reply</button>
		{#if m.body}<button type="button" onclick={() => copy(m)}><Copy size={16} />Copy</button>{/if}
		{#if mine}<button type="button" class="danger" onclick={() => ((doomed = m), (acting = null))}><Undo2 size={16} />Unsend</button>
		{:else}<button type="button" onclick={() => ((dialogs.report = { kind: 'message', id: m.id, what: 'this message' }), (acting = null))}><Flag size={16} />Report</button>{/if}
	</div>
{/if}
{#if doomed}
	<Confirm title="Unsend this message?" body="It will be gone for everyone, without a trace. They may have read it already." action="Unsend" onconfirm={() => talk.unsend(doomed!.id)} onclose={() => (doomed = null)} />
{/if}
{#if about && chat}<ChatSheet {chat} onclose={() => (about = false)} />{/if}

<style>
	.conversation {
		position: relative;
		display: flex;
		flex-direction: column;
		height: 100%;
		min-height: 0;
	}
	header {
		display: flex;
		align-items: center;
		gap: 0.375rem;
		padding-block: 0.75rem 0.5rem;
	}
	.with {
		flex: 1;
		min-width: 0;
		display: flex;
		align-items: center;
		gap: 0.75rem;
		text-align: left;
	}
	.with span {
		min-width: 0;
	}
	.with :is(b, small) {
		display: block;
		overflow: hidden;
		text-overflow: ellipsis;
		white-space: nowrap;
	}
	.with b {
		font: 560 1rem/1.3 var(--ui);
	}
	.with small {
		font-size: 0.8125rem;
		line-height: 1.35;
		color: var(--hint);
	}
	.middle {
		flex: 1;
		overflow-y: auto;
		padding-block: 1rem;
	}
	/* Turned upside down, it rests at the end and stays there while more is added. */
	.scroll {
		flex: 1;
		min-height: 0;
		display: flex;
		flex-direction: column-reverse;
		overflow-y: auto;
		overscroll-behavior: contain;
		scrollbar-width: thin;
		margin-inline: calc(-1 * var(--pad));
		padding-inline: var(--pad);
		mask: linear-gradient(transparent, #000 1rem);
	}
	.stream {
		margin-bottom: auto;
		padding-block: 1rem 0.625rem;
	}
	.stream,
	form,
	.decide {
		width: 100%;
	}
	.start {
		display: grid;
		justify-items: center;
		padding: 1.5rem 0 1rem;
		text-align: center;
	}
	.start b {
		margin-top: 0.75rem;
		font: 560 1.125rem/1.3 var(--ui);
	}
	.start small {
		font-size: 0.875rem;
		color: var(--hint);
	}
	.pause,
	.event {
		padding-block: 1rem 0.5rem;
		font-size: 0.8125rem;
		text-align: center;
		color: var(--hint);
	}
	.event {
		padding-block: 0.375rem;
	}
	.event :global(a) {
		text-decoration: none;
		color: var(--muted);
	}
	.message {
		position: relative;
		display: flex;
		align-items: end;
		gap: 0.5rem;
		padding-top: 0.125rem;
		touch-action: pan-y;
	}
	.message.first {
		padding-top: 0.5rem;
	}
	.mine {
		flex-direction: row-reverse;
	}
	.face {
		flex: none;
		width: 1.75rem;
	}
	.stack {
		position: relative;
		display: grid;
		/* A card asks for more than a phone has, and would widen the column past the edge. */
		grid-template-columns: minmax(0, 1fr);
		justify-items: start;
		gap: 0.1875rem;
		min-width: 0;
		max-width: min(34rem, 82%);
		transition: translate 0.35s var(--spring);
	}
	.moving .stack {
		transition: none;
	}
	.mine .stack {
		justify-items: end;
	}
	.name {
		padding: 0.25rem 0.875rem 0;
		font: 520 0.8125rem/1.4 var(--ui);
		color: var(--hint);
	}
	.bubble {
		max-width: 100%;
		padding: 0.5rem 0.875rem;
		border-radius: 1.25rem;
		background: var(--surf);
		font-size: 0.9375rem;
		line-height: 1.42;
		white-space: pre-line;
		overflow-wrap: anywhere;
	}
	/* A run holds together on the side it comes from. */
	.message:not(.mine):not(.last) .bubble { border-bottom-left-radius: 0.4375rem; }
	.message:not(.mine):not(.first) .bubble { border-top-left-radius: 0.4375rem; }
	.mine:not(.last) .bubble { border-bottom-right-radius: 0.4375rem; }
	.mine:not(.first) .bubble { border-top-right-radius: 0.4375rem; }
	.mine .bubble {
		background: var(--sky-tint);
	}
	/* Hangs over the lower edge, on the side the message comes from. */
	.loved {
		padding-bottom: 0.875rem;
	}
	.likes {
		position: absolute;
		bottom: -0.875rem;
		left: 0.625rem;
		display: flex;
		align-items: center;
		gap: 0.1875rem;
		height: 1.375rem;
		padding-inline: 0.3125rem;
		border-radius: 99px;
		background: var(--raised);
		box-shadow: 0 0 0 2px var(--bg);
		font: 560 0.75rem var(--ui);
		font-variant-numeric: tabular-nums;
		color: var(--muted);
	}
	.mine .likes {
		left: auto;
		right: 0.625rem;
	}
	.likes > :global(svg) {
		color: var(--heart);
	}
	/* Easier to hit than it looks. */
	.likes::after {
		content: '';
		position: absolute;
		inset: -0.5rem;
	}
	.tools .liked {
		color: var(--heart);
	}
	.things {
		display: grid;
		gap: 0.25rem;
		width: 18rem;
		max-width: 100%;
	}
	/* A video wants to be wider. */
	.things:has(> .link) {
		width: 21rem;
	}
	.several {
		grid-template-columns: repeat(2, minmax(0, 1fr));
	}
	.thing {
		min-width: 0;
	}
	.several > .across {
		grid-column: 1 / -1;
	}
	.away .stack {
		opacity: 0.55;
	}
	.lit .stack {
		border-radius: 1.25rem;
		animation: lit 1.8s ease-out;
	}
	@keyframes lit {
		0%, 45% { background: var(--aqua-tint); box-shadow: 0 0 0 0.5rem var(--aqua-tint); }
	}
	.answered {
		display: flex;
		align-items: center;
		gap: 0.375rem;
		max-width: 100%;
		padding: 0.25rem 0.75rem 0.125rem;
		font-size: 0.8125rem;
		text-align: left;
		color: var(--hint);
	}
	.answered:hover {
		color: var(--ink);
	}
	.answered :global(svg) {
		flex: none;
	}
	.answered span {
		overflow: hidden;
		text-overflow: ellipsis;
		white-space: nowrap;
	}
	.answered b {
		font-weight: 520;
	}
	.tools {
		display: none;
		align-self: center;
	}
	.tools .iconbtn {
		width: 2rem;
		height: 2rem;
	}
	@media (hover: hover) and (pointer: fine) {
		.tools {
			display: flex;
			opacity: 0;
			transition: opacity 0.15s;
		}
		.message:is(:hover, :focus-within) .tools {
			opacity: 1;
		}
	}
	@media (pointer: coarse) {
		.stack {
			user-select: none;
			-webkit-touch-callout: none;
		}
	}
	.state,
	.failed {
		display: flex;
		justify-content: flex-end;
		align-items: center;
		flex-wrap: wrap;
		gap: 0.25rem 0.625rem;
		padding: 0.25rem 0.375rem 0;
		font-size: 0.75rem;
		color: var(--hint);
	}
	.state {
		gap: 0.1875rem;
	}
	.failed {
		color: var(--danger);
	}
	.failed .link {
		display: inline-flex;
		align-items: center;
		gap: 0.25rem;
		color: var(--ink);
	}
	.down {
		position: absolute;
		right: 0.25rem;
		bottom: 5rem;
		z-index: 2;
		background: var(--btn);
		color: var(--ink);
	}
	.down.below::after {
		content: '';
		position: absolute;
		top: 0;
		right: 0;
		width: 0.6875rem;
		height: 0.6875rem;
		border-radius: 50%;
		background: var(--heart);
		box-shadow: 0 0 0 2px var(--bg);
	}
	form {
		display: grid;
		gap: 0.5rem;
		padding-top: 0.5rem;
	}
	.answering {
		display: flex;
		align-items: center;
		gap: 0.75rem;
		padding-left: 0.875rem;
		color: var(--hint);
	}
	.answering > :global(svg) {
		flex: none;
	}
	.answering span {
		flex: 1;
		min-width: 0;
		line-height: 1.35;
	}
	.answering :is(b, small) {
		display: block;
		overflow: hidden;
		text-overflow: ellipsis;
		white-space: nowrap;
		font-size: 0.8125rem;
	}
	.answering b {
		font-weight: 560;
		color: var(--ink);
	}
	.line {
		display: flex;
		align-items: end;
		padding: 0.25rem;
		border-radius: 1.5rem;
		background: var(--btn);
		transition: background-color 0.2s;
	}
	textarea {
		flex: 1;
		min-width: 0;
		field-sizing: content;
		max-height: 10rem;
		padding: 0.5625rem 0.25rem;
		resize: none;
		outline: none;
		font-size: 0.9375rem;
		line-height: 1.4;
	}
	.send {
		flex: none;
		display: grid;
		place-items: center;
		width: 2.375rem;
		height: 2.375rem;
		border-radius: 50%;
		background: var(--slot);
		color: var(--hint);
		transition: background-color 0.2s, color 0.2s, scale 0.35s var(--spring);
	}
	.send.can {
		background: var(--accent);
		color: var(--bg);
	}
	.send:active {
		scale: 0.88;
	}
	@media (pointer: coarse) {
		.send {
			width: 2.75rem;
			height: 2.75rem;
		}
		textarea {
			padding-block: 0.6875rem;
		}
	}
	.decide {
		display: grid;
		justify-items: center;
		gap: 0.75rem;
		padding: 1rem;
		border-radius: 1.5rem;
		background: var(--surf);
		text-align: center;
	}
	.decide p {
		max-width: 26rem;
		font-size: 0.875rem;
		text-wrap: balance;
		color: var(--muted);
	}
	.decide div {
		display: flex;
		gap: 0.5rem;
	}
	.acts {
		visibility: hidden;
		min-width: 11rem;
	}
	.acts p {
		display: flex;
		align-items: center;
		gap: 0.5rem;
		max-width: 15rem;
		padding: 0.375rem 0.75rem 0.5rem;
		font-size: 0.8125rem;
		line-height: 1.35;
		color: var(--muted);
	}
	.acts p > :global(svg) {
		flex: none;
		color: var(--heart);
	}
	@media (max-width: 899px) {
		.conversation {
			position: fixed;
			inset: 0;
			z-index: 5;
			height: auto;
			padding: var(--safe-top) var(--pad) calc(var(--safe-bottom) + 0.625rem);
		}
		header {
			margin-left: -0.75rem;
			padding-block: 0.375rem;
		}
	}
	@media (min-width: 900px) {
		.back {
			display: none;
		}
		.conversation {
			padding: 0 1.25rem 0.25rem;
		}
		.scroll {
			margin-inline: 0;
			padding-inline: 0.25rem;
		}
	}
</style>
