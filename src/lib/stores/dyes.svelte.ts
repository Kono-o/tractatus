import { SvelteMap } from 'svelte/reactivity';
import { browser } from '$app/environment';
import { dyeIn, unpacked, type Dye } from '$lib/dye';
import { siteOrigin } from '$lib/site';

/** What was asked for, and what the answer was once there is one. */
const answers = new SvelteMap<string, Dye | null>();
const asked = new Set<string>();

async function ask(key: string): Promise<void> {
	asked.add(key);
	const answer = await fetch(`${siteOrigin()}/api/avatar?of=${key}`).then((r) => r.json() as Promise<{ c?: unknown }>).catch(() => null);
	answers.set(key, unpacked(answer?.c));
}

/**
 * The colours of a reader's picture. Most have them in their address. For one that is older than that
 * they are asked for, once, and until the answer is there this is undefined. Null means there are none.
 */
export function dyeOf(picture: string | null | undefined): Dye | null | undefined {
	const told = dyeIn(picture);
	if (told || !picture) return told;
	const key = /\/(avatars\/[0-9a-f-]{36}[./][\w.-]{1,40})(?:\?|$)/.exec(picture)?.[1];
	if (!key) return null;
	if (browser && !asked.has(key)) void ask(key);
	return answers.get(key);
}
