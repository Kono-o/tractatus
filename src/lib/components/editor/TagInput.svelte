<script lang="ts">
	import X from '@lucide/svelte/icons/x';
	import { getPopularTags } from '$lib/api/queries';
	import { rpc } from '$lib/api/supabase';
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
		<span class="tag">#{tag}<button type="button" aria-label="Remove {tag}" onclick={() => (value = value.filter((t) => t !== tag))}><X size={13} /></button></span>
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
	<div class="ideas">{#each ideas as tag (tag)}<button type="button" onmousedown={(e) => e.preventDefault()} onclick={() => add(tag)}>#{tag}</button>{/each}</div>
{/if}

<style>
	.tags {
		display: flex;
		flex-wrap: wrap;
		gap: 0.375rem;
		padding: 0.375rem;
		border: 1px solid var(--rule);
		border-radius: 8px;
		background: var(--card);
	}
	.tags:focus-within {
		border-color: var(--hint);
	}
	.tag {
		display: inline-flex;
		align-items: center;
		padding-left: 0.625rem;
		border-radius: 6px;
		background: var(--surf);
		font-size: 0.8125rem;
	}
	.tag button {
		display: grid;
		place-items: center;
		width: 2rem;
		height: 2rem;
		color: var(--hint);
	}
	input {
		flex: 1 1 8rem;
		min-width: 0;
		height: 2rem;
		padding-inline: 0.375rem;
		outline: none;
	}
	.ideas {
		display: flex;
		flex-wrap: wrap;
		gap: 0.25rem;
		margin-top: 0.375rem;
	}
	.ideas button {
		min-height: 2rem;
		padding-inline: 0.5rem;
		font-size: 0.8125rem;
		color: var(--hint);
	}
	.ideas button:hover {
		color: var(--ink);
	}
</style>
