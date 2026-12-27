import { auth } from '$lib/api/auth.svelte';
import { getProfile, mySocial } from '$lib/api/queries';
import type { MySocial, Profile } from '$lib/api/schema';
import { rpc } from '$lib/api/supabase';
import { dialogs, type Step } from '$lib/stores/dialogs.svelte';

/** A goal for a year with days left in it is no goal. */
export const timeForGoal = (now = new Date()) => now.getMonth() < 11;

/** What was left out when this account was set up, in the order it is asked for. */
export function missing(profile: Pick<Profile, 'avatarUrl' | 'favorites' | 'goal' | 'followingCount'>, mine: Pick<MySocial, 'hasRecoveryCode'>, now = new Date()): Step[] {
	const steps: Step[] = [];
	if (!profile.avatarUrl) steps.push('you');
	if (!profile.favorites.length) steps.push('books');
	if (!profile.goal && timeForGoal(now)) steps.push('goal');
	if (!mine.hasRecoveryCode) steps.push('recovery');
	// Following nobody is no reason to ask by itself, only something to offer while we are at it.
	if (steps.length && !profile.followingCount) steps.splice(steps.includes('recovery') ? -1 : steps.length, 0, 'people');
	return steps;
}

/** After signing in: goes on with setting up the account where it was left. */
export async function resume(): Promise<void> {
	const id = auth.userId;
	if (!id) return;
	try {
		await auth.refreshProfile();
		if (!auth.username) return;
		const [profile, mine] = await Promise.all([getProfile(rpc, auth.username), mySocial()]);
		if (!profile || auth.userId !== id || dialogs.welcome) return;
		const steps = missing(profile, mine);
		if (steps.length) dialogs.welcome = { steps, bio: profile.bio, link: profile.link ?? '', favorites: profile.favorites };
	} catch {
		// They are in, which is what they came for. It is asked again the next time.
	}
}
