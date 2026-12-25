<script lang="ts">
	import Plus from '@lucide/svelte/icons/plus';
	import X from '@lucide/svelte/icons/x';
	import { getPopularTags } from '$lib/api/queries';
	import { rpc } from '$lib/api/supabase';
	import { flip } from 'svelte/animate';
	import { scale } from 'svelte/transition';
	import { resource } from '$lib/resource.svelte';
	import { cleanTag, MAX_TAGS } from '$lib/tags';

	let { value = $bindable() }: { value: string[] } = $props();

	let typed = $state('');
	const popular = resource(() => true, () => getPopularTags(rpc, 30));
	const full = $derived(value.length >= MAX_TAGS);
	const ideas = $derived.by(() => {
		const start = cleanTag(typed);
		return (popular.data ?? []).map((t) => t.tag).filter((t) => !value.includes(t) && t.startsWith(start)).slice(0, 6);
	});

	function add(raw: string) {
		const fresh = raw.split(/[,;\n]/).map(cleanTag).filter(Boolean);
		value = [...new Set([...value, ...fresh])].slice(0, MAX_TAGS);
		typed = '';
	}
	/** What is still in the box counts too. */
	export const commit = () => typed.trim() && add(typed);
</script>

<div class="tags">
	{#each value as tag (tag)}
		<span class="tag" animate:flip={{ duration: 220 }} in:scale={{ start: 0.8, duration: 200 }}>{tag}<button type="button" aria-label="Remove {tag}" onclick={() => (value = value.filter((t) => t !== tag))}><X size={13} /></button></span>
	{/each}
	{#if !full}
		<input
			aria-label="Add a tag"
			placeholder={value.length ? 'Another' : 'philosophy, poetry…'}
			autocapitalize="none"
			autocomplete="off"
			enterkeyhint="done"
			maxlength="200"
			bind:value={typed}
			oninput={() => /[,;]/.test(typed) && add(typed)}
			onblur={() => commit()}
			onkeydown={(e) => {
				if (e.isComposing) return;
				if (e.key === 'Enter') {
					e.preventDefault();
					commit();
				} else if (e.key === 'Backspace' && !typed) value = value.slice(0, -1);
			}}
		/>
	{/if}
</div>
{#if !full && ideas.length}
	<div class="ideas">{#each ideas as tag (tag)}<button type="button" onmousedown={(e) => e.preventDefault()} onclick={() => add(tag)}><Plus size={13} />{tag}</button>{/each}</div>
{/if}

<style>
	.tags {
		display: flex;
		flex-wrap: wrap;
		gap: 0.375rem;
		padding: 0.375rem;
		border: 1px solid transparent;
		border-radius: 1.4375rem;
		background: var(--surf);
		transition: border-color 0.2s, box-shadow 0.2s, background-color 0.2s;
	}
	.tags:focus-within {
		background: var(--card);
		border-color: var(--lilac);
		box-shadow: 0 0 0 4px var(--lilac-tint);
	}
	.tag {
		display: inline-flex;
		align-items: center;
		padding-left: 0.875rem;
		border-radius: 99px;
		background: var(--lilac-tint);
		font: 520 0.875rem var(--ui);
		color: var(--lilac);
	}
	.tag button {
		display: grid;
		place-items: center;
		width: 2rem;
		height: 2rem;
		color: inherit;
		opacity: 0.7;
		transition: opacity 0.2s;
	}
	.tag button:hover {
		opacity: 1;
	}
	input {
		flex: 1 1 8rem;
		min-width: 0;
		height: 2rem;
		padding-inline: 0.625rem;
		outline: none;
	}
	.ideas {
		display: flex;
		flex-wrap: wrap;
		gap: 0.25rem;
		margin-top: 0.5rem;
	}
	.ideas button {
		min-height: 2rem;
		display: inline-flex;
		align-items: center;
		gap: 0.25rem;
		padding-inline: 0.625rem;
		border-radius: 99px;
		font-size: 0.8125rem;
		transition: background-color 0.2s, color 0.2s;
		color: var(--hint);
	}
	.ideas button:hover {
		background: var(--surf);
		color: var(--ink);
	}
</style>
