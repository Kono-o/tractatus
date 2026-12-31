<script lang="ts">
	import Paperclip from '@lucide/svelte/icons/paperclip';
	import Send from '@lucide/svelte/icons/send';
	import { auth } from '$lib/api/auth.svelte';
	import { errorMessage } from '$lib/api/errors';
	import type { AuthorRef, Ref } from '$lib/api/schema';
	import { unfold } from '$lib/motion';
	import Attachments from './Attachments.svelte';
	import Names from './Names.svelte';
	import Note from './Note.svelte';

	let {
		label,
		action = 'Comment',
		autofocus = false,
		about = null,
		near = [],
		send,
		oncancel
	}: { label: string; action?: string; autofocus?: boolean; /** What is talked about here, and can be quoted. */ about?: Ref | null; /** Whom an @ is likely to mean. */ near?: AuthorRef[]; send: (body: string, refs: Ref[]) => Promise<void>; oncancel?: () => void } = $props();

	const MAX = 2000;
	let body = $state('');
	let busy = $state(false);
	let error = $state('');
	let refs = $state.raw<Ref[]>([]);
	let attachments = $state<Attachments>();
	let field = $state<HTMLTextAreaElement>();
	let names = $state<Names>();

	/** Puts a passage in from outside, and the cursor after it. */
	export function quote(ref: Ref): void {
		attachments?.add(ref);
		field?.scrollIntoView({ block: 'center', behavior: 'smooth' });
		field?.focus({ preventScroll: true });
	}

	async function submit(event?: SubmitEvent) {
		event?.preventDefault();
		if (busy || (!body.trim() && !refs.length)) return;
		busy = true;
		error = '';
		const [said, attached, owner] = [body, refs, auth.userId];
		try {
			const more = await attachments?.late();
			if (owner !== auth.userId) return;
			await send(said, more ? [...attached, ...more] : attached);
			// Not what was written while it was on its way.
			if (body === said) body = '';
			refs = refs.filter((ref) => !attached.includes(ref));
			// A slow response must not close a different reply or discard the next draft.
			if (field?.isConnected && !body && !refs.length) oncancel?.();
		} catch (e) {
			error = errorMessage(e);
		} finally {
			busy = false;
		}
	}
</script>

<form onsubmit={submit}>
	<div class="box">
	<textarea
		bind:this={field}
		class="input"
		rows="1"
		placeholder={label}
		aria-label={label}
		maxlength={MAX}
		bind:value={body}
		{@attach (node) => {
			if (autofocus) node.focus();
		}}
		onkeydown={(e) => {
			if (names?.key(e)) return e.preventDefault();
			if (e.key === 'Enter' && (e.metaKey || e.ctrlKey) && !e.isComposing) {
				e.preventDefault();
				void submit();
			}
			if (e.key === 'Escape' && !body) oncancel?.();
		}}
	></textarea>
	<button type="button" class="iconbtn" aria-label="Attach a book, essay, review or passage" title="Attach" onclick={() => attachments?.open()}><Paperclip size={18} strokeWidth={1.75} /></button>
	</div>
	<Attachments bind:this={attachments} bind:refs bind:text={body} {about} />
	<Names bind:this={names} {field} bind:text={body} {near} />
	<Note of={error} />
	{#if body || oncancel || refs.length}
		<div class="actions" transition:unfold>
			{#if body.length > MAX - 200}<span>{MAX - body.length}</span>{/if}
			{#if oncancel}<button type="button" class="btn btn--quiet" onclick={oncancel}>Cancel</button>{/if}
			<button class={['btn btn--primary', { busy }]} disabled={busy || (!body.trim() && !refs.length)}><Send size={15} />{busy ? 'Sending…' : action}</button>
		</div>
	{/if}
</form>

<style>
	form {
		display: grid;
		gap: 0.5rem;
	}
	.box {
		position: relative;
	}
	.box .iconbtn {
		position: absolute;
		right: 0.3125rem;
		bottom: 0.3125rem;
	}
	textarea {
		field-sizing: content;
		max-height: 16rem;
		resize: none;
		font-family: var(--text);
		padding: 0.75rem 3.25rem 0.75rem 1rem;
		border-radius: 1.375rem;
		font-size: 1.0625rem;
		line-height: 1.5;
	}
	@supports not (field-sizing: content) {
		textarea {
			min-height: 4.5rem;
			resize: vertical;
		}
	}
	.actions {
		display: flex;
		align-items: center;
		justify-content: flex-end;
		gap: 0.5rem;
	}
	/* Folded, and on its way. */
	.busy :global(svg) {
		translate: 7px -7px;
		opacity: 0;
		transition: translate 0.35s cubic-bezier(0.5, 0, 0.9, 0.4), opacity 0.35s;
	}
	.actions span {
		margin-right: auto;
		font-size: 0.8125rem;
		color: var(--hint);
	}
</style>
