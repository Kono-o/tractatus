<script lang="ts">
	import { auth } from '$lib/api/auth.svelte';
	import { searchReaders } from '$lib/api/queries';
	import type { AuthorRef } from '$lib/api/schema';
	import { rpc } from '$lib/api/supabase';
	import { social } from '$lib/stores/social.svelte';
	import BlockMenu, { type Block } from './editor/BlockMenu.svelte';

	/** Who could be meant by the @na that is being typed into a field. `near` are the likeliest, and shown first. */
	let { field, text = $bindable(), near = [] }: { field: HTMLTextAreaElement | undefined; text: string; near?: AuthorRef[] } = $props();

	let at = $state.raw<{ from: number; to: number; query: string } | null>(null);
	/** One that was put away stays away until another is begun. */
	let shut = -1;
	function look() {
		if (!field || document.activeElement !== field || field.selectionStart !== field.selectionEnd) return void (at = null);
		const to = field.selectionStart;
		const found = /(?:^|[^\w@./-])@([\w-]{0,24})$/.exec(field.value.slice(0, to));
		const from = found ? to - found[1].length - 1 : -1;
		if (!found) shut = -1;
		if (!found || from === shut) return void (at = null);
		shut = -1;
		const query = found[1].toLowerCase();
		if (at?.from !== from || at.to !== to || at.query !== query) at = { from, to, query };
	}

	let found = $state.raw<{ for: string; people: AuthorRef[] }>({ for: '', people: [] });
	$effect(() => {
		const query = at?.query;
		if (!query) return;
		let current = true;
		const timer = setTimeout(() => searchReaders(rpc, query, 6).then((people) => current && (found = { for: query, people }), () => {}), 160);
		return () => {
			current = false;
			clearTimeout(timer);
		};
	});
	const people = $derived.by(() => {
		if (!at) return [];
		const { query } = at;
		const seen = new Set([auth.userId]);
		return [...near.filter((p) => p.username.includes(query)), ...(query ? found.people.filter((p) => p.username.includes(query)) : [])].filter((p) => !social.blocks(p.userId) && !seen.has(p.userId) && seen.add(p.userId)).slice(0, 6);
	});
	const blocks = $derived(people.map((person): Block => ({ key: person.userId, label: `@${person.username}`, hint: '', also: '', person, run: () => put(person.username) })));

	function put(name: string) {
		if (!at || !field) return;
		const { from, to } = at;
		const after = text.slice(to);
		const said = `@${name}${/^\s/.test(after) ? '' : ' '}`;
		text = text.slice(0, from) + said + after;
		at = null;
		const caret = from + said.length + (/^\s/.test(after) ? 1 : 0);
		requestAnimationFrame(() => {
			if (!field?.isConnected) return;
			field.focus();
			field.setSelectionRange(caret, caret);
		});
	}
	const close = () => ((shut = at?.from ?? -1), (at = null));

	let menu = $state<BlockMenu>();
	/** Answers whether the key was used. */
	export const key = (event: KeyboardEvent): boolean => Boolean(at && blocks.length && !event.isComposing && menu?.key(event));
	const rect = $derived.by(() => {
		if (!at || !field) return null;
		void text;
		return field.getBoundingClientRect();
	});
</script>

<svelte:document onselectionchange={look} oninput={(e) => e.target === field && look()} />

{#if at && blocks.length}
	<BlockMenu bind:this={menu} {blocks} {rect} label="Readers" onpick={(block) => block.run()} onclose={close} />
{/if}
