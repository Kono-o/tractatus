import type { Group } from './v1';

/**
 * What the API answers with. The tables at /developers and the schemas in the OpenAPI document come
 * from here, and so does the order of the fields in an answer. tests/api-answers.test.ts holds
 * every field against what is really sent.
 */

type Plain = 'text' | 'number' | 'boolean' | 'date' | 'time' | 'id' | 'link' | 'words' | 'numbers' | 'object' | 'objects';
/** A question mark means that it can be null. */
export type Kind = Plain | `${Plain}?`;
/** What it is, what it means, and which thing it holds when that is a thing of its own. */
export type Property = readonly [kind: Kind, about: string, of?: ThingId];

export interface Thing {
	name: string;
	many: string;
	/** The page that explains it. */
	part: Group;
	about: string;
	fields: Record<string, Property>;
}

export type ThingId = 'entry' | 'shelved' | 'essay' | 'version' | 'list' | 'listed' | 'reader' | 'stats' | 'person' | 'comment' | 'notification' | 'book' | 'opinion' | 'year' | 'yearBooks' | 'yearEssays' | 'yearReading' | 'yearTime' | 'yearDays' | 'yearPeople';

const URL: Property = ['link', 'Its page on Tractatus.'];
const COVER: Property = ['link?', 'A picture of the cover, from Open Library.'];
const BOOK_ID: Property = ['text', 'Its id at Open Library, like OL893414W. The surest way to name a book.'];
const AUTHOR: Property = ['text?', 'Who wrote it.'];

export const THINGS: Record<ThingId, Thing> = {
	entry: {
		name: 'entry', many: 'entries', part: 'Diary',
		about: 'One book in a diary. Every book has at most one, and rereading it changes that one.',
		fields: {
			id: ['id', 'Stays the same whatever else changes.'],
			kind: ['text', 'log. Only in a feed, where essays are essay.'],
			title: ['text', 'The book.'],
			bookAuthor: AUTHOR,
			bookId: BOOK_ID,
			rating: ['number?', 'Half a star to five.'],
			liked: ['boolean?', 'The heart. null if nothing was said about it.'],
			review: ['text?', 'Markdown. In a list of many it can be cut short.'],
			spoilers: ['boolean', 'Whether the review gives something away.'],
			reread: ['boolean', 'Whether it had been read before.'],
			startDate: ['date?', 'The day it was opened.'],
			endDate: ['date?', 'The day it was finished. null while it is being read.'],
			page: ['number?', 'Where the reader is, in a book under way.'],
			pageCount: ['number?', 'How long their copy is.'],
			coverUrl: COVER,
			url: URL,
			likeCount: ['number', 'Likes on the review.'],
			commentCount: ['number', 'Comments on it.'],
			author: ['object', 'Whose diary it is in. Left out of your own.', 'person'],
			createdAt: ['time', 'When it was logged.'],
			updatedAt: ['time', 'When it last changed.'],
			offShelf: ['object?', 'Only when you save one: the book, if this took it off your shelf.', 'shelved']
		}
	},
	shelved: {
		name: 'book on a shelf', many: 'books on your shelf', part: 'Shelf',
		about: 'A book you mean to read.',
		fields: {
			id: ['id', 'Of its place on the shelf, not of the book.'],
			title: ['text', 'The book.'],
			bookAuthor: AUTHOR,
			bookId: BOOK_ID,
			firstPublishYear: ['number?', 'When it first came out.'],
			coverI: ['number?', 'The number of its cover at Open Library.'],
			coverUrl: COVER,
			addedAt: ['time', 'When you put it there.'],
			url: URL
		}
	},
	essay: {
		name: 'essay', many: 'essays', part: 'Essays',
		about: 'Lists leave out the text; one essay by itself has it.',
		fields: {
			id: ['id', 'Stays the same when the title or the address changes.'],
			kind: ['text', 'essay. Only in a feed, where diary entries are log.'],
			title: ['text', 'Empty if a draft has none yet.'],
			slug: ['text', 'The last part of its address. A draft gets its real one when it is published.'],
			summary: ['text', 'What you wrote to stand for it, or nothing.'],
			excerpt: ['text', 'The summary, or else the opening without its markdown.'],
			lead: ['text', 'The first paragraphs, with their markdown. Only in a feed.'],
			content: ['text', 'All of it, as markdown.'],
			tags: ['words', 'Up to five.'],
			cover: ['object?', 'The picture above it: its url, and x and y, in percent, for the part to keep when it is cropped.'],
			isPublic: ['boolean', 'Published, or a draft.'],
			wordCount: ['number', 'How long it is.'],
			likeCount: ['number', 'How many people liked it.'],
			commentCount: ['number', 'How many comments it has.'],
			author: ['object', 'Who wrote it. Left out of your own.', 'person'],
			url: ['link', 'Its page, or for a draft, where you edit it.'],
			rev: ['number', 'Goes up with every save. Send it back with a change and you cannot overwrite a newer text.'],
			rank: ['number', 'How well it fits the words. Only in a search.'],
			publishedAt: ['time?', 'When it first went out.'],
			createdAt: ['time', 'When it was begun.'],
			updatedAt: ['time', 'When it last changed.']
		}
	},
	version: {
		name: 'version', many: 'versions', part: 'Essays',
		about: 'What an essay was before a change.',
		fields: {
			id: ['id', 'Of the version, not the essay.'],
			title: ['text', 'The title at the time.'],
			content: ['text', 'The text at the time. Not in the list of them.'],
			wordCount: ['number', 'How long it was.'],
			wasPublic: ['boolean', 'Whether people could read it.'],
			savedAt: ['time', 'When it was last the current one.']
		}
	},
	list: {
		name: 'list', many: 'lists', part: 'Lists',
		about: 'Books somebody put together. In a list of lists each has a preview, and by itself it has all its books.',
		fields: {
			id: ['id', 'Stays the same when the title changes.'],
			title: ['text', 'What it is called.'],
			slug: ['text', 'The last part of its address.'],
			description: ['text', 'A few words about it, or nothing.'],
			ranked: ['boolean', 'Whether the order means something.'],
			isPublic: ['boolean', 'Whether others can see it.'],
			bookCount: ['number', 'How many books are in it.'],
			books: ['objects', 'All of them, in order. Only in a list by itself.', 'listed'],
			preview: ['objects', 'The title and coverUrl of the first few.'],
			author: ['object', 'Whose it is.', 'person'],
			url: URL,
			createdAt: ['time', 'When it was made. Only in a list by itself.'],
			updatedAt: ['time', 'When it last changed.']
		}
	},
	listed: {
		name: 'book in a list', many: 'books in a list', part: 'Lists',
		about: 'Favorites look like this too, without the note.',
		fields: {
			title: ['text', 'The book.'],
			bookAuthor: AUTHOR,
			bookId: BOOK_ID,
			note: ['text', 'What was written beside it, or nothing.'],
			coverUrl: COVER,
			url: URL
		}
	},
	reader: {
		name: 'profile', many: 'profiles', part: 'Account',
		about: 'A reader, as their page shows them. Your own has a little more.',
		fields: {
			userId: ['id', 'Stays the same when they change their name.'],
			username: ['text', 'Without the @.'],
			bio: ['text', 'What they say about themselves, or nothing.'],
			link: ['link?', 'Their own site.'],
			url: URL,
			avatarUrl: ['link?', 'Their picture. null if it is the painted one everybody starts with.'],
			avatarSeed: ['text?', 'What the painted one is made from.'],
			favorites: ['objects', 'Up to four books.', 'listed'],
			essayCount: ['number', 'What they published.'],
			logCount: ['number', 'Books in their diary.'],
			shelfCount: ['number', 'Books they want to read. Which ones is their business.'],
			listCount: ['number', 'Lists they made.'],
			finishedThisYear: ['number', 'Books finished since January.'],
			goal: ['number?', 'How many they mean to finish this year.'],
			averageRating: ['number?', 'Of all the stars they gave.'],
			ratings: ['number', 'How many books they gave stars.'],
			distribution: ['numbers', 'How many books got ½, 1, 1½ and so on up to 5 stars.'],
			followerCount: ['number', 'Who follows them.'],
			followingCount: ['number', 'Whom they follow.'],
			joinedAt: ['time?', 'When they came.'],
			draftCount: ['number', 'Your unpublished essays. Only you get this.'],
			goals: ['object', 'Your goals by year, like {"2026": 24}. Only you get this.'],
			unread: ['number', 'Notifications you have not seen. Only you get this.']
		}
	},
	stats: {
		name: 'year in numbers', many: 'years in numbers', part: 'Account',
		about: 'For the year you asked about, or for all of them.',
		fields: {
			year: ['number?', 'The year, or null for all.'],
			finished: ['number', 'Books read to the end.'],
			goal: ['number?', 'How many you meant to read.'],
			reading: ['number', 'Books you are in the middle of now.'],
			pages: ['number', 'Pages in the finished ones that say how long they are.'],
			rereads: ['number', 'Read before.'],
			liked: ['number', 'With a heart.'],
			reviews: ['number', 'With something written about them.'],
			averageRating: ['number?', 'Of the stars you gave.'],
			ratings: ['object', 'How many books got each number of stars, by the number.'],
			months: ['numbers', 'Books finished in each month, from January.'],
			years: ['object', 'Books finished in each year, by the year.'],
			topAuthors: ['objects', 'The author and how many books, for those you read most.'],
			essays: ['number', 'What you published.'],
			wordsPublished: ['number', 'The words in them.']
		}
	},
	year: {
		name: 'year', many: 'years', part: 'Account',
		about: 'What a reader did in a year, or in all of them. A year that somebody else shares looks the same.',
		fields: {
			year: ['number?', 'The year, or null for all.'],
			reader: ['object', 'Whose it is.', 'person'],
			shared: ['boolean', 'Whether anyone with the link can see it.'],
			url: ['link', 'Its slides. Only when it is shared.'],
			books: ['object', 'Books finished.', 'yearBooks'],
			essays: ['object', 'Essays published.', 'yearEssays'],
			reading: ['object', 'Essays by others, read to the end.', 'yearReading'],
			time: ['object', 'How long.', 'yearTime'],
			days: ['object', 'When.', 'yearDays'],
			people: ['object', 'Likes, comments and follows.', 'yearPeople'],
			philosopher: ['object?', 'Whom they read like: name, kind, because and fact. null if there is too little to go by.'],
			years: ['numbers', 'Every year there is something about, the latest first.']
		}
	},
	yearBooks: {
		name: 'books of a year', many: 'books of years', part: 'Account',
		about: 'A book here has its bookId, title, bookAuthor, coverUrl, rating, liked, pageCount, endDate and url.',
		fields: {
			finished: ['number', 'Read to the end.'],
			pages: ['number', 'In those that say how long they are.'],
			authors: ['number', 'How many different ones.'],
			averageRating: ['number?', 'Of the stars given.'],
			ratings: ['numbers', 'How many books got ½, 1, 1½ and so on up to 5 stars.'],
			months: ['numbers', 'Finished in each month, from January.'],
			reviews: ['number', 'With something written about them.'],
			liked: ['number', 'With a heart.'],
			rereads: ['number', 'Read before.'],
			goal: ['number?', 'How many were meant to be read.'],
			before: ['number?', 'Finished in the year before.'],
			topAuthors: ['objects', 'Those read most: author, books, and covers, which are the books.'],
			best: ['objects', 'The books they liked best.'],
			first: ['object?', 'The first one finished.'],
			longest: ['object?', 'The one with the most pages.'],
			shortest: ['object?', 'The one with the fewest.'],
			quickest: ['object?', 'The one read in the fewest days, with the days.'],
			all: ['objects', 'The last sixty.']
		}
	},
	yearEssays: {
		name: 'essays of a year', many: 'essays of years', part: 'Account',
		about: 'What was published.',
		fields: {
			published: ['number', 'How many.'],
			words: ['number', 'In all of them.'],
			likes: ['number', 'They got.'],
			comments: ['number', 'They got.'],
			readers: ['number', 'How many people read them. Not who.'],
			readFor: ['number', 'Minutes that others spent on them.'],
			tags: ['words', 'The topics used most.'],
			longest: ['object?', 'The one with the most words.'],
			loved: ['object?', 'The one that was liked most.']
		}
	},
	yearReading: {
		name: 'essays read', many: 'essays read', part: 'Account',
		about: 'Counted only while Count time is on in the settings.',
		fields: {
			essays: ['number', 'How many.'],
			words: ['number', 'In all of them.'],
			writers: ['number', 'How many people wrote them.'],
			writer: ['object?', 'Whom they read most, and how many essays.'],
			tags: ['words', 'The topics read most.']
		}
	},
	yearTime: {
		name: 'time', many: 'times', part: 'Account',
		about: 'In minutes.',
		fields: {
			books: ['number', 'Estimated from their pages.'],
			essays: ['number', 'Spent reading essays here.'],
			writing: ['number', 'Spent in the editor.'],
			since: ['date?', 'The day counting began.']
		}
	},
	yearDays: {
		name: 'days', many: 'days', part: 'Account',
		about: 'A day counts when a book was logged, or something written, liked or read.',
		fields: {
			active: ['number', 'How many there were.'],
			streak: ['object?', 'The most in a row: days, from and to.'],
			busiest: ['object?', 'The fullest: day, and how many things.'],
			calendar: ['object?', 'How many things on each day, by the date. Only for one year.'],
			hours: ['numbers', 'How many things in each hour, from midnight.'],
			weekdays: ['numbers', 'How many things on each weekday, from Monday.']
		}
	},
	yearPeople: {
		name: 'people of a year', many: 'people of years', part: 'Account',
		about: 'What went back and forth.',
		fields: {
			likesGiven: ['number', 'To others.'],
			comments: ['number', 'Written.'],
			heard: ['number', 'Likes and comments that others gave them.'],
			followers: ['number', 'New ones.'],
			following: ['number', 'People they began to follow.'],
			messages: ['number', 'Sent. Only you get this.'],
			closest: ['object?', 'Whom you talked with most, and how often. Only you get this.']
		}
	},
	person: {
		name: 'person', many: 'people', part: 'People',
		about: 'Whoever did or made something, in short. The profile has the rest.',
		fields: {
			id: ['id', 'The same as userId. Only in lists of followers.'],
			userId: ['id', 'Stays the same when they change their name.'],
			username: ['text', 'Without the @.'],
			bio: ['text', 'Only in lists of followers.'],
			avatarUrl: ['link?', 'Their picture, if they have one of their own.'],
			avatarSeed: ['text?', 'What the painted one is made from.'],
			url: ['link', 'Their page. Only in lists of people.']
		}
	},
	comment: {
		name: 'comment', many: 'comments', part: 'People',
		about: 'On an essay or a review. What its author pinned comes first, then the oldest.',
		fields: {
			id: ['id', 'For answering or deleting it.'],
			body: ['text?', 'What it says. null if it was deleted and only the answers are left.'],
			author: ['object?', 'Who said it.', 'person'],
			refs: ['objects', 'Books, essays, reviews, lists, comments, readers and links it points at. Each has a kind, and a quote if it is about one passage.'],
			parentId: ['id?', 'The comment it answers.'],
			likeCount: ['number', 'How many like it.'],
			liked: ['boolean', 'Whether you do.'],
			hearted: ['boolean', 'Whether the author of the essay or review does.'],
			pinned: ['boolean', 'Whether they pinned it.'],
			createdAt: ['time', 'When.']
		}
	},
	notification: {
		name: 'notification', many: 'notifications', part: 'People',
		about: 'Something that happened to you or to what you made.',
		fields: {
			id: ['id', 'Its own.'],
			kind: ['text', 'follow, like, comment, reply, publish, mention, cite, comment_like, pin or year.'],
			actor: ['object', 'Who did it. For a year, you.', 'person'],
			title: ['text?', 'The essay, book or year it is about.'],
			slug: ['text?', 'Of the essay, if it is about one.'],
			bookId: ['text?', 'Of the book, if it is about a review.'],
			owner: ['text?', 'The username of whoever wrote that essay or review.'],
			body: ['text?', 'The comment, if it is one.'],
			commentId: ['id?', 'Of that comment.'],
			read: ['boolean', 'Whether you have seen it.'],
			url: ['link', 'The page it is about, if there is one.'],
			createdAt: ['time', 'When.']
		}
	},
	book: {
		name: 'book', many: 'books', part: 'Public',
		about: 'From Open Library, a public catalogue. A search gives the first few of these, and a book by itself all of them.',
		fields: {
			bookId: BOOK_ID,
			title: ['text', 'In English where there is an English edition.'],
			originalTitle: ['text?', 'What it was called first, if that is something else.'],
			bookAuthor: AUTHOR,
			authorId: ['text?', 'Their id at Open Library.'],
			year: ['number?', 'When it first came out.'],
			pages: ['number?', 'How long most copies are.'],
			editions: ['number?', 'How many there have been.'],
			subjects: ['words', 'What it is about, in a few words each.'],
			description: ['text?', 'What it is about, in more.'],
			coverI: ['number?', 'The number of its cover at Open Library.'],
			coverUrl: COVER,
			readers: ['object', 'What readers here made of it.', 'opinion'],
			url: URL
		}
	},
	opinion: {
		name: 'opinion', many: 'opinions', part: 'Public',
		about: 'What everybody on Tractatus together thinks of a book.',
		fields: {
			average: ['number?', 'Of all the stars it got.'],
			ratings: ['number', 'How many gave it stars.'],
			distribution: ['numbers', 'How many gave ½, 1, 1½ and so on up to 5.'],
			reading: ['number', 'How many are in the middle of it.'],
			onShelves: ['number', 'How many want to read it.']
		}
	}
};

/** "an entry", "a list". */
export const one = ({ name }: Thing): string => `${/^[aeiou]/.test(name) ? 'an' : 'a'} ${name}`;
