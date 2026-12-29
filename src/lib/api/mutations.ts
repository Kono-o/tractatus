import type { ApiKey, BookList, Chat, Comment, EssayCover, Favorite, ListBook, Message, MessagePolicy, OwnLog, RefInput, ReportKind, ReportReason, Result, SaveEssayResult, SaveLogResult, ShelfItem, TargetKind, TimeEntry } from './schema';
import { outdate } from '$lib/era';
import type { Address } from '$lib/push';
import { rpc as call } from './supabase';

/** Pages that were read before a change are read again when they are next seen. */
const rpc: typeof call = async (fn, args) => {
	try {
		return await call(fn, args);
	} finally {
		outdate();
	}
};

export interface EssayWrite {
	/** The row's id, which the client chooses for a new essay so a retried create cannot duplicate it. */
	id: string;
	exists: boolean;
	title: string;
	content: string;
	/** Omit to leave visibility alone. */
	isPublic?: boolean;
	/** The revision being edited. Omit to overwrite whatever is there. */
	expectedRev?: number | null;
}

export const saveEssay = (e: EssayWrite) =>
	rpc<SaveEssayResult>('save_essay', {
		p_id: e.exists ? e.id : null,
		p_client_id: e.exists ? null : e.id,
		p_title: e.title,
		p_content: e.content,
		p_is_public: e.isPublic ?? null,
		p_expected_rev: e.expectedRev ?? null
	});

export const setEssayVisibility = (id: string, isPublic: boolean) =>
	rpc<Result<{ id: string; slug: string; isPublic: boolean; publishedAt: string | null; rev: number }>>(
		'set_essay_visibility',
		{ p_id: id, p_is_public: isPublic }
	);

export const saveEssayDetails = (id: string, tags: string[], summary: string) =>
	rpc<Result<{ tags: string[]; summary: string }>>('save_essay_details', { p_id: id, p_tags: tags, p_summary: summary });

/** Links with the address before it keep working. */
export const saveEssayAddress = (id: string, slug: string) => rpc<Result<{ slug: string }>>('save_essay_address', { p_id: id, p_slug: slug });

export const saveEssayCover = (id: string, cover: EssayCover | null) => rpc<Result<{ cover: EssayCover | null }>>('save_essay_cover', { p_id: id, p_cover: cover });

export const setBookmark = (id: string, on: boolean) => rpc<Result<{ saved: boolean }>>('set_bookmark', { p_id: id, p_on: on });

export interface ListWrite {
	id: string | null;
	title: string;
	description: string;
	ranked: boolean;
	isPublic: boolean;
	books: ListBook[];
}
export const saveList = (l: ListWrite) =>
	rpc<Result<BookList>>('save_list', {
		p_id: l.id,
		p_title: l.title,
		p_description: l.description,
		p_ranked: l.ranked,
		p_public: l.isPublic,
		p_books: l.books
	});
export const setInList = (id: string, book: Favorite, on: boolean) =>
	rpc<Result<{ on: boolean }>>('set_in_list', { p_id: id, p_book: book, p_on: on });
export const deleteList = (id: string) => rpc<Result<{ id: string }>>('delete_list', { p_id: id });

export const deleteEssay = (id: string) => rpc<Result<{ slug: string }>>('delete_essay', { p_id: id });

export interface LogWrite {
	/** Null creates; the database refuses if this reader already logged the book. */
	id: string | null;
	bookId: string;
	title: string;
	bookAuthor: string | null;
	coverUrl: string | null;
	rating: number | null;
	liked: boolean | null;
	reread: boolean;
	review: string;
	startDate: string | null;
	endDate: string | null;
	/** Omit these to leave what is saved alone. */
	spoilers?: boolean;
	page?: number | null;
	pageCount?: number | null;
}

export const saveLog = (l: LogWrite) =>
	rpc<SaveLogResult>('save_reading_log', {
		p_id: l.id,
		p_book_id: l.bookId,
		p_title: l.title,
		p_author: l.bookAuthor,
		p_cover_url: l.coverUrl,
		p_rating: l.rating,
		p_liked: l.liked,
		p_reread: l.reread,
		p_review: l.review,
		p_start_date: l.startDate,
		p_end_date: l.endDate,
		p_spoilers: l.spoilers ?? null,
		p_page: l.page ?? null,
		p_page_count: l.pageCount ?? null
	});

export const setReadingProgress = (id: string, page: number, pageCount: number | null) =>
	rpc<Result<OwnLog>>('set_reading_progress', { p_id: id, p_page: page, p_page_count: pageCount });

export const setReadingGoal = (year: number, goal: number | null) =>
	rpc<Result<{ goals: Record<string, number> }>>('set_reading_goal', { p_year: year, p_goal: goal });

export interface ImportItem {
	status: 'read' | 'reading' | 'want';
	bookId: string;
	title: string;
	bookAuthor: string | null;
	coverI: number | null;
	year: number | null;
	rating: number | null;
	review: string;
	startDate: string | null;
	endDate: string | null;
	addedAt: string | null;
	reread: boolean;
}
export const importLibrary = (items: ImportItem[]) =>
	rpc<Result<{ logs: number; shelf: number; skipped: number }>>('import_library', { p_items: items });

export const deleteLog = (id: string) => rpc<Result<{ id: string }>>('delete_reading_log', { p_id: id });

export interface ShelfWrite {
	bookId: string;
	title: string;
	bookAuthor: string | null;
	coverI: number | null;
	firstPublishYear: number | null;
}

export const addToShelf = (b: ShelfWrite) =>
	rpc<Result<ShelfItem & { wasAlreadyThere: boolean }>>('add_to_shelf', {
		p_book_id: b.bookId,
		p_title: b.title,
		p_author: b.bookAuthor,
		p_cover_i: b.coverI,
		p_first_publish_year: b.firstPublishYear
	});

export const removeFromShelf = (bookId: string) =>
	rpc<Result<{ removed: boolean }>>('remove_from_shelf', { p_book_id: bookId });

export const saveAvatarSeed = (seed: string) =>
	rpc<Result<{ avatarSeed: string | null }>>('save_avatar_seed', { p_seed: seed });

export const deleteOwnAccount = (confirm: string) =>
	rpc<Result<{ username: string }>>('delete_own_account', { p_confirm: confirm });

export const setFollow = (username: string, on: boolean) =>
	rpc<Result<{ userId: string; following: boolean; followerCount: number }>>('set_follow', { p_username: username, p_on: on });

export const setBlock = (username: string, on: boolean) =>
	rpc<Result<{ userId: string; blocked: boolean }>>('set_block', { p_username: username, p_on: on });

export const setLike = (kind: TargetKind, id: string, on: boolean) =>
	rpc<Result<{ liked: boolean; likeCount: number }>>('set_like', { p_kind: kind, p_id: id, p_on: on });

export const addComment = (kind: TargetKind, id: string, body: string, parentId: string | null = null, refs: RefInput[] = []) =>
	rpc<Result<{ comment: Comment }>>('add_comment', { p_kind: kind, p_id: id, p_body: body, p_parent_id: parentId, p_refs: refs });

/** `kept` when replies hold its place. */
export const deleteComment = (id: string) => rpc<Result<{ id: string; kept: boolean }>>('delete_comment', { p_id: id });

export const setCommentLike = (id: string, on: boolean) => call<Result<{ liked: boolean; likeCount: number; hearted: boolean }>>('set_comment_like', { p_id: id, p_on: on });
/** For whoever wrote the page. */
export const setCommentPin = (id: string, on: boolean) => call<Result<{ pinned: boolean }>>('set_comment_pin', { p_id: id, p_on: on });

/* No page shows what is said in a conversation, so none is outdated by it. */

/** Finds the conversation with somebody or makes it. With more people, or `group`, it is always a new one. */
export const startChat = (people: string[], title = '', group = false) => call<Result<{ chat: Chat }>>('start_chat', { p_people: people, p_title: title, p_group: group });
/** The client names the message, so that sending it twice writes it once. */
export const sendMessage = (chat: string, id: string, body: string, refs: RefInput[] = [], replyTo: string | null = null) =>
	call<Result<{ message: Message }>>('send_message', { p_chat: chat, p_id: id, p_body: body, p_refs: refs, p_reply_to: replyTo });
/** It is gone for everybody. */
export const unsendMessage = (id: string) => call<Result<object>>('delete_message', { p_id: id });
export const setMessageLike = (id: string, on: boolean) => call<Result<{ message: Message }>>('set_message_like', { p_id: id, p_on: on });
export const readChat = (chat: string, message: string) => call<Result<object>>('read_chat', { p_chat: chat, p_message: message });
export const answerRequest = (chat: string, accept: boolean) => call<Result<object>>('answer_request', { p_chat: chat, p_accept: accept });
export const muteChat = (chat: string, on: boolean) => call<Result<object>>('mute_chat', { p_chat: chat, p_on: on });
/** Out of a group, or of what was said with one person so far. */
export const leaveChat = (chat: string) => call<Result<object>>('leave_chat', { p_chat: chat });
export const renameChat = (chat: string, title: string) => call<Result<object>>('rename_chat', { p_chat: chat, p_title: title });
export const addToChat = (chat: string, people: string[]) => call<Result<object>>('add_to_chat', { p_chat: chat, p_people: people });
export const removeFromChat = (chat: string, username: string) => call<Result<object>>('remove_from_chat', { p_chat: chat, p_username: username });
export const setMessagePolicy = (who: MessagePolicy) => call<Result<object>>('set_message_policy', { p_who: who });

export const noteTime = (entries: TimeEntry[]) => call<Result<{ counted: boolean }>>('note_time', { p_entries: entries });
/** With `forget`, what was counted so far goes as well. */
export const setTimeCounting = (on: boolean, forget = false) => call<Result<{ countsTime: boolean }>>('set_time_counting', { p_on: on, p_forget: forget });

export const markNoticesRead = (until: string) => rpc<Result<object>>('mark_notifications_read', { p_until: until });

export const saveProfile = (p: { bio: string; link: string; favorites: Favorite[] }) =>
	rpc<Result<{ bio: string; link: string | null; favorites: Favorite[] }>>('save_profile', {
		p_bio: p.bio,
		p_link: p.link,
		p_favorites: p.favorites
	});

export const reportContent = (kind: ReportKind, id: string, reason: ReportReason, note: string) =>
	rpc<Result<object>>('report_content', { p_kind: kind, p_id: id, p_reason: reason, p_note: note });

/** Without `days` it works until it is deleted. */
export const createApiKey = (name: string, canWrite: boolean, days: number | null = null) =>
	rpc<Result<ApiKey & { key: string }>>('create_api_key', { p_name: name, p_write: canWrite, p_days: days });

/** Signs another device out. */
export const endSession = (id: string) => rpc<Result<object>>('end_session', { p_id: id });

/** Where this device can be reached while the app is closed. */
export const savePush = ({ endpoint, key, secret }: Address) => rpc<Result<object>>('save_push', { p_endpoint: endpoint, p_key: key, p_secret: secret });
export const dropPush = (endpoints: string[]) => rpc<Result<object>>('drop_push', { p_endpoints: endpoints });

export const deleteApiKey = (id: string) => rpc<Result<{ id: string }>>('delete_api_key', { p_id: id });

export const createRecoveryCode = () => rpc<Result<{ code: string }>>('create_recovery_code');

export const resetPassword = (username: string, code: string, password: string) =>
	rpc<Result<object>>('reset_password_with_code', { p_username: username, p_code: code, p_password: password });
