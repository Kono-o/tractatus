import { LANGUAGES, type Language } from '$lib/api/v1';

const KEY = 'tractatus:language';
let language = $state<Language>('curl');
let someone = $state.raw<{ username: string; slug: string; id: string } | null>(null);

/** What somebody reading at /developers has chosen, on all of its pages. */
export const docs = {
	/** The language of the examples. */
	get language() {
		return language;
	},
	set language(chosen: Language) {
		language = chosen;
		try {
			localStorage.setItem(KEY, chosen);
		} catch {
			/* it holds until the page is left */
		}
	},
	recall(): void {
		try {
			const kept = LANGUAGES.find((l) => l === localStorage.getItem(KEY));
			if (kept) language = kept;
		} catch {
			/* curl it is */
		}
	},

	/** A reader and an essay that are really there, for trying out calls about somebody. */
	get someone() {
		return someone;
	},
	async meet(): Promise<void> {
		if (someone) return;
		const [essay] = await fetch('/api/v1/feed?kind=essays&limit=1').then((r) => r.json()).then((a) => a.items ?? [], () => []);
		if (essay) someone = { username: essay.author.username, slug: essay.slug, id: essay.id };
	}
};
