import type { Discussion, MySocial, OwnEssay, OwnLog, Profile, ShelfItem } from '$lib/api/schema';

/**
 * What can be done without a connection. Each of these sets something to be a certain way, so sending it
 * late, or twice, does no harm. `guess` answers in the server's place, or with null when too little is
 * known here to do so. `apply` makes the same change to the answers this device has kept, so that they
 * are right when the app is opened again. That is also done after the server has said yes.
 */
type Args = Record<string, any>;
export interface Answers {
	/** The kept answers to a question, whatever it was asked with. */
	peek<T>(fn: string): Promise<{ args: Args; body: T }[]>;
	change<T>(fn: string, to: (body: T, args: Args) => T): Promise<void>;
}
export interface Action {
	/** What is being set. The last word on it is the only one that is sent. */
	key(a: Args): string;
	/** None for what nobody needs to be told of. */
	says(a: Args, known: Answers): string | Promise<string>;
	guess(a: Args, known: Answers): Promise<Args | null>;
	apply?(a: Args, result: Args, known: Answers): Promise<unknown>;
}

/** The id of a log that the server has not named yet. */
const UNNAMED = 'waiting-';
export const unnamed = (id: unknown): id is string => typeof id === 'string' && id.startsWith(UNNAMED);
export const bookOf = (id: string): string => id.slice(UNNAMED.length);

const first = async <T>(known: Answers, fn: string): Promise<T | undefined> => (await known.peek<T>(fn))[0]?.body;
const logs = (known: Answers) => first<OwnLog[]>(known, 'get_own_logs');
const put = (known: Answers, log: OwnLog) => known.change<OwnLog[]>('get_own_logs', (all) => [log, ...all.filter((l) => l.id !== log.id && l.bookId !== log.bookId)]);
const toggled = (all: string[], one: string, on: boolean) => (on ? [...new Set([...all, one])] : all.filter((o) => o !== one));

export const ACTIONS: Record<string, Action> = {
	set_like: {
		key: (a) => `like:${a.p_id}`,
		says: (a) => (a.p_on ? 'A like' : 'A like taken back'),
		async guess(a, known) {
			const talk = (await known.peek<Discussion>('discussion')).find(({ args }) => args.p_id === a.p_id)?.body;
			return talk ? { liked: a.p_on, likeCount: Math.max(0, talk.likeCount + (a.p_on === talk.liked ? 0 : a.p_on ? 1 : -1)) } : null;
		},
		apply: (a, { liked, likeCount }, known) => known.change<Discussion>('discussion', (talk, args) => (args.p_id === a.p_id ? { ...talk, liked, likeCount } : talk))
	},
	set_comment_like: {
		key: (a) => `like:${a.p_id}`,
		says: (a) => (a.p_on ? 'A like on a comment' : 'A like on a comment taken back'),
		guess: async (a) => ({ liked: a.p_on }),
		apply: (a, { liked, likeCount }, known) => known.change<Discussion>('discussion', (talk) => ({ ...talk, comments: talk.comments.map((c) => (c.id === a.p_id ? { ...c, liked, likeCount: likeCount ?? Math.max(0, (c.likeCount ?? 0) + (Boolean(c.liked) === liked ? 0 : liked ? 1 : -1)) } : c)) }))
	},
	set_bookmark: {
		key: (a) => `saved:${a.p_id}`,
		says: (a) => (a.p_on ? 'An essay to save' : 'An essay to take off your saved ones'),
		guess: async (a) => ({ saved: a.p_on }),
		apply: (a, _, known) => known.change<MySocial>('my_social', (mine) => ({ ...mine, saved: toggled(mine.saved, a.p_id, a.p_on) }))
	},
	set_follow: {
		key: (a) => `follow:${a.p_username}`,
		says: (a) => `${a.p_on ? 'Follow' : 'Unfollow'} @${a.p_username}`,
		async guess(a, known) {
			const who = (await known.peek<Profile | null>('public_profile')).find(({ body }) => body?.username === a.p_username)?.body;
			const mine = await first<MySocial>(known, 'my_social');
			if (!who || !mine) return null;
			const now = mine.following.includes(who.userId);
			return { userId: who.userId, following: a.p_on, followerCount: Math.max(0, who.followerCount + (a.p_on === now ? 0 : a.p_on ? 1 : -1)) };
		},
		apply: (a, { userId, followerCount }, known) => Promise.all([
			known.change<MySocial>('my_social', (mine) => ({ ...mine, following: toggled(mine.following, userId, a.p_on) })),
			known.change<Profile | null>('public_profile', (who) => (who?.userId === userId ? { ...who!, followerCount } : who))
		])
	},
	add_to_shelf: {
		key: (a) => `shelf:${a.p_book_id}`,
		says: (a) => `${a.p_title} on your shelf`,
		guess: async (a) => ({ id: `${UNNAMED}${a.p_book_id}`, bookId: a.p_book_id, title: a.p_title, bookAuthor: a.p_author, coverI: a.p_cover_i, firstPublishYear: a.p_first_publish_year, addedAt: new Date().toISOString(), wasAlreadyThere: false }),
		apply: (a, { ok: _, wasAlreadyThere: __, ...item }, known) => known.change<ShelfItem[]>('get_own_shelf', (all) => [item as ShelfItem, ...all.filter((i) => i.bookId !== a.p_book_id)])
	},
	remove_from_shelf: {
		key: (a) => `shelf:${a.p_book_id}`,
		says: async (a, known) => `${(await first<ShelfItem[]>(known, 'get_own_shelf'))?.find((i) => i.bookId === a.p_book_id)?.title ?? 'A book'} off your shelf`,
		guess: async () => ({ removed: true }),
		apply: (a, _, known) => known.change<ShelfItem[]>('get_own_shelf', (all) => all.filter((i) => i.bookId !== a.p_book_id))
	},
	set_reading_goal: {
		key: (a) => `goal:${a.p_year}`,
		says: (a) => `Your goal for ${a.p_year}`,
		async guess(a, known) {
			const mine = await first<MySocial>(known, 'my_social');
			if (!mine) return null;
			const goals: Record<string, number> = { ...mine.goals, [a.p_year]: a.p_goal };
			if (!a.p_goal) delete goals[a.p_year];
			return { goals };
		},
		apply: (_, { goals }, known) => known.change<MySocial>('my_social', (mine) => ({ ...mine, goals }))
	},
	save_reading_log: {
		key: (a) => `log:${a.p_book_id}`,
		says: (a) => `Your log of ${a.p_title}`,
		async guess(a, known) {
			const all = (await logs(known)) ?? [];
			const before = all.find((l) => (a.p_id ? l.id === a.p_id : l.bookId === a.p_book_id));
			const now = new Date().toISOString();
			// The server says so too, and the form then shows what was written the first time.
			if (before && !a.p_id) return { ok: false, error: 'exists', message: 'You already logged this book.', log: before };
			const shelf = (await first<ShelfItem[]>(known, 'get_own_shelf'))?.find((i) => i.bookId === a.p_book_id);
			const offShelf = shelf ? { bookId: shelf.bookId, title: shelf.title, bookAuthor: shelf.bookAuthor, coverI: shelf.coverI, firstPublishYear: shelf.firstPublishYear } : null;
			return {
				id: a.p_id ?? UNNAMED + a.p_book_id, bookId: a.p_book_id, title: a.p_title, bookAuthor: a.p_author, coverUrl: a.p_cover_url, rating: a.p_rating, liked: a.p_liked, reread: a.p_reread,
				review: String(a.p_review ?? '').trim() || null, spoilers: a.p_spoilers ?? before?.spoilers ?? false, page: a.p_end_date ? null : (a.p_page ?? before?.page ?? null), pageCount: a.p_page_count ?? before?.pageCount ?? null,
				startDate: a.p_start_date, endDate: a.p_end_date, createdAt: before?.createdAt ?? now, updatedAt: now, offShelf
			};
		},
		apply: (a, { ok: _, offShelf, ...log }, known) => Promise.all([
			put(known, log as unknown as OwnLog),
			known.change<ShelfItem[]>('get_own_shelf', (all) => (offShelf ? all.filter((i) => i.bookId !== a.p_book_id) : all))
		])
	},
	set_reading_progress: {
		key: (a) => `page:${a.p_id}`,
		says: async (a, known) => `Page ${a.p_page} of ${(await logs(known))?.find((l) => l.id === a.p_id)?.title ?? 'a book'}`,
		async guess(a, known) {
			const log = (await logs(known))?.find((l) => l.id === a.p_id);
			return log ? { ...log, page: a.p_page, pageCount: a.p_page_count ?? log.pageCount, updatedAt: new Date().toISOString() } : null;
		},
		apply: (_, { ok: __, ...log }, known) => put(known, log as unknown as OwnLog)
	},
	delete_reading_log: {
		key: (a) => `gone:${a.p_id}`,
		says: async (a, known) => `${(await logs(known))?.find((l) => l.id === a.p_id)?.title ?? 'A book'} out of your diary`,
		guess: async (a) => ({ id: a.p_id }),
		apply: (a, _, known) => known.change<OwnLog[]>('get_own_logs', (all) => all.filter((l) => l.id !== a.p_id))
	}
};

/** What only the server can do, and still changes something that is kept here. */
export const AFTERWARDS: Record<string, NonNullable<Action['apply']>> = {
	save_essay: (a, { ok: _, excerpt: __, ...card }, known) => known.change<OwnEssay | null>('get_own_essay', (essay, args) => (args.p_id === card.id ? ({ ...essay, ...card, content: a.p_content } as OwnEssay) : essay)),
	delete_essay: (a, _, known) => known.change<OwnEssay | null>('get_own_essay', (essay, args) => (args.p_id === a.p_id ? null : essay))
};
