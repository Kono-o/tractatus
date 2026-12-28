import FileText from '@lucide/svelte/icons/file-text';
import { auth } from '$lib/api/auth.svelte';
import { coverUrl, searchBooks } from '$lib/api/books';
import { myEssays, searchEssays, searchReaders } from '$lib/api/queries';
import type { OwnEssayCard } from '$lib/api/schema';
import { rpc } from '$lib/api/supabase';
import { count } from '$lib/format';
import { bookHref, essayHref, profileHref } from '$lib/links';
import type { Block } from '$lib/components/editor/BlockMenu.svelte';
import { diary } from '$lib/stores/diary.svelte';
import { shelf } from '$lib/stores/shelf.svelte';
import type { TriggerKind } from './slash';

export interface Target {
	href: string;
	text: string;
	/** Titles of books are set in italics. */
	italic?: boolean;
}

const has = (text: string, query: string) => text.toLowerCase().includes(query);

/** What could be meant by "@na" or "[[some words". Call during component setup. */
export function lookup(asked: () => { kind: TriggerKind; query: string } | null, onpick: (target: Target) => void) {
	let items = $state.raw<Block[]>([]);
	let essays: Promise<OwnEssayCard[]> | undefined;
	const ownEssays = () => (essays ??= myEssays(auth.username ?? '', { limit: 100 }).then((p) => p.items.filter((e) => e.isPublic && e.title), () => ((essays = undefined), [])));
	const offer = (label: string, hint: string, target: Target, more: Partial<Block>): Block => ({ label, hint, also: '', run: () => onpick(target), ...more });
	const book = (id: string, title: string, author: string | null, cover: string | null) =>
		offer(title, author ?? 'Book', { href: bookHref(id), text: title, italic: true }, { key: id, book: { title, cover } });

	$effect(() => {
		const { kind = 'blocks', query = '' } = asked() ?? {};
		const wanted = query.trim().toLowerCase();
		if (kind === 'blocks' || (kind === 'people' && !wanted)) return void (items = []);
		let current = true;

		async function find(): Promise<Block[]> {
			if (kind === 'people') {
				const people = await searchReaders(rpc, wanted, 6);
				return people.map((p) => offer(`@${p.username}`, `${count(p.essayCount, 'essay')}, ${count(p.logCount, 'book')}`, { href: profileHref(p.username), text: `@${p.username}` }, { key: p.userId, person: p }));
			}
			const mine = (await ownEssays()).filter((e) => e.isPublic && has(e.title, wanted)).slice(0, 3)
				.map((e) => offer(e.title, 'Your essay', { href: essayHref(auth.username!, e.slug), text: e.title }, { key: e.id, icon: FileText }));
			const near = [...diary.reading.map((l) => book(l.bookId, l.title, l.bookAuthor, l.coverUrl)), ...shelf.items.map((b) => book(b.bookId, b.title, b.bookAuthor, coverUrl(b.coverI, 'S')))]
				.filter((b) => has(b.label, wanted)).slice(0, 4);
			// What is at hand shows at once; the catalogue takes a moment.
			if (current) items = [...near, ...mine];
			if (wanted.length < 2) return [...near, ...mine];
			const [{ items: found }, written] = await Promise.all([searchBooks(fetch, wanted), searchEssays(rpc, wanted, 6).catch(() => [])]);
			const known = new Set([...near, ...mine].map((b) => b.key));
			const theirs = written.filter((e) => e.title && !known.has(e.id)).slice(0, 3)
				.map((e) => offer(e.title, `Essay by @${e.author.username}`, { href: essayHref(e.author.username, e.slug), text: e.title }, { key: e.id, icon: FileText }));
			return [...near, ...mine, ...theirs, ...found.filter((b) => !known.has(b.olid)).slice(0, 7).map((b) => book(b.olid, b.title, b.author, coverUrl(b.coverI, 'S')))];
		}
		const timer = setTimeout(() => find().then((all) => current && (items = all), () => {}), wanted ? 220 : 0);
		return () => {
			current = false;
			clearTimeout(timer);
		};
	});
	return {
		get items() {
			return items;
		}
	};
}
