/**
 * The public API, as data. The router, the OpenAPI document and the page at /developers are all made
 * from this table, so none of them can say something the others do not. What each call does is in
 * src/lib/server/api/handlers.ts, under the same name.
 */

import type { ThingId } from './things';

export type FieldType = 'text' | 'number' | 'integer' | 'boolean' | 'date' | 'time' | 'id' | 'book' | 'books' | 'tags' | 'objects';

export interface Field {
	type: FieldType;
	about: string;
	required?: true;
	/** The only values allowed. */
	values?: readonly string[];
	/** What to put in its place in an example address. */
	example?: string;
}
type Fields = Record<string, Field>;

export interface Endpoint {
	method: 'GET' | 'POST' | 'PUT' | 'PATCH' | 'DELETE';
	path: string;
	group: Group;
	title: string;
	about?: string;
	/** Who may call it: anyone, any key, or a key that can write. */
	access: 'public' | 'read' | 'write';
	/** The parts of the path in braces. */
	params?: Fields;
	query?: Fields;
	body?: Fields;
	/** A body to start from. */
	example?: Record<string, unknown>;
	/** What it answers with, or with pages of. The rest, or all there is to say, is in `says`. */
	gives?: ThingId;
	many?: true;
	says?: string;
	/** Other shapes it can answer in, besides JSON. */
	formats?: readonly ('csv' | 'md' | 'zip')[];
}

export const GROUPS = {
	Diary: 'The books you have read and are reading, with what you thought of them.',
	Shelf: 'What you want to read next. Only you can see it.',
	Essays: 'Your drafts and what you have published, as markdown.',
	Lists: 'Books in an order, or none.',
	Account: 'Your profile, your numbers, your goals, and everything at once.',
	People: 'Following, liking, commenting, and what comes back.',
	Public: 'What anybody can see. These need no key.',
	Batch: 'Many requests in one.'
} as const;
export type Group = keyof typeof GROUPS;

const BOOK: Field = { type: 'book', about: 'A title, an ISBN or an Open Library id.', required: true, example: 'Dune' };
const MY_BOOK: Field = { type: 'text', about: 'Its title, its Open Library id, or the id of the entry.', required: true, example: 'Dune' };
const ESSAY: Field = { type: 'text', about: 'The id, or the last part of its address.', required: true, example: 'on-silence' };
const LIST: Field = { type: 'text', about: 'The id, or the last part of its address.', required: true, example: 'ladders-to-throw-away' };
const USERNAME: Field = { type: 'text', about: 'With or without the @.', required: true, example: 'ada' };
const READER: Field = { ...USERNAME, example: 'bertrand' };
const ID: Field = { type: 'id', about: 'The id it came with.', required: true, example: '3f2b8c1e-5d4a-4c7e-9b1a-2f6d8e0c4a57' };
const KIND: Field = { type: 'text', about: 'What it belongs to.', required: true, values: ['essays', 'reviews'], example: 'essays' };

const paged = (max: number, usual: number): Fields => ({
	limit: { type: 'integer', about: `How many, up to ${max}. Usually ${usual}.` },
	cursor: { type: 'text', about: 'The nextCursor of the page before.' }
});
const SINCE: Field = { type: 'time', about: 'Only what changed after this moment.' };
const ORDER: Field = { type: 'text', about: 'Usually desc.', values: ['desc', 'asc'] };
const FEED: Field = { type: 'text', about: 'One kind only.', values: ['essays', 'reviews'] };

const ENTRY: Fields = {
	status: { type: 'text', about: 'read, which is what a new entry is unless you say otherwise, or reading.', values: ['read', 'reading'] },
	rating: { type: 'number', about: 'Half a star to five, in halves.' },
	review: { type: 'text', about: 'Up to 5,000 characters of markdown.' },
	liked: { type: 'boolean', about: 'The heart.' },
	reread: { type: 'boolean', about: 'You had read it before.' },
	spoilers: { type: 'boolean', about: 'Hides the review until somebody asks for it.' },
	startDate: { type: 'date', about: 'YYYY-MM-DD, today or yesterday.' },
	endDate: { type: 'date', about: 'The same. A new entry is finished today unless you say otherwise.' },
	page: { type: 'integer', about: 'Where you are. On a new entry it means you are still reading.' },
	pageCount: { type: 'integer', about: 'How long your copy is.' }
};
const WRITING: Fields = {
	title: { type: 'text', about: 'Up to 200 characters.' },
	content: { type: 'text', about: 'Markdown, up to 200,000 characters.' },
	tags: { type: 'tags', about: 'Up to five.' },
	summary: { type: 'text', about: 'What cards and link previews show in place of the opening.' },
	cover: { type: 'text', about: 'The https:// address of a picture for the top of it, and for cards.' },
	isPublic: { type: 'boolean', about: 'true publishes it, false takes it back to your drafts.' }
};
const LISTING: Fields = {
	description: { type: 'text', about: 'Up to 1,000 characters.' },
	ranked: { type: 'boolean', about: 'Whether the order means something.' },
	isPublic: { type: 'boolean', about: 'Lists are public unless you say otherwise.' },
	books: { type: 'books', about: 'Titles, ISBNs or ids, or {"book", "note"} for a line about one. Replaces what was there.' }
};

const table = {
	// ── Diary ────────────────────────────────────────────────────────────────
	diary: {
		method: 'GET', path: '/me/diary', group: 'Diary', title: 'Read your diary', access: 'read', gives: 'entry', many: true, formats: ['csv'],
		query: {
			status: { type: 'text', about: 'Finished books, or those under way.', values: ['read', 'reading'] },
			year: { type: 'integer', about: 'Finished in this year.', example: '2026' },
			minRating: { type: 'number', about: 'At least this many stars.' },
			maxRating: { type: 'number', about: 'At most this many.' },
			liked: { type: 'boolean', about: 'With a heart, or without.' },
			reviewed: { type: 'boolean', about: 'With a written review, or without.' },
			q: { type: 'text', about: 'Words in the title, author or review.' },
			since: SINCE,
			sort: { type: 'text', about: 'Usually finished.', values: ['finished', 'started', 'added', 'updated', 'rating', 'title'] },
			order: ORDER,
			...paged(1000, 100)
		}
	},
	logBook: {
		method: 'POST', path: '/me/diary', group: 'Diary', title: 'Log a book', access: 'write', gives: 'entry', says: '201 if the book is new to your diary, 200 if it was there.',
		about: 'If the book is in your diary already, only the fields you send change. Sending the same thing twice is harmless.',
		body: { book: BOOK, ...ENTRY },
		example: { book: 'Dune', rating: 4.5, review: 'Sand gets everywhere.' }
	},
	entry: { method: 'GET', path: '/me/diary/{book}', group: 'Diary', title: 'Read one entry', access: 'read', gives: 'entry', params: { book: MY_BOOK } },
	updateEntry: {
		method: 'PATCH', path: '/me/diary/{book}', group: 'Diary', title: 'Change an entry', access: 'write', gives: 'entry',
		about: 'Only the fields you send change. null clears one.',
		params: { book: { ...MY_BOOK, example: 'The Ego and Its Own' } }, body: ENTRY, example: { page: 212 }
	},
	deleteEntry: { method: 'DELETE', path: '/me/diary/{book}', group: 'Diary', title: 'Delete an entry', access: 'write', says: 'deleted, and the id and title of what went.', params: { book: MY_BOOK } },

	// ── Shelf ────────────────────────────────────────────────────────────────
	shelf: {
		method: 'GET', path: '/me/shelf', group: 'Shelf', title: 'Read your shelf', access: 'read', gives: 'shelved', many: true, formats: ['csv'],
		query: { q: { type: 'text', about: 'Words in the title or author.' }, ...paged(1000, 100) }
	},
	addToShelf: { method: 'POST', path: '/me/shelf', group: 'Shelf', title: 'Add a book', access: 'write', gives: 'shelved', says: '201 if it is new there, 200 if it was there.', body: { book: BOOK }, example: { book: '9780140441185' } },
	removeFromShelf: { method: 'DELETE', path: '/me/shelf/{book}', group: 'Shelf', title: 'Take a book off', access: 'write', says: 'deleted, and the bookId.', params: { book: { ...MY_BOOK, about: 'The title or the Open Library id.', example: 'Being and Time' } } },

	// ── Essays ───────────────────────────────────────────────────────────────
	essays: {
		method: 'GET', path: '/me/essays', group: 'Essays', title: 'List your essays', access: 'read', gives: 'essay', many: true, formats: ['csv'],
		query: {
			status: { type: 'text', about: 'One or the other.', values: ['published', 'draft'] },
			tag: { type: 'text', about: 'With this tag.' },
			q: { type: 'text', about: 'Words in the title or text.' },
			since: SINCE,
			content: { type: 'boolean', about: 'true includes the full text of each.' },
			sort: { type: 'text', about: 'Usually updated.', values: ['updated', 'created', 'published', 'words', 'title'] },
			order: ORDER,
			...paged(200, 50)
		}
	},
	createEssay: {
		method: 'POST', path: '/me/essays', group: 'Essays', title: 'Write an essay', access: 'write', gives: 'essay', says: 'Without its content.',
		about: 'A draft, unless isPublic is true. Send a markdown file as it is with Content-Type: text/markdown; its front matter becomes the title, tags, summary and cover.',
		body: { ...WRITING, id: { type: 'id', about: 'Choose the id yourself and a repeated request cannot make a second essay.' } },
		example: { title: 'On silence', content: 'Whereof one cannot *speak*…', tags: ['language'] }
	},
	essay: { method: 'GET', path: '/me/essays/{essay}', group: 'Essays', title: 'Read an essay', access: 'read', gives: 'essay', says: 'With its content.', formats: ['md'], params: { essay: ESSAY } },
	updateEssay: {
		method: 'PATCH', path: '/me/essays/{essay}', group: 'Essays', title: 'Change an essay', access: 'write', gives: 'essay', says: 'Without its content.',
		about: 'Only the fields you send change. What was there before is kept among its versions.',
		params: { essay: ESSAY },
		body: {
			...WRITING,
			append: { type: 'text', about: 'Added to the end, as a new paragraph. Good for a running log.' },
			rev: { type: 'integer', about: 'The rev you read. If somebody has saved since, you get a 409 and their text, and nothing is overwritten.' }
		},
		example: { append: 'One more thing.' }
	},
	deleteEssay: { method: 'DELETE', path: '/me/essays/{essay}', group: 'Essays', title: 'Delete an essay', access: 'write', says: 'deleted, and the id and title of what went.', about: 'There is no way back.', params: { essay: ESSAY } },
	versions: { method: 'GET', path: '/me/essays/{essay}/versions', group: 'Essays', title: 'List earlier versions', access: 'read', gives: 'version', many: true, params: { essay: ESSAY } },
	version: { method: 'GET', path: '/me/essays/{essay}/versions/{version}', group: 'Essays', title: 'Read an earlier version', access: 'read', gives: 'version', says: 'With its content.', formats: ['md'], params: { essay: ESSAY, version: ID } },

	// ── Lists ────────────────────────────────────────────────────────────────
	lists: { method: 'GET', path: '/me/lists', group: 'Lists', title: 'List your lists', access: 'read', gives: 'list', many: true, formats: ['csv'], query: paged(100, 100) },
	createList: {
		method: 'POST', path: '/me/lists', group: 'Lists', title: 'Make a list', access: 'write', gives: 'list', says: 'With its books.',
		body: { title: { type: 'text', about: 'Up to 120 characters.', required: true }, ...LISTING },
		example: { title: 'Philosophy with a hammer', books: ['The Ego and Its Own', { book: 'Beyond Good and Evil', note: 'Start here.' }] }
	},
	list: { method: 'GET', path: '/me/lists/{list}', group: 'Lists', title: 'Read a list', access: 'read', gives: 'list', says: 'With its books.', params: { list: LIST } },
	updateList: {
		method: 'PATCH', path: '/me/lists/{list}', group: 'Lists', title: 'Change a list', access: 'write', gives: 'list', says: 'With its books.', about: 'Only the fields you send change.',
		params: { list: LIST }, body: { title: { type: 'text', about: 'Up to 120 characters.' }, ...LISTING }, example: { ranked: true }
	},
	deleteList: { method: 'DELETE', path: '/me/lists/{list}', group: 'Lists', title: 'Delete a list', access: 'write', says: 'deleted, and the id and title of what went.', params: { list: LIST } },
	addToList: { method: 'PUT', path: '/me/lists/{list}/books/{book}', group: 'Lists', title: 'Add a book to a list', access: 'write', gives: 'list', says: 'With its books.', params: { list: LIST, book: BOOK } },
	removeFromList: { method: 'DELETE', path: '/me/lists/{list}/books/{book}', group: 'Lists', title: 'Take a book off a list', access: 'write', gives: 'list', says: 'With its books.', params: { list: LIST, book: { ...BOOK, about: 'The title or the Open Library id.' } } },

	// ── Account ──────────────────────────────────────────────────────────────────
	me: { method: 'GET', path: '/me', group: 'Account', title: 'Your profile', access: 'read', gives: 'reader', says: 'With what only you can see.', about: 'Your profile, counts, goals, and how many notifications are waiting.' },
	updateMe: {
		method: 'PATCH', path: '/me', group: 'Account', title: 'Change your profile', access: 'write', says: 'Your bio, link and favorites, as they now are.',
		body: {
			bio: { type: 'text', about: 'Up to 300 characters.' },
			link: { type: 'text', about: 'A web address.' },
			favorites: { type: 'books', about: 'Up to four books.' }
		},
		example: { bio: 'Reads slowly.' }
	},
	stats: {
		method: 'GET', path: '/me/stats', group: 'Account', title: 'Your reading in numbers', access: 'read', gives: 'stats',
		about: 'Books, pages, ratings, months and authors, for a year or for good.',
		query: { year: { type: 'integer', about: 'Leave it out for all of them.', example: '2026' } }
	},
	year: {
		method: 'GET', path: '/me/year', group: 'Account', title: 'Your year', access: 'read', gives: 'year',
		about: 'Everything on your stats page: books, essays written and read, time spent, days, hours and people.',
		query: {
			year: { type: 'integer', about: 'Leave it out for all of them.', example: '2026' },
			zone: { type: 'text', about: 'Where a day begins and ends, like Europe/Vienna. UTC if left out.' }
		}
	},
	shareYear: {
		method: 'PUT', path: '/me/year/{year}/share', group: 'Account', title: 'Share a year', access: 'write', says: 'shared, which is true.',
		about: 'Anyone with the link can then see its slides. Messages and whom you talk to are left out.',
		params: { year: { type: 'integer', about: 'The year.', required: true, example: '2026' } },
		body: { zone: { type: 'text', about: 'Where a day begins and ends, like Europe/Vienna. UTC if left out.' } }, example: { zone: 'Europe/Vienna' }
	},
	unshareYear: { method: 'DELETE', path: '/me/year/{year}/share', group: 'Account', title: 'Stop sharing a year', access: 'write', says: 'shared, which is false.', params: { year: { type: 'integer', about: 'The year.', required: true, example: '2026' } } },
	goals: { method: 'GET', path: '/me/goals', group: 'Account', title: 'Your goals', access: 'read', says: 'How many books, by year.', about: 'How many books you mean to read, by year.' },
	setGoal: {
		method: 'PUT', path: '/me/goals/{year}', group: 'Account', title: 'Set a goal', access: 'write', says: 'All your goals, as they now are.',
		params: { year: { type: 'integer', about: 'This year or an earlier one.', required: true, example: '2026' } },
		body: { goal: { type: 'integer', about: '1 to 1,000 books.', required: true } }, example: { goal: 24 }
	},
	clearGoal: { method: 'DELETE', path: '/me/goals/{year}', group: 'Account', title: 'Remove a goal', access: 'write', says: 'The goals that are left.', params: { year: { type: 'integer', about: 'The year.', required: true, example: '2026' } } },
	changes: {
		method: 'GET', path: '/me/changes', group: 'Account', title: 'What changed since last time', access: 'read', says: 'A plain list of each, and next. hasMore says that it was too much for one answer: ask again at once, with that next.',
		about: 'Diary, essays, shelf, lists and notifications that changed. Keep the next it gives you and send it as since the next time. Deletions are not reported.',
		query: { since: { type: 'time', about: 'The next from your last call, or any date.', required: true, example: '2026-01-01' } }
	},
	export: { method: 'GET', path: '/me/export', group: 'Account', title: 'Export everything', access: 'read', says: 'A plain list of each kind of thing, essays with their content.', about: 'All you have made here, in one answer. As a zip: essays as markdown, diary and shelf as spreadsheets.', formats: ['zip'] },
	import: {
		method: 'POST', path: '/me/import', group: 'Account', title: 'Import books', access: 'write', says: 'How many went into the diary and onto the shelf, how many were skipped because you had them, and which could not be found, by their place in what you sent.',
		about: 'Up to 100 at a time. A book you already have is left alone, and none of it shows up in anybody’s feed as new.',
		body: { items: { type: 'objects', about: 'Each has a book and a status of read, reading or want, and may have rating, review, startDate, endDate, addedAt and reread.', required: true } },
		example: { items: [{ book: 'Ethics Spinoza', status: 'read', rating: 4, endDate: '2019-07-02' }, { book: 'Being and Time', status: 'want' }] }
	},

	// ── People ──────────────────────────────────────────────────────────────
	myFeed: { method: 'GET', path: '/me/feed', group: 'People', title: 'Your feed', access: 'read', says: 'A page of essays and entries. kind tells them apart.', query: { kind: FEED, ...paged(60, 20) } },
	notifications: { method: 'GET', path: '/me/notifications', group: 'People', title: 'Your notifications', access: 'read', gives: 'notification', many: true, query: paged(60, 30) },
	readNotifications: {
		method: 'POST', path: '/me/notifications/read', group: 'People', title: 'Mark notifications read', access: 'write', says: 'read, which is true.',
		body: { until: { type: 'time', about: 'Up to this moment. All of them if you leave it out.' } }
	},
	following: { method: 'GET', path: '/me/following', group: 'People', title: 'People you follow', access: 'read', gives: 'person', many: true, formats: ['csv'], query: paged(100, 50) },
	follow: { method: 'PUT', path: '/me/following/{username}', group: 'People', title: 'Follow somebody', access: 'write', says: 'Whether you follow them now, and how many do.', params: { username: READER } },
	unfollow: { method: 'DELETE', path: '/me/following/{username}', group: 'People', title: 'Unfollow', access: 'write', says: 'Whether you follow them now, and how many do.', params: { username: READER } },
	followers: { method: 'GET', path: '/me/followers', group: 'People', title: 'Your followers', access: 'read', gives: 'person', many: true, formats: ['csv'], query: paged(100, 50) },
	saved: { method: 'GET', path: '/me/saved', group: 'People', title: 'Essays you saved', access: 'read', gives: 'essay', many: true, formats: ['csv'], query: paged(60, 30) },
	save: { method: 'PUT', path: '/me/saved/{id}', group: 'People', title: 'Save an essay', access: 'write', says: 'saved, which is true.', params: { id: ID } },
	unsave: { method: 'DELETE', path: '/me/saved/{id}', group: 'People', title: 'Remove a saved essay', access: 'write', says: 'saved, which is false.', params: { id: ID } },
	blocks: { method: 'GET', path: '/me/blocks', group: 'People', title: 'People you blocked', access: 'read', gives: 'person', many: true },
	block: { method: 'PUT', path: '/me/blocks/{username}', group: 'People', title: 'Block somebody', access: 'write', says: 'blocked, which is true.', params: { username: READER } },
	unblock: { method: 'DELETE', path: '/me/blocks/{username}', group: 'People', title: 'Unblock', access: 'write', says: 'blocked, which is false.', params: { username: READER } },
	like: { method: 'PUT', path: '/{kind}/{id}/like', group: 'People', title: 'Like something', access: 'write', says: 'liked, and how many likes there are.', params: { kind: KIND, id: ID } },
	unlike: { method: 'DELETE', path: '/{kind}/{id}/like', group: 'People', title: 'Remove a like', access: 'write', says: 'liked, and how many likes there are.', params: { kind: KIND, id: ID } },
	comments: { method: 'GET', path: '/{kind}/{id}/comments', group: 'People', title: 'Read the comments', access: 'public', gives: 'comment', many: true, says: 'Beside them how many likes there are, and whether you may comment.', params: { kind: KIND, id: ID } },
	comment: {
		method: 'POST', path: '/{kind}/{id}/comments', group: 'People', title: 'Leave a comment', access: 'write', gives: 'comment', params: { kind: KIND, id: ID },
		body: { body: { type: 'text', about: 'Up to 2,000 characters.', required: true }, parentId: { type: 'id', about: 'The comment you are answering.' } },
		example: { body: 'I read this twice.' }
	},
	deleteComment: { method: 'DELETE', path: '/comments/{id}', group: 'People', title: 'Delete a comment', access: 'write', says: 'deleted, and the id.', about: 'Yours, or any on something you wrote.', params: { id: ID } },

	// ── Public ─────────────────────────────────────────────────────────────
	user: { method: 'GET', path: '/users/{username}', group: 'Public', title: 'A reader’s profile', access: 'public', gives: 'reader', params: { username: USERNAME } },
	userYear: { method: 'GET', path: '/users/{username}/year/{year}', group: 'Public', title: 'A year that a reader shares', access: 'public', gives: 'year', params: { username: USERNAME, year: { type: 'integer', about: 'The year.', required: true, example: '2026' } } },
	userEssays: { method: 'GET', path: '/users/{username}/essays', group: 'Public', title: 'A reader’s essays', access: 'public', gives: 'essay', many: true, formats: ['csv'], params: { username: USERNAME }, query: paged(100, 50) },
	userEssay: { method: 'GET', path: '/users/{username}/essays/{slug}', group: 'Public', title: 'One essay, in full', access: 'public', gives: 'essay', says: 'With its content.', formats: ['md'], params: { username: USERNAME, slug: { ...ESSAY, about: 'The last part of its address.', example: 'on-the-limits-of-language' } } },
	userDiary: { method: 'GET', path: '/users/{username}/diary', group: 'Public', title: 'A reader’s diary', access: 'public', gives: 'entry', many: true, formats: ['csv'], params: { username: USERNAME }, query: paged(200, 60) },
	userEntry: { method: 'GET', path: '/users/{username}/diary/{book}', group: 'Public', title: 'A reader’s review of a book', access: 'public', gives: 'entry', params: { username: USERNAME, book: BOOK } },
	userLists: { method: 'GET', path: '/users/{username}/lists', group: 'Public', title: 'A reader’s lists', access: 'public', gives: 'list', many: true, formats: ['csv'], params: { username: USERNAME }, query: paged(100, 100) },
	userList: { method: 'GET', path: '/users/{username}/lists/{list}', group: 'Public', title: 'One list, with its books', access: 'public', gives: 'list', says: 'With its books.', params: { username: USERNAME, list: { ...LIST, about: 'The last part of its address.' } } },
	userFollowers: { method: 'GET', path: '/users/{username}/followers', group: 'Public', title: 'Who follows a reader', access: 'public', gives: 'person', many: true, params: { username: USERNAME }, query: paged(100, 50) },
	userFollowing: { method: 'GET', path: '/users/{username}/following', group: 'Public', title: 'Whom a reader follows', access: 'public', gives: 'person', many: true, params: { username: USERNAME }, query: paged(100, 50) },
	books: {
		method: 'GET', path: '/books', group: 'Public', title: 'Find a book', access: 'public', gives: 'book', many: true, says: 'Its pages are numbered, so there is a page in place of a cursor.',
		about: 'Without q, what readers here have picked up lately.',
		query: {
			q: { type: 'text', about: 'A title, an author, an ISBN, or some of each.', example: 'dune' },
			sort: { type: 'text', about: 'Best match first, unless you choose.', values: ['popular', 'new', 'old'] },
			page: { type: 'integer', about: '24 to a page.' }
		}
	},
	book: { method: 'GET', path: '/books/{book}', group: 'Public', title: 'About a book', access: 'public', gives: 'book', about: 'What it is, and what readers here gave it.', params: { book: BOOK } },
	reviews: { method: 'GET', path: '/books/{book}/reviews', group: 'Public', title: 'Reviews of a book', access: 'public', gives: 'entry', many: true, params: { book: BOOK } },
	feed: { method: 'GET', path: '/feed', group: 'Public', title: 'The public feed', access: 'public', says: 'A page of essays and entries. kind tells them apart.', about: 'Everything published here, newest first.', query: { kind: FEED, ...paged(60, 20) } },
	recentLists: { method: 'GET', path: '/lists', group: 'Public', title: 'New lists', access: 'public', gives: 'list', many: true, query: { limit: { type: 'integer', about: 'How many, up to 30. Usually 6.' } } },
	tags: { method: 'GET', path: '/tags', group: 'Public', title: 'Tags in use', access: 'public', says: 'Each tag, and how many essays have it.', query: { limit: { type: 'integer', about: 'How many, up to 50. Usually 12.' } } },
	tag: { method: 'GET', path: '/tags/{tag}', group: 'Public', title: 'Essays with a tag', access: 'public', gives: 'essay', many: true, params: { tag: { type: 'text', about: 'The tag.', required: true, example: 'philosophy' } }, query: paged(60, 20) },
	search: {
		method: 'GET', path: '/search', group: 'Public', title: 'Search what people wrote', access: 'public', says: 'A list of essays, entries or people, best match first.',
		query: {
			q: { type: 'text', about: 'What to look for.', required: true, example: 'language' },
			in: { type: 'text', about: 'Usually essays.', values: ['essays', 'reviews', 'readers'] },
			limit: { type: 'integer', about: 'How many, up to 60. Usually 20.' }
		}
	},

	// ── Batch ──────────────────────────────────────────────────────────────
	batch: {
		method: 'POST', path: '/batch', group: 'Batch', title: 'Send up to 20 requests as one', access: 'public', says: 'results: the status and body of each, in the order you sent them.',
		about: 'They run in order, and each gets its own status. One that fails does not stop the rest.',
		body: { requests: { type: 'objects', about: 'Each has a path, and a method and body if it needs them.', required: true } },
		example: { requests: [{ path: '/me/stats?year=2026' }, { method: 'POST', path: '/me/shelf', body: { book: 'Being and Time' } }] }
	}
} as const satisfies Record<string, Endpoint>;

export type EndpointId = keyof typeof table;
export const ENDPOINTS: Record<EndpointId, Endpoint> = table;

export const API_BASE = '/api/v1';
export const KEY_PREFIX = 'trt_';

/** An address that works as it stands, for examples. `instead` has values to use in place of those in the table. */
export function exampleUrl(origin: string, e: Endpoint, instead: Record<string, string> = {}): string {
	const path = e.path.replace(/\{(\w+)\}/g, (_, name) => encodeURIComponent(instead[name] ?? e.params?.[name]?.example ?? name));
	const query = Object.entries(e.query ?? {}).filter(([, f]) => f.example).map(([name, f]) => `${name}=${encodeURIComponent(f.example!)}`);
	return `${origin}${API_BASE}${path}${query.length ? `?${query.join('&')}` : ''}`;
}

export type Language = 'curl' | 'JavaScript' | 'Python';
export const LANGUAGES: Language[] = ['curl', 'JavaScript', 'Python'];

/** A value as it is written in a language, on one line if it is short. */
function literal(value: unknown, as: Language, pad: string): string {
	if (value === null) return as === 'Python' ? 'None' : 'null';
	if (typeof value === 'boolean') return as === 'Python' ? (value ? 'True' : 'False') : String(value);
	if (typeof value === 'string' && as === 'JavaScript') return `'${value.replaceAll('\\', '\\\\').replaceAll("'", "\\'").replaceAll('\n', '\\n')}'`;
	if (typeof value !== 'object') return JSON.stringify(value);
	const deeper = pad + (as === 'Python' ? '    ' : '  ');
	const list = Array.isArray(value);
	const name = (key: string) => (as === 'JavaScript' && /^[a-z_$][\w$]*$/i.test(key) ? key : JSON.stringify(key));
	const parts = list ? value.map((v) => literal(v, as, deeper)) : Object.entries(value).map(([k, v]) => `${name(k)}: ${literal(v, as, deeper)}`);
	const [open, close] = list ? '[]' : '{}';
	const room = !list && as === 'JavaScript' ? ' ' : '';
	const line = `${open}${room}${parts.join(', ')}${room}${close}`;
	return pad.length + line.length < 58 && !line.includes('\n') ? line : `${open}\n${deeper}${parts.join(`,\n${deeper}`)}\n${pad}${close}`;
}

/** The same call in three languages. `key` is null for what needs none. */
export function sample(language: Language, e: Pick<Endpoint, 'method' | 'example'>, url: string, key: string | null): string {
	const body = e.example;
	const verb = e.method;
	if (language === 'curl') {
		const lines = [`curl ${verb === 'GET' || (verb === 'POST' && body) ? '' : `-X ${verb} `}"${url}"`];
		if (key) lines.push(`-H "Authorization: Bearer ${key}"`);
		if (body) lines.push(`-d '${literal(body, language, '  ').replaceAll("'", "'\\''")}'`);
		return lines.join(' \\\n  ');
	}
	if (language === 'JavaScript') {
		const options = [
			...(verb === 'GET' ? [] : [`  method: '${verb}'`]),
			...(key ? [`  headers: { Authorization: 'Bearer ${key}' }`] : []),
			...(body ? [`  body: JSON.stringify(${literal(body, language, '  ')})`] : [])
		];
		return `const response = await fetch('${url}'${options.length ? `, {\n${options.join(',\n')}\n}` : ''});\nconst data = await response.json();\nconsole.log(data);`;
	}
	const args = [`    "${url}"`, ...(key ? [`    headers={"Authorization": "Bearer ${key}"}`] : []), ...(body ? [`    json=${literal(body, language, '    ')}`] : [])];
	return `import requests\n\ndata = requests.${verb.toLowerCase()}(\n${args.join(',\n')}\n).json()\nprint(data)`;
}
