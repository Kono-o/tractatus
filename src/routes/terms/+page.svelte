<script lang="ts">
	import Bug from '@lucide/svelte/icons/bug';
	import Copyright from '@lucide/svelte/icons/copyright';
	import Gavel from '@lucide/svelte/icons/gavel';
	import HeartCrack from '@lucide/svelte/icons/heart-crack';
	import Megaphone from '@lucide/svelte/icons/megaphone';
	import ShieldAlert from '@lucide/svelte/icons/shield-alert';
	import UserRoundX from '@lucide/svelte/icons/user-round-x';
	import VenetianMask from '@lucide/svelte/icons/venetian-mask';
	import Clause from '$lib/components/Clause.svelte';
	import Meta from '$lib/components/Meta.svelte';
	import Paper from '$lib/components/Paper.svelte';
	import Says from '$lib/components/Says.svelte';

	const NOT = [
		{ icon: UserRoundX, name: 'Harassment', line: 'Threatening people, writing to them after they asked you to stop, or publishing their private information.' },
		{ icon: HeartCrack, name: 'Hate', line: 'Attacking people for their race, religion, disability, sex, gender identity, sexual orientation or origin.' },
		{ icon: ShieldAlert, name: 'Abuse', line: 'Sexual content involving minors, or sexual images of anyone who did not agree to it.' },
		{ icon: Gavel, name: 'Crime', line: 'Anything illegal, or that encourages serious harm.' },
		{ icon: Copyright, name: 'Other people’s work', line: 'Without their permission. Quoting a passage to discuss it is fine.' },
		{ icon: Megaphone, name: 'Spam', line: 'Advertising, mass messages, or mentioning people to get their attention.' },
		{ icon: VenetianMask, name: 'Impersonation', line: 'Pretending to be someone else.' },
		{ icon: Bug, name: 'Attacks', line: 'Breaking into the site, overloading it, or using it against others.' }
	];
</script>

<Meta title="Terms" image="/api/og?of=terms" description="The rules for using Tractatus." />
<Paper title="Terms" updated="28 December 2026" open={1}>
	{#snippet lead()}By using Tractatus you agree to these terms. They are short, so please read them.{/snippet}

	<Clause n={1} title="What you write is yours">
		<Says n="1.1">You keep all rights to what you publish.</Says>
		<Says n="1.2">You allow us to store it and show it on the site, in the app, in feeds and in link previews, for as long as you leave it here. Delete it and that permission ends.</Says>
		<Says n="1.3">Other readers may quote a passage of it in a comment, a message or an essay. The quote always links to you.</Says>
	</Clause>

	<Clause n={2} title="What is not allowed" wide>
		<ul>
			{#each NOT as { icon: Icon, name, line } (name)}<li data-hue="violet"><span class="tile"><Icon size={18} strokeWidth={1.75} /></span><div><h3>{name}</h3><p>{line}</p></div></li>{/each}
		</ul>
		<div class="says">
			<Says n="2.1">This goes for essays, reviews, comments, lists, profiles and messages alike.</Says>
			<Says n="2.2">We may remove what breaks these rules, and close accounts that keep doing it. “Report” in the “…” menu tells us about it.</Says>
		</div>
	</Clause>

	<Clause n={3} title="Your account">
		<Says n="3.1">Look after your password and your recovery code. Without either of them we cannot give you your account back.</Says>
		<Says n="3.2">You must be old enough to agree to this where you live, and at least 13.</Says>
	</Clause>

	<Clause n={4} title="No guarantees">
		<Says n="4.1">Tractatus is free and offered as it is. We try to keep it running and your work safe, but cannot promise that it will always be available or never lose anything.</Says>
		<Says n="4.2"><a href="/settings#data">Download a copy</a> of your work now and then.</Says>
		<Says n="4.3">As far as the law allows, we are not liable for losses from using the site.</Says>
	</Clause>

	<Clause n={5} title="Changes">
		<Says n="5.1">If these terms change in a way that matters, the date at the top changes. Carrying on after that means you accept them.</Says>
	</Clause>
</Paper>

<style>
	ul {
		display: grid;
		gap: 0.5rem;
	}
	li {
		display: flex;
		gap: 0.875rem;
		padding: 1rem;
		border-radius: 1.25rem;
		background: var(--surf);
	}
	h3 {
		font: 540 0.9375rem/1.4 var(--ui);
	}
	p {
		font-size: 0.875rem;
		line-height: 1.4;
		color: var(--hint);
		text-wrap: pretty;
	}
	.says {
		display: grid;
		gap: 0.875rem;
		margin-top: 0.5rem;
	}
	@media (min-width: 700px) {
		ul {
			grid-template-columns: 1fr 1fr;
		}
	}
	@media (min-width: 900px) {
		.says {
			grid-template-columns: 1fr 1fr;
			gap: 2.5rem;
			margin-top: 1rem;
		}
	}
</style>
