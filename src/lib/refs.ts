import { send } from '$lib/api/avatar';
import { coverUrl, getBook, normalizeOlid } from '$lib/api/books';
import { getDiscussion, getEssay, getList, getLog, getProfile } from '$lib/api/queries';
import type { Authored, AuthorRef, BookList, Comment, EssayCard, Favorite, LinkRef, LogCard, Ref, RefInput } from '$lib/api/schema';
import { rpc } from '$lib/api/supabase';
import { count } from '$lib/format';
import { bookHref, essayHref, listHref, profileHref, reviewHref } from '$lib/links';
import { embedOf, type Card } from '$lib/markdown/embeds';
import { quoteHash, quoteIn } from '$lib/passage';
import { PUBLIC_ORIGIN } from '$lib/site';

/** One with words in it that can be quoted. */
export type Quotable = Extract<Ref, { kind: 'essay' | 'log'; gone?: undefined }>;

/** What a comment or a message can point at, made from whatever the page already has of it. */
export const essayRef = (e: EssayCard, author: AuthorRef, quote: string | null = null): Quotable =>
	({ kind: 'essay', id: e.id, title: e.title, slug: e.slug, excerpt: e.excerpt, wordCount: e.wordCount, cover: e.cover ?? null, author, quote });
export const logRef = (l: LogCard, author: AuthorRef, quote: string | null = null): Quotable =>
	({ kind: 'log', id: l.id, bookId: l.bookId, title: l.title, bookAuthor: l.bookAuthor, coverUrl: l.coverUrl, rating: l.rating, review: l.spoilers ? '' : (l.review ?? '').slice(0, 160), author, quote });
export const listRef = (l: BookList): Ref => ({ kind: 'list', id: l.id, title: l.title, slug: l.slug, author: l.author, bookCount: l.bookCount, coverUrl: l.preview.find((b) => b.coverUrl)?.coverUrl ?? null, covers: l.preview.slice(0, 4).map(({ title, coverUrl }) => ({ title, coverUrl })) });
export const readerRef = (author: AuthorRef, bio = ''): Ref => ({ kind: 'reader', id: author.userId, author, bio });
export const bookRef = ({ bookId, title, bookAuthor, coverUrl }: Favorite): Ref => ({ kind: 'book', bookId, title, bookAuthor, coverUrl });
export const commentRef = (c: Comment, on: Quotable): Ref =>
	({ kind: 'comment', id: c.id, body: (c.body ?? '').slice(0, 300), author: c.author!, title: on.title, slug: on.kind === 'essay' ? on.slug : null, bookId: on.kind === 'log' ? on.bookId : null, owner: on.author.username });
export const linkRef = (url: string): LinkRef => ({ kind: 'link', url, title: '', description: '', image: null });

/** As the database wants it, which looks everything else up for itself. */
export function asInput(ref: Ref): RefInput {
	if (ref.gone) throw new Error('This is no longer here.');
	if (ref.kind === 'book') return { kind: 'book', bookId: ref.bookId, title: ref.title, bookAuthor: ref.bookAuthor, coverUrl: ref.coverUrl };
	if (ref.kind === 'link') return ref;
	return { kind: ref.kind, id: ref.id, ...('quote' in ref && ref.quote ? { quote: ref.quote } : {}) };
}

/** Two that point at the same thing, whatever they quote of it. */
export const keyOf = (ref: Ref): string => (ref.gone ? '' : ref.kind === 'book' ? `book/${ref.bookId}` : ref.kind === 'link' ? ref.url : `${ref.kind}/${ref.id}`);

export function refHref(ref: Ref): string | null {
	if (ref.gone) return null;
	switch (ref.kind) {
		case 'book':
			return bookHref(ref.bookId);
		case 'essay':
			return essayHref(ref.author.username, ref.slug) + quoteHash(ref.quote);
		case 'log':
			return reviewHref(ref.author.username, ref.bookId) + quoteHash(ref.quote);
		case 'list':
			return listHref(ref.author.username, ref.slug);
		case 'reader':
			return profileHref(ref.author.username);
		case 'comment':
			return `${ref.slug ? essayHref(ref.owner, ref.slug) : reviewHref(ref.owner, ref.bookId ?? '')}#comment-${ref.id}`;
		case 'link':
			return ref.url;
	}
}

/** The same thing as a card in an essay, which keeps what it is called now. */
export function cardOf(ref: Ref): Card | null {
	const href = refHref(ref);
	if (ref.gone || !href) return null;
	const picture = (src: string | null) => (src?.startsWith('https://') ? src : null);
	switch (ref.kind) {
		case 'book':
			return { href, title: ref.title, description: ref.bookAuthor ?? '', image: ref.coverUrl };
		case 'essay':
			return { href, title: ref.title || 'Untitled', description: ref.quote ?? ref.excerpt, image: picture(ref.cover?.url ?? null) };
		case 'log':
			return { href, title: ref.title, description: ref.quote ?? ref.review, image: ref.coverUrl };
		case 'list':
			return { href, title: ref.title, description: count(ref.bookCount, 'book'), image: ref.coverUrl };
		case 'reader':
			return { href, title: `@${ref.author.username}`, description: ref.bio, image: picture(ref.author.avatarUrl) };
		case 'comment':
			return { href, title: `@${ref.author.username} on ${ref.title}`, description: ref.body, image: null };
		case 'link':
			return { href, title: ref.title, description: ref.description, image: ref.image };
	}
}

/** What a thing is called where there is only room for a word: "Sent a review". */
export const NAMES: Record<Ref['kind'], string> = { essay: 'an essay', log: 'a review', list: 'a list', reader: 'a reader', book: 'a book', comment: 'a comment', link: 'a link' };

const ours = (host: string) => host === new URL(PUBLIC_ORIGIN).host || (typeof location !== 'undefined' && host === location.host);
/** The path of a link that leads to a page of ours. Null for all others. */
export function pathOf(link: string): string | null {
	try {
		const url = new URL(link);
		return /^https?:$/.test(url.protocol) && ours(url.host) ? url.pathname + url.search + url.hash : null;
	} catch {
		return null;
	}
}

/** What a link of ours leads to, looked up. Null when it is none, or leads to a page that cannot be sent. */
export async function refFromLink(link: string): Promise<Ref | null> {
	const path = pathOf(link.trim());
	if (!path) return null;
	const url = new URL(path, 'http://x');
	const parts = url.pathname.split('/').filter(Boolean).map(decodeURIComponent);
	const quote = quoteIn(url.hash);
	const said = /^#comment-([0-9a-f-]{36})$/.exec(url.hash)?.[1];
	const comment = async (on: Quotable): Promise<Ref | null> => {
		const found = (await getDiscussion(on.kind, on.id))?.comments.find((c) => c.id === said);
		return found?.author ? commentRef(found, on) : null;
	};
	if (parts[0] === 'book' && parts.length === 2) {
		const id = normalizeOlid(parts[1]);
		if (!id) return null;
		const book = await getBook(fetch, id);
		return bookRef({ bookId: book.olid, title: book.title, bookAuthor: book.author, coverUrl: coverUrl(book.coverI, 'M') });
	}
	if (!parts[0]?.startsWith('@')) return null;
	const name = parts[0].slice(1);
	if (parts.length === 1) {
		const reader = await getProfile(rpc, name);
		return reader && readerRef({ userId: reader.userId, username: reader.username, avatarUrl: reader.avatarUrl, avatarSeed: reader.avatarSeed }, reader.bio);
	}
	if (parts.length === 2) {
		const essay = await getEssay(rpc, name, parts[1]);
		if (!essay?.isPublic) return null;
		const ref = essayRef(essay, essay.author, quote);
		return (said && (await comment(ref))) || ref;
	}
	if (parts[1] === 'book') {
		const log: Authored<LogCard> | null = await getLog(rpc, name, parts[2]);
		if (!log) return null;
		const ref = logRef(log, log.author, quote);
		return (said && (await comment(ref))) || ref;
	}
	if (parts[1] === 'list') {
		const list = await getList(rpc, name, parts[2]);
		return list?.isPublic ? listRef({ ...list, bookCount: list.books.length, preview: list.books }) : null;
	}
	return null;
}

/** What a page somewhere else says about itself. Null when it says nothing, unless it can be played here. */
export async function refFromPage(url: string): Promise<LinkRef | null> {
	const said = await send<{ title: string; description: string; image: string | null }>('/api/link', 'POST', url).catch(() => null);
	const embed = embedOf(url);
	if (!said?.title && !embed) return null;
	return { kind: 'link', url, title: (said?.title ?? '').slice(0, 200), description: (said?.description ?? '').slice(0, 300), image: said?.image ?? embed?.image ?? null };
}

export interface Bit {
	text: string;
	href?: string;
	/** Leads out of here. */
	out?: boolean;
}
const LINK = /https?:\/\/[^\s<>"]+/gi;
/** A sentence ends after its link, and the full stop is not part of it. */
function trimmed(link: string): string {
	const word = link.replace(/[.,;:!?'”’»]+$/, '');
	return word.endsWith(')') && !word.includes('(') ? word.slice(0, -1) : word;
}
export const linksIn = (text: string): string[] => [...text.matchAll(LINK)].map((m) => trimmed(m[0]));

/**
 * What was written and what goes with it, ready to be shown. A link at the end is left out of the
 * words when there is a card saying the same, and one that can be played here is, card or not.
 */
export function laidOut(text: string, refs: Ref[]): { words: string; things: Ref[] } {
	const has = (url: string) => refs.some((r) => r.kind === 'link' && !r.gone && r.url === url);
	const played = linksIn(text).find((url) => !has(url) && embedOf(url));
	const things = played ? [...refs, linkRef(played)] : refs;
	const words = text.trimEnd();
	const last = things.find((r): r is LinkRef => r.kind === 'link' && !r.gone && words.endsWith(r.url));
	return { words: last ? words.slice(0, -last.url.length).trimEnd() : words, things };
}

/** Words somebody wrote, with the names and the links in them made out. */
export function bits(text: string): Bit[] {
	const found: Bit[] = [];
	let at = 0;
	for (const match of text.matchAll(/https?:\/\/[^\s<>"]+|(?<![\w@./])@[a-z0-9_-]{3,24}(?![\w@])/gi)) {
		const word = match[0][0] === '@' ? match[0] : trimmed(match[0]);
		if (match.index > at) found.push({ text: text.slice(at, match.index) });
		const inside = word[0] === '@' ? profileHref(word.slice(1).toLowerCase()) : pathOf(word);
		found.push(inside ? { text: word[0] === '@' ? word : decodeURI(inside), href: inside } : { text: word.replace(/^https?:\/\/(www\.)?/, '').replace(/\/$/, ''), href: word, out: true });
		at = match.index + word.length;
	}
	if (at < text.length) found.push({ text: text.slice(at) });
	return found;
}
