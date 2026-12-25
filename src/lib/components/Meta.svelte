<script lang="ts">
	import { page } from '$app/state';
	import { MAKER } from '$lib/maker';

	/** Everything a link preview or a search engine reads. One per page. */
	let {
		title,
		description,
		image = '/api/og',
		imageAlt = 'Tractatus',
		type = 'website',
		noindex = false,
		publishedAt = null,
		modifiedAt = null,
		author = null,
		feed = '/feed.xml',
		schema = null
	}: {
		title: string;
		description: string;
		image?: string;
		imageAlt?: string;
		type?: 'website' | 'article' | 'profile' | 'book';
		noindex?: boolean;
		publishedAt?: string | null;
		modifiedAt?: string | null;
		author?: string | null;
		/** The RSS feed a reader's app should find from here. */
		feed?: string;
		/** schema.org facts, for search results that show an author or stars. */
		schema?: Record<string, unknown> | null;
	} = $props();

	const full = $derived(title === 'Tractatus' ? title : `${title} · Tractatus`);
	const canonical = $derived(`${page.url.origin}${page.url.pathname}`);
	/** Sites that show previews keep them by address, so a new design needs new addresses. */
	const DESIGN = '4';
	const imageUrl = $derived.by(() => {
		const url = new URL(image, page.url.origin);
		if (url.pathname.startsWith('/api/og')) url.searchParams.set('d', DESIGN);
		return url.href;
	});
	/** Author addresses arrive as paths. `<` is escaped so no title can close the script element. */
	const facts = $derived(
		schema &&
			JSON.stringify(
				{ '@context': 'https://schema.org', url: canonical, image: imageUrl, ...schema },
				(key, value) => (key === 'url' && String(value).startsWith('/') ? page.url.origin + value : value)
			).replaceAll('<', '\\u003c')
	);
	const text = $derived(description.replace(/\s+/g, ' ').trim().slice(0, 200));
</script>

<svelte:head>
	<title>{full}</title>
	<meta name="description" content={text} />
	<meta name="author" content={author ?? MAKER.name} />
	<meta name="creator" content={MAKER.name} />
	{#if noindex}
		<meta name="robots" content="noindex" />
	{:else}
		<link rel="canonical" href={canonical} />
		<link rel="alternate" type="application/rss+xml" title="{full} (RSS)" href={feed} />
		{#if facts}{@html `<script type="application/ld+json">${facts}</` + 'script>'}{/if}
		<meta property="og:site_name" content="Tractatus" />
		<meta property="og:type" content={type} />
		<meta property="og:title" content={title} />
		<meta property="og:description" content={text} />
		<meta property="og:url" content={canonical} />
		<meta property="og:image" content={imageUrl} />
		<meta property="og:image:type" content="image/jpeg" />
		<meta property="og:image:width" content="1200" />
		<meta property="og:image:height" content="630" />
		<meta property="og:image:alt" content={imageAlt} />
		<meta name="twitter:card" content="summary_large_image" />
		<meta name="twitter:title" content={title} />
		<meta name="twitter:description" content={text} />
		<meta name="twitter:image" content={imageUrl} />
		{#if type === 'article' && publishedAt}
			<meta property="article:published_time" content={publishedAt} />
			{#if modifiedAt}<meta property="article:modified_time" content={modifiedAt} />{/if}
			{#if author}<meta property="article:author" content={author} />{/if}
		{/if}
	{/if}
</svelte:head>
