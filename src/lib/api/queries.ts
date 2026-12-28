import type {
	ApiKey,
	BookList,
	BookListDetail,
	BookStats,
	Chat,
	ChatPage,
	EssayVersion,
	TagCount,
	DataExport,
	Discussion,
	Follower,
	MySocial,
	Notice,
	PopularBook,
	TargetKind,
	Authored,
	AuthorRef,
	BookPage,
	DataUsage,
	EssayCard,
	EssayDetail,
	FeedItem,
	LogCard,
	MyProfile,
	OwnEssay,
	OwnEssayCard,
	OwnLog,
	Page,
	Profile,
	ReaderHit,
	Result,
	Session,
	ShelfItem,
	Year
} from './schema';
import { rpc } from './supabase';
import type { Rpc } from './rpc';

export type FeedKind = 'all' | 'essay' | 'log';

interface PageArgs {
	limit?: number;
	cursor?: string | null;
}

/** Reads anyone can make. The transport comes first because a `load` must supply its own. */
export const getFeed = (call: Rpc, { limit = 20, cursor = null, kind = 'all' }: PageArgs & { kind?: FeedKind } = {}) =>
	call<Page<FeedItem>>('feed_page', { p_limit: limit, p_cursor: cursor, p_kind: kind });

export const listEssays = (call: Rpc, username: string, { limit = 30, cursor = null }: PageArgs = {}) =>
	call<Page<OwnEssayCard>>('list_essays', { p_username: username, p_limit: limit, p_cursor: cursor });

export const listLogs = (call: Rpc, username: string, { limit = 60, cursor = null }: PageArgs = {}) =>
	call<Page<OwnLog>>('list_logs', { p_username: username, p_limit: limit, p_cursor: cursor });

export const getEssay = (call: Rpc, username: string, slug: string) =>
	call<EssayDetail | null>('get_essay', { p_username: username, p_slug: slug });

export const getLog = (call: Rpc, username: string, bookId: string) =>
	call<Authored<OwnLog> | null>('get_log', { p_username: username, p_book_id: bookId });

export const getProfile = (call: Rpc, username: string) =>
	call<Profile | null>('public_profile', { p_username: username });

export const getBookPage = (call: Rpc, bookId: string) => call<BookPage>('book_page', { p_book_id: bookId });

export const searchEssays = (call: Rpc, query: string, limit = 20) =>
	call<Authored<EssayCard>[]>('search_essays', { p_query: query, p_limit: limit });

export const searchLogs = (call: Rpc, query: string, limit = 20) =>
	call<Authored<LogCard>[]>('search_logs', { p_query: query, p_limit: limit });

export const searchReaders = (call: Rpc, query: string, limit = 20) =>
	call<ReaderHit[]>('search_readers', { p_query: query, p_limit: limit });

export const listFollows = (call: Rpc, username: string, kind: 'followers' | 'following', { limit = 50, cursor = null }: PageArgs = {}) =>
	call<Page<Follower>>('follow_list', { p_username: username, p_kind: kind, p_limit: limit, p_cursor: cursor });

export const getBookStats = (call: Rpc, bookId: string) => call<BookStats>('book_stats', { p_book_id: bookId });

export const getPopularBooks = (call: Rpc, limit = 12) => call<PopularBook[]>('popular_books', { p_limit: limit });

export const getTagFeed = (call: Rpc, tag: string, { limit = 20, cursor = null }: PageArgs = {}) =>
	call<Page<FeedItem>>('tag_feed', { p_tag: tag, p_limit: limit, p_cursor: cursor });

export const getPopularTags = (call: Rpc, limit = 12) => call<TagCount[]>('popular_tags', { p_limit: limit });

export const listLists = (call: Rpc, username: string, bookId: string | null = null) =>
	call<BookList[]>('list_lists', { p_username: username, p_book_id: bookId });

export const getList = (call: Rpc, username: string, slug: string) =>
	call<BookListDetail | null>('get_list', { p_username: username, p_slug: slug });

export const getRecentLists = (call: Rpc, limit = 6) => call<BookList[]>('recent_lists', { p_limit: limit });

/** Anyone can read it; signed in, it also says whether you like it and leaves out people you blocked. */
export const getDiscussion = (kind: TargetKind, id: string) => rpc<Discussion | null>('discussion', { p_kind: kind, p_id: id });

/** Reads that need a session. */
export const followingFeed = ({ limit = 20, cursor = null, kind = 'all' }: PageArgs & { kind?: FeedKind } = {}) =>
	rpc<Page<FeedItem>>('following_feed', { p_limit: limit, p_cursor: cursor, p_kind: kind });
export const myBookmarks = ({ limit = 20, cursor = null }: PageArgs = {}) =>
	rpc<Page<FeedItem>>('my_bookmarks', { p_limit: limit, p_cursor: cursor });
export const listVersions = (essayId: string) => rpc<EssayVersion[]>('list_versions', { p_essay: essayId });
export const getVersion = (id: string) => rpc<(EssayVersion & { content: string }) | null>('get_version', { p_id: id });
export const mySocial = () => rpc<MySocial>('my_social');
export const myBlocks = () => rpc<AuthorRef[]>('my_blocks');
export const myNotices = ({ limit = 30, cursor = null }: PageArgs = {}) =>
	rpc<Page<Notice>>('list_notifications', { p_limit: limit, p_cursor: cursor, p_named: true });
export const myChats = ({ limit = 40, cursor = null }: PageArgs = {}) => rpc<Page<Chat>>('my_chats', { p_limit: limit, p_cursor: cursor });
/** With `since`, only what was written or taken back after that. Null when they are not in it. */
export const getChat = (id: string, { limit = 40, cursor = null, since = null }: PageArgs & { since?: string | null } = {}) =>
	rpc<ChatPage | null>('get_chat', { p_id: id, p_limit: limit, p_cursor: cursor, p_since: since });
export const exportOwnData = () => rpc<DataExport>('export_own_data');
export const myProfile = () => rpc<MyProfile | null>('my_profile');
export const myShelf = () => rpc<ShelfItem[]>('get_own_shelf');
export const myLogs = () => rpc<OwnLog[]>('get_own_logs');
export const myEssay = (id: string) => rpc<OwnEssay | null>('get_own_essay', { p_id: id });
export const myEssays = (username: string, { limit = 50, cursor = null }: PageArgs = {}) =>
	rpc<Page<OwnEssayCard>>('list_essays', {
		p_username: username,
		p_limit: limit,
		p_cursor: cursor,
		p_include_drafts: true
	});
export const myApiKeys = () => rpc<ApiKey[]>('list_api_keys');
export const mySessions = () => rpc<Session[]>('my_sessions');
export const dataUsage = () => rpc<DataUsage>('get_own_data_usage');
/** The reader's own zone, which decides what day it was. */
const zone = () => Intl.DateTimeFormat().resolvedOptions().timeZone;
export const myYear = (year: number | null) => rpc<Year | null>('my_year', { p_year: year, p_zone: zone() });
/** Null unless its reader has made a link to it. */
export const getSharedYear = (call: Rpc, username: string, year: number) => call<Year | null>('shared_year', { p_username: username, p_year: year });
/** Tells them once, on every device they have, that the year is there to look at. */
export const yearIsHere = (year: number) => rpc<Result<{ told: boolean }>>('year_is_here', { p_year: year });
/** The readers they follow who have made a link to that year. */
export const yearsAround = (year: number) => rpc<AuthorRef[]>('years_around', { p_year: year });
export const shareYear = (year: number, on: boolean) => rpc<Result<{ shared: boolean }>>('share_year', { p_year: year, p_on: on, p_zone: zone() });
