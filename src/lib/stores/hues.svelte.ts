import { SvelteMap } from 'svelte/reactivity';
import { browser } from '$app/environment';
import { resizeCover } from '$lib/api/books';
import type { AuthorRef, Ref } from '$lib/api/schema';
import { coverMood, readCover } from '$lib/covers';
import type { Dye } from '$lib/dye';
import { channels, fromDye, fromTitle, type Mood } from '$lib/light';
import { inks } from '$lib/marble';
import { dyeOf } from './dyes.svelte';

const covers = new SvelteMap<string, Mood | null>();
const asked = new Set<string>();

/** A cover's colours, or those of the cloth it is bound in. Undefined until the cover has been seen. */
function ofBook(title: string, coverUrl: string | null): Mood | undefined {
	const src = resizeCover(coverUrl, 'M');
	const mood = src ? (covers.get(src) ?? (browser ? coverMood(src) : undefined)) : null;
	if (mood === undefined && !covers.has(src!)) {
		if (browser && !asked.has(src!)) {
			asked.add(src!);
			void readCover(src!).then((found) => covers.set(src!, found.mood));
		}
		return undefined;
	}
	return mood ?? fromTitle(title);
}
function ofReader(of: AuthorRef): Mood | undefined {
	const dye = dyeOf(of.avatarUrl);
	return dye === undefined ? undefined : fromDye(dye ?? (inks(of.avatarSeed || of.userId) as unknown as Dye));
}

/** The light something is shown in, as on the picture that goes with a link to it. Undefined until it is known. */
export function moodOf(ref: Ref): Mood | undefined {
	if (ref.gone || ref.kind === 'link') return undefined;
	if (ref.kind === 'book' || ref.kind === 'log') return ofBook(ref.title, ref.coverUrl);
	if (ref.kind === 'list') return ofBook(ref.covers?.[0]?.title ?? ref.title, ref.coverUrl);
	if (ref.kind === 'essay' && ref.cover?.colors?.length === 5) return ref.cover.colors as unknown as Mood;
	return ofReader(ref.author);
}
/** Two of its colours, deep enough for words to stand on, for a glow in CSS. */
export function glowOf(mood: Mood, light: boolean): [string, string] {
	const all = channels(mood, light).map((v) => Math.round(v * 255));
	return [`rgb(${all.slice(3, 6)})`, `rgb(${all.slice(12)})`];
}
/** The same colours in the order a sheet of paper takes them. */
export const dyed = ([shade, field, ...rest]: Mood): Dye => [field, shade, ...rest];
