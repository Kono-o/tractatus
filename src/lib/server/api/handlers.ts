import { BookError, coverUrl, fold, normalizeOlid, openLibraryBook, openLibrarySearch, type BookDetails, type BookSummary, bookSort } from '$lib/api/books';
import type { BookList, BookListDetail, DataExport, Discussion, Favorite, ListBook, Notice, OwnEssay, OwnEssayCard, OwnLog, Page, Profile, ShelfItem, Year } from '$lib/api/schema';
import type { EndpointId } from '$lib/api/v1';
import { thinkerOf } from '$lib/year';
import { Fail, day, isId } from './request';

export interface Context {
	/** Everything that was sent, from the path, the address and the body, checked against the table. */
	args: Record<string, any>;
	/** Calls the database: as the owner of the key when there is one, as anybody when not. A refusal is thrown. */
	db: <T = any>(fn: string, args?: Record<string, unknown>) => Promise<T>;
	fetch: typeof fetch;
	/** Runs another request with the same key. */
	again: (method: string, path: string, body: unknown) => Promise<{ status: number; body: unknown }>;
}
export class Created {
	constructor(readonly value: unknown) {}
}
type Handler = (context: Context) => Promise<unknown>;

const ME = '@me';
const KINDS: Record<string, string> = { essays: 'essay', reviews: 'log' };
const all = <T>(items: T[]) => ({ items, total: items.length, hasMore: false, nextCursor: null });

/** Pages of a list that came whole. Its cursor is a position. */
function cut<T>(items: T[], { limit, cursor }: Context['args'], usual: number, max: number) {
	const from = offset(cursor);
	const to = from + Math.min(max, Math.max(1, limit ?? usual));
	return page(items.slice(from, to), items.length, from);
}
const page = <T>(items: T[], total: number, from: number) => {
	const hasMore = from + items.length < total && items.length > 0;
	return { items, total, hasMore, nextCursor: hasMore ? String(from + items.length) : null };
};
function offset(cursor: string | undefined): number {
	if (!cursor) return 0;
	if (!/^\d{1,7}$/.test(cursor)) throw new Fail('validation', 'That cursor is not from this list.', 'cursor');
	return Number(cursor);
}
const paging = ({ limit, cursor }: Context['args']) => ({ p_limit: limit ?? null, p_cursor: cursor ?? null });
/** Leaves out what was not sent, so the database's own defaults apply. */
const sent = (args: Record<string, unknown>) => Object.fromEntries(Object.entries(args).filter(([, v]) => v !== undefined && v !== null));
function found<T>(value: T | null | undefined, what: string): T {
	if (value === null || value === undefined) throw new Fail('not_found', what);
	return value;
}

/** With whom they read like, which the slides work out for themselves. */
function summed(y: Year) {
	const { name, kind, because, fact } = thinkerOf(y) ?? {};
	return { ...y, philosopher: name ? { name, kind, because, fact } : null };
}

// ── Books ──────────────────────────────────────────────────────────────────

interface Book extends Favorite {
	coverI: number | null;
	year: number | null;
}
const fromSummary = (b: BookSummary): Book => ({ bookId: b.olid, title: b.title, bookAuthor: b.author, coverI: b.coverI, coverUrl: coverUrl(b.coverI), year: b.year });

async function catalogue<T>(run: () => Promise<T>): Promise<T> {
	try {
		return await run();
	} catch (e) {
		if (e instanceof BookError) throw new Fail(e.kind === 'notFound' ? 'not_found' : 'unavailable', e.message, 'book');
		throw e;
	}
}

/** The book somebody means by an id, an ISBN, a title, or an object with any of those in it. */
async function findBook({ fetch }: Context, given: unknown): Promise<Book> {
	const o = (typeof given === 'object' && given ? given : {}) as Record<string, unknown>;
	const id = normalizeOlid(typeof o.bookId === 'string' ? o.bookId : null);
	// Straight from one of our own answers, so there is nothing to look up.
	if (id && typeof o.title === 'string') {
		const cover = typeof o.coverUrl === 'string' ? o.coverUrl : null;
		const number = typeof o.coverI === 'number' ? o.coverI : Number(/\/id\/(\d+)/.exec(cover ?? '')?.[1]) || null;
		return { bookId: id, title: o.title, bookAuthor: typeof o.bookAuthor === 'string' ? o.bookAuthor : null, coverI: number, coverUrl: cover ?? coverUrl(number), year: null };
	}
	const words = typeof given === 'object' ? [o.book ?? o.bookId ?? o.isbn ?? o.title, o.book ? '' : (o.author ?? o.bookAuthor)] : [given];
	const text = words.filter((w) => typeof w === 'string' || typeof w === 'number').join(' ').trim();
	if (!text) throw new Fail('validation', 'book should be a title, an ISBN or an Open Library id.', 'book');

	const olid = normalizeOlid(text);
	if (olid) return fromSummary(await catalogue(() => openLibraryBook(fetch, olid)));
	const { items, near } = await catalogue(() => openLibrarySearch(fetch, text, 1, '', 5));
	if (items.length && !near) return fromSummary(items[0]);
	const guess = items[0] && ` The nearest is “${items[0].title}”${items[0].author ? ` by ${items[0].author}` : ''}, ${items[0].olid}.`;
	throw new Fail('not_found', `No book matches “${text.slice(0, 100)}”.${guess ?? ''}`, 'book');
}

/** A few at a time: the catalogue is a public service. */
async function findBooks(context: Context, given: unknown[]): Promise<Book[]> {
	const books: Book[] = [];
	for (let i = 0; i < given.length; i += 5) books.push(...(await Promise.all(given.slice(i, i + 5).map((g) => findBook(context, g)))));
	return books;
}

/** One of the reader's own books by the title they know it under. */
function pick<T extends { title: string; bookAuthor: string | null; bookId: string }>(items: T[], text: string, place: string): T {
	const words = fold(text);
	const exact = items.filter((b) => fold(b.title) === words);
	const some = exact.length ? exact : items.filter((b) => fold(`${b.title} ${b.bookAuthor ?? ''}`).includes(words));
	if (some.length === 1) return some[0];
	if (!some.length) throw new Fail('not_found', `“${text}” is not ${place}.`, 'book');
	throw new Fail('conflict', `“${text}” could be any of ${some.slice(0, 5).map((b) => `${b.title} (${b.bookId})`).join(', ')}. Use the id.`, 'book');
}

// ── Diary ──────────────────────────────────────────────────────────────────

type Listed<T> = { total: number; items: T[] };
const byBook = async ({ db }: Context, book: string) => (await db<Listed<OwnLog>>('my_diary', { p_book: book })).items[0] as OwnLog | undefined;

async function myEntry(context: Context): Promise<OwnLog> {
	const text = String(context.args.book);
	const id = isId(text) ? text : normalizeOlid(text);
	if (id) return found(await byBook(context, id), 'That is not in your diary.');
	return pick((await context.db<Listed<OwnLog>>('my_diary', { p_limit: 1000, p_query: text })).items, text, 'in your diary');
}

/** Writes what was sent over what is there. */
async function saveEntry({ db, args }: Context, old: OwnLog | null, book: Book | OwnLog): Promise<unknown> {
	const value = <T>(name: string, before: T): T => (name in args ? args[name] : before);
	let endDate = value('endDate', old ? old.endDate : typeof args.page === 'number' ? null : day());
	if (args.status === 'reading') endDate = null;
	if (args.status === 'read') endDate ??= day();
	return db('save_reading_log', {
		p_id: old?.id ?? null, p_book_id: book.bookId, p_title: book.title, p_author: book.bookAuthor, p_cover_url: book.coverUrl,
		p_rating: value('rating', old?.rating ?? null), p_liked: value('liked', old?.liked ?? null), p_reread: value('reread', old?.reread ?? false),
		p_review: value('review', old?.review ?? null), p_start_date: value('startDate', old?.startDate ?? null), p_end_date: endDate,
		p_spoilers: args.spoilers ?? null, p_page: args.page ?? null, p_page_count: args.pageCount ?? null
	});
}

// ── Essays and lists ───────────────────────────────────────────────────────

async function myEssay({ db, args }: Context, content = false): Promise<OwnEssayCard & OwnEssay> {
	return found((await db('my_essays', { p_essay: args.essay, p_content: content })).items[0], 'You have no such essay.');
}

/** Tags, summary and cover have calls of their own. Answers with the essay as it now is. */
async function finishEssay({ db, args }: Context, id: string, old?: OwnEssay): Promise<unknown> {
	if ('tags' in args || 'summary' in args) {
		await db('save_essay_details', { p_id: id, p_tags: args.tags ?? ('tags' in args ? [] : (old?.tags ?? [])), p_summary: 'summary' in args ? args.summary : (old?.summary ?? '') });
	}
	if ('cover' in args) await db('save_essay_cover', { p_id: id, p_cover: args.cover ? { url: args.cover } : null });
	return (await db('my_essays', { p_essay: id })).items[0];
}

async function myList({ db, args }: Context): Promise<BookListDetail> {
	let slug: string = args.list;
	if (isId(slug)) slug = found((await db<BookList[]>('list_lists', { p_username: ME })).find((l) => l.id === slug.toLowerCase()), 'You have no such list.').slug;
	return found(await db<BookListDetail | null>('get_list', { p_username: ME, p_slug: slug }), 'You have no such list.');
}

async function saveList(context: Context, old?: BookListDetail) {
	const { db, args } = context;
	let books: ListBook[] = old?.books ?? [];
	if (args.books) {
		const known = new Map(books.map((b) => [b.bookId, b]));
		books = (await findBooks(context, args.books)).map(({ bookId, title, bookAuthor, coverUrl }, i) => ({
			bookId, title, bookAuthor, coverUrl, note: String(args.books[i].note ?? known.get(bookId)?.note ?? '')
		}));
	}
	const { slug } = await db<BookList>('save_list', {
		p_id: old?.id ?? null, p_title: args.title ?? old?.title, p_description: args.description ?? old?.description ?? '',
		p_ranked: args.ranked ?? old?.ranked ?? false, p_public: args.isPublic ?? old?.isPublic ?? true, p_books: books
	});
	return db('get_list', { p_username: ME, p_slug: slug });
}

const shelfOf = ({ db }: Context) => db<ShelfItem[]>('get_own_shelf').then((items) => items.map((b) => ({ ...b, coverUrl: coverUrl(b.coverI) })));
const profile = ({ db, args }: Context) => db<Profile | null>('public_profile', { p_username: args.username }).then((p) => found(p, `There is no reader called @${args.username}.`));

// ── The calls ──────────────────────────────────────────────────────────────

export const handlers: Record<EndpointId, Handler> = {
	diary: async ({ db, args: a }) => {
		const from = offset(a.cursor);
		const { items, total } = await db<Listed<OwnLog>>('my_diary', sent({
			p_status: a.status, p_year: a.year, p_min_rating: a.minRating, p_max_rating: a.maxRating, p_liked: a.liked, p_reviewed: a.reviewed,
			p_query: a.q, p_since: a.since, p_sort: a.sort, p_ascending: a.order === 'asc', p_limit: a.limit, p_offset: from
		}));
		return page(items, total, from);
	},
	logBook: async (context) => {
		const id = normalizeOlid(typeof context.args.book === 'string' ? context.args.book : null);
		const known = id ? await byBook(context, id) : undefined;
		if (known) return saveEntry(context, known, known);
		const book = await findBook(context, context.args.book);
		const old = await byBook(context, book.bookId);
		const saved = await saveEntry(context, old ?? null, old ?? book);
		return old ? saved : new Created(saved);
	},
	entry: myEntry,
	updateEntry: async (context) => {
		const old = await myEntry(context);
		return saveEntry(context, old, old);
	},
	deleteEntry: async (context) => {
		const { id, title } = await myEntry(context);
		await context.db('delete_reading_log', { p_id: id });
		return { deleted: true, id, title };
	},

	shelf: async (context) => {
		const words = fold(context.args.q ?? '');
		return cut((await shelfOf(context)).filter((b) => fold(`${b.title} ${b.bookAuthor ?? ''}`).includes(words)), context.args, 100, 1000);
	},
	addToShelf: async (context) => {
		const b = await findBook(context, context.args.book);
		const { wasAlreadyThere, ...item } = await context.db('add_to_shelf', { p_book_id: b.bookId, p_title: b.title, p_author: b.bookAuthor, p_cover_i: b.coverI, p_first_publish_year: b.year });
		const value = { ...item, coverUrl: coverUrl(item.coverI) };
		return wasAlreadyThere ? value : new Created(value);
	},
	removeFromShelf: async (context) => {
		const text = context.args.book;
		const id = normalizeOlid(text) ?? pick(await shelfOf(context), text, 'on your shelf').bookId;
		if (!(await context.db('remove_from_shelf', { p_book_id: id })).removed) throw new Fail('not_found', 'That is not on your shelf.', 'book');
		return { deleted: true, bookId: id };
	},

	essays: async ({ db, args: a }) => {
		const from = offset(a.cursor);
		const { items, total } = await db<Listed<OwnEssayCard>>('my_essays', sent({
			p_status: a.status, p_tag: a.tag, p_query: a.q, p_since: a.since, p_content: a.content, p_sort: a.sort,
			p_ascending: a.order === 'asc', p_limit: a.limit, p_offset: from
		}));
		return page(items, total, from);
	},
	createEssay: async (context) => {
		const { db, args } = context;
		const { id } = await db('save_essay', {
			p_id: null, p_client_id: args.id ?? crypto.randomUUID(), p_title: args.title ?? '', p_content: args.content ?? '', p_is_public: args.isPublic ?? false
		});
		return new Created(await finishEssay(context, id));
	},
	essay: (context) => myEssay(context, true),
	updateEssay: async (context) => {
		const { db, args } = context;
		const old = await myEssay(context, true);
		let content = 'content' in args ? (args.content ?? '') : old.content;
		if (args.append) content = `${content.trimEnd()}\n\n${args.append}`.trimStart();
		if (['title', 'content', 'append', 'isPublic', 'rev'].some((name) => name in args)) {
			await db('save_essay', {
				p_id: old.id, p_title: 'title' in args ? (args.title ?? '') : old.title, p_content: content, p_is_public: args.isPublic ?? null, p_expected_rev: args.rev ?? old.rev
			});
		}
		return finishEssay(context, old.id, old);
	},
	deleteEssay: async (context) => {
		const { id, title } = await myEssay(context);
		await context.db('delete_essay', { p_id: id });
		return { deleted: true, id, title };
	},
	versions: async (context) => all(await context.db('list_versions', { p_essay: (await myEssay(context)).id })),
	version: async ({ db, args }) => found(await db('get_version', { p_id: args.version }), 'There is no such version.'),

	lists: async ({ db, args }) => cut(await db<BookList[]>('list_lists', { p_username: ME }), args, 100, 100),
	createList: async (context) => new Created(await saveList(context)),
	list: myList,
	updateList: async (context) => saveList(context, await myList(context)),
	deleteList: async (context) => {
		const { id, title } = await myList(context);
		await context.db('delete_list', { p_id: id });
		return { deleted: true, id, title };
	},
	addToList: async (context) => {
		const [{ id, slug }, { bookId, title, bookAuthor, coverUrl }] = await Promise.all([myList(context), findBook(context, context.args.book)]);
		await context.db('set_in_list', { p_id: id, p_book: { bookId, title, bookAuthor, coverUrl }, p_on: true });
		return context.db('get_list', { p_username: ME, p_slug: slug });
	},
	removeFromList: async (context) => {
		const { id, slug, books } = await myList(context);
		const wanted = normalizeOlid(context.args.book);
		const book = wanted ? found(books.find((b) => b.bookId === wanted), 'That book is not in the list.') : pick(books, context.args.book, 'in the list');
		await context.db('set_in_list', { p_id: id, p_book: book, p_on: false });
		return context.db('get_list', { p_username: ME, p_slug: slug });
	},

	me: async ({ db }) => {
		const [card, mine, social] = await Promise.all([db<Profile | null>('public_profile', { p_username: ME }), db('my_profile'), db('my_social')]);
		return { ...found(card, 'This account has no username yet. Choose one in the app first.'), draftCount: mine?.draftCount ?? 0, goals: social.goals, unread: social.unread };
	},
	updateMe: async (context) => {
		const { db, args } = context;
		const old = found(await db<Profile | null>('public_profile', { p_username: ME }), 'This account has no username yet. Choose one in the app first.');
		const favorites = 'favorites' in args ? await findBooks(context, args.favorites ?? []) : old.favorites;
		return db('save_profile', {
			p_bio: 'bio' in args ? args.bio : old.bio, p_link: 'link' in args ? args.link : old.link,
			p_favorites: favorites.map(({ bookId, title, bookAuthor, coverUrl }) => ({ bookId, title, bookAuthor, coverUrl }))
		});
	},
	stats: ({ db, args }) => db('my_stats', sent({ p_year: args.year })),
	year: async ({ db, args }) => summed(await db<Year>('my_year', sent({ p_year: args.year, p_zone: args.zone }))),
	shareYear: ({ db, args }) => db('share_year', sent({ p_year: args.year, p_on: true, p_zone: args.zone })),
	unshareYear: ({ db, args }) => db('share_year', { p_year: args.year, p_on: false }),
	goals: async ({ db }) => (await db('my_social')).goals,
	setGoal: async ({ db, args }) => (await db('set_reading_goal', { p_year: args.year, p_goal: args.goal })).goals,
	clearGoal: async ({ db, args }) => (await db('set_reading_goal', { p_year: args.year, p_goal: null })).goals,
	changes: async (context) => {
		const { db, args } = context;
		const since = args.since as string;
		// Taken first: what changes while this is being gathered is reported again next time, not lost.
		let next = new Date().toISOString();
		const news = { p_since: since, p_sort: 'updated', p_ascending: true };
		const [diary, essays, shelf, lists, notices] = await Promise.all([
			db<Listed<OwnLog>>('my_diary', { ...news, p_limit: 1000 }), db<Listed<OwnEssayCard>>('my_essays', { ...news, p_limit: 200 }),
			shelfOf(context), db<BookList[]>('list_lists', { p_username: ME }), db<Page<Notice>>('list_notifications', { p_limit: 60, p_named: true })
		]);
		const more = [diary, essays].filter((p) => p.total > p.items.length).map((p) => p.items[p.items.length - 1].updatedAt);
		if (more.length) next = more.reduce((a, b) => (Date.parse(a) < Date.parse(b) ? a : b));
		const after = (at: string) => Date.parse(at) > Date.parse(since);
		return {
			since, next, hasMore: more.length > 0,
			diary: diary.items, essays: essays.items, shelf: shelf.filter((b) => after(b.addedAt)),
			lists: lists.filter((l) => after(l.updatedAt)), notifications: notices.items.filter((n) => after(n.createdAt))
		};
	},
	export: ({ db }) => db<DataExport>('export_own_data'),
	import: async (context) => {
		const items: Record<string, any>[] = context.args.items;
		if (items.length > 100) throw new Fail('validation', 'Send up to 100 books at a time.', 'items');
		const bad = items.findIndex((i) => !['read', 'reading', 'want'].includes(i.status));
		if (bad >= 0) throw new Fail('validation', `items[${bad}].status should be read, reading or want.`, 'items');
		// One title nobody has heard of should not stop the other ninety-nine.
		const missing: { item: number; message: string }[] = [];
		const ready: object[] = [];
		for (let i = 0; i < items.length; i += 5) {
			const books = await Promise.allSettled(items.slice(i, i + 5).map((item) => findBook(context, item)));
			for (const [j, book] of books.entries()) {
				if (book.status === 'fulfilled') {
					const { rating = null, review = '', startDate = null, endDate = null, addedAt = null, reread = false, status } = items[i + j];
					ready.push({ ...book.value, status, rating, review, startDate, endDate, addedAt, reread });
				} else if (book.reason instanceof Fail && book.reason.code !== 'unavailable') missing.push({ item: i + j, message: book.reason.message });
				else throw book.reason;
			}
		}
		const { logs, shelf, skipped } = ready.length ? await context.db('import_library', { p_items: ready }) : { logs: 0, shelf: 0, skipped: 0 };
		return { diary: logs, shelf, skipped, missing };
	},

	myFeed: ({ db, args }) => db('following_feed', { ...paging(args), p_kind: KINDS[args.kind] ?? 'all' }),
	notifications: ({ db, args }) => db('list_notifications', { ...paging(args), p_named: true }),
	readNotifications: async ({ db, args }) => {
		await db('mark_notifications_read', { p_until: args.until ?? new Date(Date.now() + 1000).toISOString() });
		return { read: true };
	},
	following: ({ db, args }) => db('follow_list', { p_username: ME, p_kind: 'following', ...paging(args) }),
	follow: ({ db, args }) => db('set_follow', { p_username: args.username, p_on: true }),
	unfollow: ({ db, args }) => db('set_follow', { p_username: args.username, p_on: false }),
	followers: ({ db, args }) => db('follow_list', { p_username: ME, p_kind: 'followers', ...paging(args) }),
	saved: ({ db, args }) => db('my_bookmarks', paging(args)),
	save: ({ db, args }) => db('set_bookmark', { p_id: args.id, p_on: true }),
	unsave: ({ db, args }) => db('set_bookmark', { p_id: args.id, p_on: false }),
	blocks: async ({ db }) => all(await db('my_blocks')),
	block: ({ db, args }) => db('set_block', { p_username: args.username, p_on: true }),
	unblock: ({ db, args }) => db('set_block', { p_username: args.username, p_on: false }),
	like: ({ db, args }) => db('set_like', { p_kind: KINDS[args.kind], p_id: args.id, p_on: true }),
	unlike: ({ db, args }) => db('set_like', { p_kind: KINDS[args.kind], p_id: args.id, p_on: false }),
	comments: async ({ db, args }) => {
		const { comments, ...counts } = found(await db<Discussion | null>('discussion', { p_kind: KINDS[args.kind], p_id: args.id }), 'This is no longer here.');
		return { ...all(comments), ...counts };
	},
	comment: async ({ db, args }) => new Created((await db('add_comment', { p_kind: KINDS[args.kind], p_id: args.id, p_body: args.body, p_parent_id: args.parentId ?? null })).comment),
	deleteComment: async ({ db, args }) => {
		await db('delete_comment', { p_id: args.id });
		return { deleted: true, id: args.id };
	},

	user: profile,
	userYear: async ({ db, args }) => summed(found(await db<Year | null>('shared_year', { p_username: args.username, p_year: args.year }), `@${args.username} does not share that year.`)),
	userEssays: async (context) => (await Promise.all([context.db('list_essays', { p_username: context.args.username, ...paging(context.args) }), profile(context)]))[0],
	userEssay: async ({ db, args }) => found(await db('get_essay', { p_username: args.username, p_slug: args.slug }), `@${args.username} has published no such essay.`),
	userDiary: async (context) => (await Promise.all([context.db('list_logs', { p_username: context.args.username, ...paging(context.args) }), profile(context)]))[0],
	userEntry: async (context) => {
		const { args, db } = context;
		const id = normalizeOlid(args.book) ?? (await findBook(context, args.book)).bookId;
		return found(await db('get_log', { p_username: args.username, p_book_id: id }), `@${args.username} has not logged that book.`);
	},
	userLists: async (context) => {
		const [lists] = await Promise.all([context.db<BookList[]>('list_lists', { p_username: context.args.username }), profile(context)]);
		return cut(lists, context.args, 100, 100);
	},
	userList: async ({ db, args }) => found(await db('get_list', { p_username: args.username, p_slug: args.list }), `@${args.username} has no such list.`),
	userFollowers: async (context) => (await Promise.all([context.db('follow_list', { p_username: context.args.username, p_kind: 'followers', ...paging(context.args) }), profile(context)]))[0],
	userFollowing: async (context) => (await Promise.all([context.db('follow_list', { p_username: context.args.username, p_kind: 'following', ...paging(context.args) }), profile(context)]))[0],
	books: async ({ db, fetch, args }) => {
		if (!args.q) return all(await db('popular_books', { p_limit: 30 }));
		const n = Math.min(50, Math.max(1, args.page ?? 1));
		const results = await catalogue(() => openLibrarySearch(fetch, args.q, n, bookSort(args.sort)));
		return { items: results.items.map(({ authorId, editions, ...b }) => ({ ...fromSummary({ ...b, authorId, editions }), authorId, editions })), total: results.total, page: n, hasMore: results.hasMore };
	},
	book: async (context) => {
		const id = normalizeOlid(context.args.book) ?? (await findBook(context, context.args.book)).bookId;
		const [details, stats] = await Promise.all([catalogue(() => openLibraryBook(context.fetch, id)), context.db('book_stats', { p_book_id: id })]);
		const { subjects, pages, description, originalTitle = null, authorId = null, editions } = details as BookDetails;
		return { ...fromSummary(details), originalTitle, authorId, editions, pages, subjects, description, readers: stats };
	},
	reviews: async (context) => {
		const id = normalizeOlid(context.args.book) ?? (await findBook(context, context.args.book)).bookId;
		const { reviews, reviewCount } = await context.db('book_page', { p_book_id: id });
		return { ...all(reviews), total: reviewCount };
	},
	feed: ({ db, args }) => db('feed_page', { ...paging(args), p_kind: KINDS[args.kind] ?? 'all' }),
	recentLists: async ({ db, args }) => all(await db('recent_lists', { p_limit: args.limit ?? null })),
	tags: async ({ db, args }) => all(await db('popular_tags', { p_limit: args.limit ?? null })),
	tag: ({ db, args }) => db('tag_feed', { p_tag: args.tag, ...paging(args) }),
	search: async ({ db, args }) => {
		const fn = args.in === 'reviews' ? 'search_logs' : args.in === 'readers' ? 'search_readers' : 'search_essays';
		return all(await db(fn, { p_query: args.q, p_limit: args.limit ?? 20 }));
	},

	batch: async ({ args, again }) => {
		if (args.requests.length > 20) throw new Fail('validation', 'Send up to 20 requests at a time.', 'requests');
		const results = [];
		for (const { method = 'GET', path, body } of args.requests) results.push(await again(String(method).toUpperCase(), String(path ?? ''), body));
		return { results };
	}
};
