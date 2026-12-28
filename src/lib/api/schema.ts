/**
 * The wire format of the RPCs in supabase/migrations. They return camelCase jsonb, so there is no
 * mapping layer: this file is the contract. Timestamps are ISO strings, `date` columns YYYY-MM-DD.
 */

export interface AuthorRef {
	userId: string;
	username: string;
	avatarUrl: string | null;
	avatarSeed: string | null;
}

/** Search results come without these. */
export interface Reactions {
	likeCount?: number;
	commentCount?: number;
}

/** `x` and `y`, in percent, are the part to keep when it is cut to another shape. */
export interface EssayCover {
	url: string;
	x: number;
	y: number;
	/** What it is mostly coloured, for the light behind the essay. */
	colors?: string[];
}

/** What every list of essays can show. */
export interface EssayCard extends Reactions {
	id: string;
	slug: string;
	title: string;
	excerpt: string;
	wordCount: number;
	publishedAt: string | null;
	tags?: string[];
	cover?: EssayCover | null;
}

/** An essay in its author's own library. */
export interface OwnEssayCard extends EssayCard {
	isPublic: boolean;
	rev: number;
	createdAt: string;
	updatedAt: string;
}

export interface EssayDetail extends OwnEssayCard {
	content: string;
	tags: string[];
	summary: string;
	author: AuthorRef;
}

export type OwnEssay = Omit<OwnEssayCard, 'excerpt'> & { content: string; summary?: string };

/** An earlier state of an essay. `savedAt` is when it was last the current one. */
export interface EssayVersion {
	id: string;
	title: string;
	wordCount: number;
	wasPublic: boolean;
	savedAt: string;
}

/** What every list of reviews can show. `review` may be shortened in lists. */
export interface LogCard extends Reactions {
	id: string;
	bookId: string;
	title: string;
	bookAuthor: string | null;
	coverUrl: string | null;
	rating: number | null;
	liked: boolean | null;
	reread: boolean;
	review: string | null;
	spoilers?: boolean;
	/** Where the reader is, while they are still reading. */
	page?: number | null;
	pageCount?: number | null;
	startDate: string | null;
	endDate: string | null;
	createdAt: string;
}

export interface OwnLog extends LogCard {
	updatedAt: string;
}

export type Authored<T> = T & { author: AuthorRef };

/** `lead` is the opening paragraphs as markdown, for cards. */
export type FeedItem = ({ kind: 'essay'; lead: string } & Authored<EssayCard>) | ({ kind: 'log' } & Authored<LogCard>);

export interface Page<T> {
	items: T[];
	hasMore: boolean;
	nextCursor: string | null;
}

export interface Favorite {
	bookId: string;
	title: string;
	bookAuthor: string | null;
	coverUrl: string | null;
}

export interface Profile extends AuthorRef {
	bio: string;
	link: string | null;
	favorites: Favorite[];
	followerCount: number;
	followingCount: number;
	listCount: number;
	/** Books they mean to finish this year. */
	goal: number | null;
	joinedAt: string | null;
	essayCount: number;
	logCount: number;
	shelfCount: number;
	finishedThisYear: number;
	averageRating: number | null;
	ratings: number;
	/** How many books they gave ½, 1, … 5 stars. */
	distribution: number[];
}

/** The signed-in reader's own card: counts include what only they can see. */
export interface MyProfile extends AuthorRef {
	joinedAt: string | null;
	essayCount: number;
	draftCount: number;
	publicEssayCount: number;
	logCount: number;
	shelfCount: number;
}

export interface ReaderHit extends AuthorRef {
	essayCount: number;
	logCount: number;
}

/** A row in a list of followers. `id` is the user id, for paging. */
export interface Follower extends AuthorRef {
	id: string;
	bio: string;
}

/** What can be liked and commented on. */
export type TargetKind = 'essay' | 'log';

/** What a comment or a message points at: up to four of them. `quote` is a passage of it, word for word. */
export type RefInput = { kind: 'essay' | 'log' | 'list' | 'reader' | 'comment'; id: string; quote?: string } | ({ kind: 'book' } & Favorite) | LinkRef;
/** A page somewhere else, and what it said about itself when it was sent. */
export interface LinkRef {
	kind: 'link';
	gone?: undefined;
	url: string;
	title: string;
	description: string;
	image: string | null;
}
/** The same as it is now. `gone` is one the public cannot see any more. */
export type Ref =
	| { kind: 'essay'; gone?: undefined; id: string; title: string; slug: string; excerpt: string; wordCount: number; cover: EssayCover | null; author: AuthorRef; quote: string | null }
	| { kind: 'log'; gone?: undefined; id: string; bookId: string; title: string; bookAuthor: string | null; coverUrl: string | null; rating: number | null; review: string; author: AuthorRef; quote: string | null }
	| { kind: 'list'; gone?: undefined; id: string; title: string; slug: string; author: AuthorRef; bookCount: number; coverUrl: string | null; /** Its first few books. */ covers?: { title: string; coverUrl: string | null }[] }
	| { kind: 'reader'; gone?: undefined; id: string; author: AuthorRef; bio: string }
	| ({ kind: 'book'; gone?: undefined } & Favorite)
	/** `title` is the essay or the book it was said about, and `owner` whose that is. */
	| { kind: 'comment'; gone?: undefined; id: string; body: string; author: AuthorRef; title: string; slug: string | null; bookId: string | null; owner: string }
	| LinkRef
	| { kind: 'essay' | 'log' | 'list' | 'reader' | 'comment'; gone: true };

export interface Comment {
	id: string;
	parentId: string | null;
	createdAt: string;
	/** Both null once it was deleted and only its replies remain. */
	body: string | null;
	author: AuthorRef | null;
	refs?: Ref[];
	likeCount?: number;
	/** By the reader. */
	liked?: boolean;
	/** By whoever wrote the page it is on, which everybody may see. */
	hearted?: boolean;
	/** By that same person, to the top. */
	pinned?: boolean;
}

/** Somebody else in a conversation. `asked` until they have accepted it. */
export type ChatPerson = AuthorRef & { asked: boolean };

export interface Chat {
	id: string;
	kind: 'pair' | 'group';
	/** Only a group has one, and not every group. */
	title: string;
	lastAt: string;
	/** A stranger wrote, and the reader has not said yet whether they want to hear from them. */
	asked: boolean;
	muted: boolean;
	/** Who runs a group. */
	ownerId: string | null;
	/** Everybody but the reader. */
	people: ChatPerson[];
	last: { username: string; mine: boolean; kind: 'text' | 'event'; deleted: boolean; body: string; what: Ref['kind'] | null; createdAt: string } | null;
	unread: number;
}

export interface Message {
	id: string;
	/** An event is something that happened to a group, told in `body`. */
	kind: 'text' | 'event';
	author: AuthorRef;
	createdAt: string;
	/** Unsent. Only told to a conversation that is open, which then takes it away. */
	deleted: boolean;
	body: string;
	refs: Ref[];
	/** Whoever likes it, by user id. */
	likes?: string[];
	reply: { id: string; username: string | null; body: string; what: Ref['kind'] | null; deleted: boolean } | null;
}

/** Part of a conversation, oldest first. */
export interface ChatPage extends Page<Message> {
	chat: Chat;
	/** What to ask for changes since. */
	at: string;
	canWrite: boolean;
	/** How far each of the others has read. */
	seen: { userId: string; at: string }[];
}

/** Whose first message is let through without asking. */
export type MessagePolicy = 'everyone' | 'following' | 'nobody';

export interface Discussion {
	likeCount: number;
	commentCount: number;
	liked: boolean;
	canComment: boolean;
	comments: Comment[];
}

export interface Notice {
	id: string;
	/** `mention` names them with an @. `cite` links to, or quotes, something they wrote. `year` is their own that is over. */
	kind: 'follow' | 'like' | 'comment' | 'reply' | 'publish' | 'mention' | 'cite' | 'year' | 'comment_like' | 'pin';
	actor: AuthorRef;
	/** The essay or book it is about, and whose it is. Of a year, which. */
	title: string | null;
	slug: string | null;
	bookId: string | null;
	owner: string | null;
	body: string | null;
	commentId?: string | null;
	createdAt: string;
	read: boolean;
}

export interface MySocial {
	following: string[];
	blocked: string[];
	/** Bookmarked essays. */
	saved: string[];
	/** Books per year, by year. */
	goals: Record<string, number>;
	unread: number;
	/** Conversations with something new in them. */
	chats: number;
	messagesFrom: MessagePolicy;
	/** Whether the time they spend reading and writing here is counted. */
	countsTime?: boolean;
	hasRecoveryCode: boolean;
}

/** Somewhere the reader is signed in. */
export interface Session {
	id: string;
	/** What the browser calls itself. `device.ts` makes something readable of it. */
	agent: string;
	createdAt: string;
	/** When it last asked for a new token, which it does about once an hour while it is in use. */
	seenAt: string;
	/** The one that asks. */
	current: boolean;
}

/** For a program of the reader's own. The key itself is only in the answer that made it. */
export interface ApiKey {
	id: string;
	name: string;
	/** Its last four characters. */
	hint: string;
	canWrite: boolean;
	createdAt: string;
	lastUsedAt: string | null;
	expiresAt: string | null;
}

export interface BookStats {
	average: number | null;
	ratings: number;
	/** How many gave ½, 1, … 5 stars. */
	distribution: number[];
	reading: number;
	onShelves: number;
}

export interface PopularBook extends Favorite {
	readers: number;
	average: number | null;
}

export type ReportKind = TargetKind | 'profile' | 'comment' | 'list' | 'message';
export type ReportReason = 'spam' | 'harassment' | 'hate' | 'sexual' | 'illegal' | 'copyright' | 'other';

export interface DataExport {
	exportedAt: string;
	profile: Profile;
	essays: { title: string; slug: string; content: string; tags?: string[]; summary?: string; cover?: EssayCover | null; isPublic: boolean; publishedAt: string | null; createdAt: string; updatedAt: string }[];
	diary: OwnLog[];
	shelf: { bookId: string; title: string; bookAuthor: string | null; firstPublishYear: number | null; addedAt: string }[];
	comments: { body: string; on: string; createdAt: string }[];
	/** What they wrote themselves, and to whom. */
	messages?: { body: string; refs: RefInput[]; to: string; createdAt: string }[];
	likes: { on: string; createdAt: string }[];
	likedComments?: { body: string; createdAt: string }[];
	likedMessages?: { createdAt: string }[];
	following: string[];
	followers: string[];
	lists?: BookListDetail[];
	saved?: { title: string; author: string; slug: string; savedAt: string }[];
	pictures?: string[];
	goals?: Record<string, number>;
	time?: { day: string; kind: TimeKind; seconds: number }[];
	read?: { title: string; author: string; slug: string; year: number; seconds: number; finished: boolean }[];
}

export type TimeKind = 'reading' | 'writing';
/** What a device has counted: so many seconds on a day by the reader's own calendar. */
export interface TimeEntry {
	day: string;
	kind: TimeKind;
	seconds: number;
	/** Which one was read. */
	essay?: string;
	finished?: boolean;
}

export interface YearBook extends Favorite {
	rating: number | null;
	liked: boolean;
	pageCount: number | null;
	endDate: string;
}
interface YearEssay {
	id: string;
	title: string;
	slug: string;
	wordCount: number;
}
/** One reader's year in numbers, or with no `year` all of them together. */
export interface Year {
	year: number | null;
	reader: AuthorRef;
	/** Those there is something to say about, the latest first. */
	years: number[];
	/** Anyone with the link can see it. */
	shared: boolean;
	books: {
		finished: number;
		pages: number;
		reviews: number;
		liked: number;
		rereads: number;
		authors: number;
		averageRating: number | null;
		/** How many got ½, 1, … 5 stars. */
		ratings: number[];
		months: number[];
		goal: number | null;
		/** Finished in the year before. */
		before: number | null;
		topAuthors: { author: string; books: number; covers: YearBook[] }[];
		best: YearBook[];
		/** The last sixty. */
		all: YearBook[];
		first: YearBook | null;
		longest: YearBook | null;
		shortest: YearBook | null;
		quickest: (YearBook & { days: number }) | null;
	};
	essays: {
		published: number;
		words: number;
		likes: number;
		comments: number;
		readers: number;
		/** Minutes that others spent on them. */
		readFor: number;
		tags: string[];
		longest: YearEssay | null;
		loved: (YearEssay & { likeCount: number; commentCount: number; cover: EssayCover | null }) | null;
	};
	/** Essays by others. */
	reading: { essays: number; words: number; writers: number; writer: (AuthorRef & { essays: number }) | null; tags: string[] };
	/** Minutes. The ones for books are an estimate. `since` is the day counting began. */
	time: { books: number; essays: number; writing: number; since: string | null };
	days: {
		active: number;
		streak: { days: number; from: string; to: string } | null;
		busiest: { day: string; things: number } | null;
		/** What was done on each day that anything was. Only for one year. */
		calendar: Record<string, number> | null;
		hours: number[];
		/** From Monday. */
		weekdays: number[];
	};
	people: {
		likesGiven: number;
		comments: number;
		/** Likes and comments on what they made. */
		heard: number;
		followers: number;
		following: number;
		/** These two are told to the reader alone. */
		messages?: number;
		closest?: (AuthorRef & { times: number }) | null;
	};
}

export interface ListBook extends Favorite {
	note: string;
}

export interface BookList {
	id: string;
	slug: string;
	title: string;
	description: string;
	ranked: boolean;
	isPublic: boolean;
	updatedAt: string;
	author: AuthorRef;
	bookCount: number;
	preview: { title: string; coverUrl: string | null }[];
	/** Present when the question was about one book. */
	has?: boolean;
}

export interface BookListDetail extends BookList {
	createdAt: string;
	books: ListBook[];
}

export interface TagCount {
	tag: string;
	essays: number;
}

export interface ShelfItem {
	id: string;
	bookId: string;
	title: string;
	bookAuthor: string | null;
	coverI: number | null;
	firstPublishYear: number | null;
	addedAt: string;
}

export interface BookPage {
	bookId: string | null;
	reviewCount: number;
	reviews: Authored<Omit<LogCard, 'bookId'>>[];
	onShelf: boolean;
	shelfItem: ShelfItem | null;
	myLog: OwnLog | null;
}

export interface DataUsage {
	essays: number;
	logs: number;
	shelf: number;
	estimatedBytes: number;
	exact: boolean;
}

export interface EssayConflict {
	ok: false;
	error: 'conflict';
	message: string;
	serverRev: number;
	serverUpdatedAt: string;
	serverTitle: string;
	serverContent: string;
}

export interface LogExists {
	ok: false;
	error: 'exists';
	message: string;
	log: OwnLog;
}

export interface Refusal {
	ok: false;
	error: 'validation' | 'not_found' | 'unauthenticated' | 'rate_limited' | 'limit' | 'confirmation';
	message: string;
	field?: string;
}

/** Every write answers with an envelope; `message` is written for the person who made the request. */
export type Result<T, Special = never> = ({ ok: true } & T) | Refusal | Special;

export type SaveEssayResult = Result<OwnEssayCard, EssayConflict>;
/** `offShelf` is the shelf entry that logging the book used up. */
export type SaveLogResult = Result<OwnLog & { offShelf: Omit<ShelfItem, 'id' | 'addedAt'> | null }, LogExists>;
