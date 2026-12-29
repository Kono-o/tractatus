/**
 * Portraits of the writers somebody reads, for the stamps on the picture of their year. Wikipedia knows
 * which picture belongs to a name, and Wikimedia Commons who made it and what may be done with it.
 * Only pictures that are free are taken, and whoever has to be named is named.
 */
const [WIKIPEDIA, COMMONS] = ['https://en.wikipedia.org/w/api.php', 'https://commons.wikimedia.org/w/api.php'];
const HEADERS = { 'user-agent': 'TractatusBot/1.0 (portraits of authors)' };
/** People of that name who wrote nothing are somebody else. */
const WRITES = /\b(\w*philosoph\w*|\w*writers?|authors?|novelist|poet(ess)?|essayist|playwright|dramatist|\w*historian|\w*physicist|\w*scientist|mathematician|logician|psycho\w+|psychiatrist|neurolog\w+|physician|journalist|theologian|economist|critic|sociologist|biologist|naturalist|chemist|astronomer|linguist|scholar|academic|professor|anthropologist|emperor|statesman|politician|revolutionary|activist|monk|saint|mystic|artist|composer|humanist|orator|polymath|thinker|theorist|translator|classicist|cartoonist|filmmaker|director)\b/i;
export const MOST = 4;

export interface Portrait {
	/** As it was asked for. */
	name: string;
	src: string;
	/** Who made it, and under what licence, where that has to be said. */
	credit: string | null;
}
const kept = new Map<string, Portrait | null>();

interface Page { title: string; missing?: boolean; description?: string; pageimage?: string; thumbnail?: { source: string }; imageinfo?: { extmetadata?: Record<string, { value: string } | undefined> }[] }
interface Answer { query?: { pages: Page[]; normalized?: Move[]; redirects?: Move[] } }
interface Move { from: string; to: string }

async function ask(api: string, params: Record<string, string>, signal: AbortSignal): Promise<{ page: (title: string) => Page | undefined }> {
	const response = await fetch(`${api}?${new URLSearchParams({ action: 'query', format: 'json', formatversion: '2', ...params })}`, { headers: HEADERS, signal });
	if (!response.ok) throw new Error(`answered ${response.status}`);
	const { query } = (await response.json()) as Answer;
	const moved = (title: string, moves: Move[] = []) => moves.find(({ from }) => from === title)?.to ?? title;
	return { page: (title) => query?.pages.find((page) => page.title === moved(moved(title, query.normalized), query.redirects)) };
}

/** What has to be written beside a picture: nothing, or somebody's name. False when it may not be used. */
export function creditOf(licence: string | undefined, artist: string | undefined): string | null | false {
	if (!licence) return false;
	if (/^(public domain|pd\b|cc0|no restrictions)/i.test(licence)) return null;
	const by = (artist ?? '').replace(/<[^>]+>/g, '').replace(/\s+/g, ' ').trim();
	return /^cc by(-sa)?\b/i.test(licence) && by && by.length <= 48 ? `${by}, ${licence}` : false;
}

async function look(names: string[], signal: AbortSignal): Promise<void> {
	const people = await ask(WIKIPEDIA, { titles: names.join('|'), prop: 'pageimages|description', piprop: 'name|thumbnail', pithumbsize: '330', pilicense: 'free', redirects: '1' }, signal);
	const found = names.flatMap((name) => {
		const page = people.page(name);
		if (page?.pageimage && page.thumbnail && WRITES.test(page.description ?? '') && /\.(jpe?g|png|tiff?)$/i.test(page.pageimage)) return [{ name, file: `File:${page.pageimage.replaceAll('_', ' ')}`, src: page.thumbnail.source }];
		kept.set(name, null);
		return [];
	});
	if (!found.length) return;
	const files = await ask(COMMONS, { titles: found.map(({ file }) => file).join('|'), prop: 'imageinfo', iiprop: 'extmetadata', iiextmetadatafilter: 'LicenseShortName|Artist' }, signal);
	await Promise.all(
		found.map(async ({ name, file, src }) => {
			const told = files.page(file)?.imageinfo?.[0]?.extmetadata;
			const credit = creditOf(told?.LicenseShortName?.value, told?.Artist?.value);
			if (credit === false || !/^(upload|thumb)\.wikimedia\.org$/.test(new URL(src).hostname)) return void kept.set(name, null);
			const response = await fetch(src, { headers: HEADERS, signal });
			const type = response.headers.get('content-type') ?? '';
			if (!response.ok || !/^image\/(jpeg|png)$/.test(type)) return;
			const data = Buffer.from(await response.arrayBuffer());
			if (data.length < 400_000) kept.set(name, { name, src: `data:${type};base64,${data.toString('base64')}`, credit });
		})
	);
}

/** Those there are, in no more time than somebody would wait for a picture. `complete` is false when some could not be asked for. */
export async function portraits(names: string[], patience = 3500): Promise<{ found: Portrait[]; complete: boolean }> {
	const asked = [...new Set(names.map((name) => name.replace(/[|#<>[\]{}\n]/g, ' ').trim()).filter((name) => name && name.length <= 80))].slice(0, MOST);
	const left = asked.filter((name) => !kept.has(name));
	if (kept.size > 400) for (const name of [...kept.keys()].slice(0, 200)) kept.delete(name);
	if (left.length) await look(left, AbortSignal.timeout(patience)).catch(() => {});
	return { found: asked.flatMap((name) => kept.get(name) ?? []), complete: asked.every((name) => kept.has(name)) };
}
