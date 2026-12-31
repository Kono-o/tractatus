<script lang="ts">
	import { auth } from '$lib/api/auth.svelte';
	import ListEditor from '$lib/components/ListEditor.svelte';
	import Meta from '$lib/components/Meta.svelte';
	import SignInGate from '$lib/components/SignInGate.svelte';
</script>

<Meta title="New list" description="Gather books into a list." noindex />

<SignInGate title="New list" reason="Sign in to gather books into lists.">{#key auth.userId}<ListEditor />{/key}</SignInGate>
