import type { Db } from '../../tests/support/db.ts';

/**
 * Who and what is in the README's pictures: four invented readers, public domain paintings, and
 * books that need no introduction. Used in place of the mock's own data when MOCK_WORLD names this file.
 */
const painting = (path: string) => `https://upload.wikimedia.org/wikipedia/commons/thumb/${path}`;
const PAINTINGS = {
	harbour: painting('5/59/Monet_-_Impression%2C_Sunrise.jpg/1280px-Monet_-_Impression%2C_Sunrise.jpg'),
	castle: painting('5/51/Jmw_turner%2C_norham_castle%2C_alba%2C_1845_ca.jpg/1280px-Jmw_turner%2C_norham_castle%2C_alba%2C_1845_ca.jpg'),
	wave: painting('a/a5/Tsunami_by_hokusai_19th_century.jpg/1280px-Tsunami_by_hokusai_19th_century.jpg'),
	blossom: painting('6/68/Vincent_van_Gogh_-_Almond_blossom_-_Google_Art_Project.jpg/1280px-Vincent_van_Gogh_-_Almond_blossom_-_Google_Art_Project.jpg')
};

const BOOKS = {
	waves: ['OL39316W', 'The Waves', 'Virginia Woolf', 1931],
	middlemarch: ['OL20867W', 'Middlemarch', 'George Eliot', 1871],
	whale: ['OL102749W', 'Moby Dick', 'Herman Melville', 1851],
	frankenstein: ['OL450063W', 'Frankenstein', 'Mary Shelley', 1818],
	walden: ['OL55649W', 'Walden', 'Henry David Thoreau', 1854],
	darkness: ['OL59800W', 'The Left Hand of Darkness', 'Ursula K. Le Guin', 1969],
	austerlitz: ['OL46615W', 'Austerlitz', 'W. G. Sebald', 2001],
	dalloway: ['OL39349W', 'Mrs. Dalloway', 'Virginia Woolf', 1925],
	fire: ['OL627081W', 'Pale Fire', 'Vladimir Nabokov', 1962],
	stoner: ['OL3511459W', 'Stoner', 'John Williams', 1965],
	pride: ['OL66554W', 'Pride and Prejudice', 'Jane Austen', 1813],
	animals: ['OL1168007W', 'Animal Farm', 'George Orwell', 1945]
} as const;
type Book = keyof typeof BOOKS;

const ESSAYS: { by: string; on: string; title: string; tags: string[]; cover?: keyof typeof PAINTINGS; text: string }[] = [
	{
		by: 'ines', on: '2026-12-24', title: 'On reading slowly', tags: ['reading', 'attention'], cover: 'harbour',
		text: `For a year I read as if somebody were counting. Then I gave a whole winter to one long novel, ten pages a night, and found that I remembered all of it.

> The slowness was not the price of the book. It was the book.

A page read quickly tells you what happens. The same page read slowly tells you ==what it is like==, which is the only thing a novel knows that a summary does not.[^1]

## Ten pages

Ten pages is about twenty minutes. It is short enough to keep on a bad day and long enough to forget the day by the end of it.

- Read where you cannot reach the phone
- Stop in the middle of a scene, never at the end of one
- Write down one sentence, even a dull one

> [!tip] For the first week
> Choose a book you have read before. There is nothing to find out, so there is no reason to hurry.

## What stays

I kept a list of the sentences. Most of them mean nothing now. A few I could say to you from memory, and I never tried to learn them.

[^1]: It is also the only thing a friend can tell you about a book that makes you want to read it.`
	},
	{
		by: 'wren', on: '2026-12-22', title: 'A lighthouse at the end of the sentence', tags: ['woolf', 'craft'], cover: 'castle',
		text: `Woolf builds a sentence the way weather builds. Nothing seems to be happening, and then you notice that the light has changed and that it changed some time ago.

Try to find the turn. You will go back three lines, then five, and it will not be there, because she did not put it anywhere. She put it everywhere, a little at a time, and let the full stop do the rest.

I have spent a month copying her paragraphs out by hand. I can report that my wrist hurts and that I now distrust the semicolon rather less.`
	},
	{
		by: 'tobias', on: '2026-12-19', title: 'A short defence of footnotes', tags: ['craft'],
		text: `A footnote is the only honest place in an essay.[^1] Up here the writer is certain. Down there the writer admits to having looked it up, to having changed their mind, and to knowing a much better story that would not fit.

Take away the notes and you do not get a cleaner page. You get a page that is hiding something.[^2]

[^1]: This is not strictly true, which is why it is up there.
[^2]: The better story involves a goat.`
	},
	{
		by: 'odile', on: '2026-12-15', title: 'What the tide keeps', tags: ['sea', 'memory'], cover: 'wave',
		text: `My grandmother kept a book of tide tables by the telephone and read it for pleasure. High water, low water, a column for each. She said it was the only book in the house that had never been wrong.

When she died we found that she had written in it. Not much: a name beside a date, the word *swam*, the word *didn't*. Sixty years of it. It is the best diary I have ever read, and there is not a sentence in it.`
	},
	{
		by: 'wren', on: '2026-12-11', title: 'Letters to a borrowed book', tags: ['reading'], cover: 'blossom',
		text: `To whoever had this before me: you underlined the wrong things. You underlined the wisdom. On page 212 there is a sentence about a wet dog that is worth all of it, and you went straight past.

I have marked it for the next person, in pencil, so that they may disagree.`
	}
];

const DIARY: [string, Book, string, number, string?][] = [
	['ines', 'middlemarch', '2026-12-20', 5, 'Eight hundred pages about a small town, and by the end you would defend every one of its fools. The last sentence is the kindest in English.'],
	['ines', 'waves', '2026-11-28', 4.5, 'Six voices and not one of them says a thing the way a person would. I believed all of them.'],
	['ines', 'stoner', '2026-11-02', 4.5, 'Nothing happens to him, and it is devastating.'],
	['ines', 'frankenstein', '2026-10-17', 4],
	['ines', 'austerlitz', '2026-09-06', 5],
	['ines', 'darkness', '2026-08-14', 4.5, 'The crossing of the ice is the best walk in fiction.'],
	['ines', 'dalloway', '2026-07-03', 4],
	['ines', 'pride', '2026-05-22', 5],
	['ines', 'animals', '2026-04-09', 3.5],
	['ines', 'walden', '2026-02-18', 3, 'He went home for lunch. It does not matter.'],
	['wren', 'middlemarch', '2026-12-12', 4.5, 'I put this off for eleven years because of its size. Do not do that. It is a comedy, and nobody told me.'],
	['wren', 'waves', '2026-12-05', 5, 'Read it aloud. It was never meant to sit still on a page.'],
	['wren', 'fire', '2026-10-30', 4.5],
	['tobias', 'fire', '2026-12-17', 5, 'A novel made of footnotes. I have never felt so understood.'],
	['tobias', 'middlemarch', '2026-09-20', 4, 'Casaubon is a warning, and I have taken it personally.'],
	['tobias', 'waves', '2026-08-03', 4, 'I understood it on the second reading, which was also when I began to like it.'],
	['odile', 'waves', '2026-11-14', 5, 'The passages between the chapters are the best writing about the sea I know, and I grew up beside it.'],
	['odile', 'whale', '2026-12-09', 4.5, 'The chapters about rope are the good ones.'],
	['odile', 'middlemarch', '2026-06-11', 5]
];

export default async function world(db: Db, person: (name: string) => Promise<string>) {
	const ids: Record<string, string> = {};
	// Each with the word their avatar is mixed from, so that they look the same every time.
	for (const [name, seed] of [['ines', 'harbour'], ['wren', 'tide'], ['tobias', 'octavo'], ['odile', 'ledger']]) {
		ids[name] = await person(name);
		await db.pg.query(`update usernames set avatar_seed = $2 where user_id = $1`, [ids[name], seed]);
	}

	const essays: Record<string, string> = {};
	for (const { by, on, title, tags, cover, text } of ESSAYS) {
		const { id } = await db.rpc(ids[by], 'save_essay', { p_id: null, p_title: title, p_content: text, p_is_public: true, p_expected_rev: null, p_client_id: crypto.randomUUID() });
		essays[title] = id;
		await db.rpc(ids[by], 'save_essay_details', { p_id: id, p_tags: tags, p_summary: '' });
		if (cover) await db.rpc(ids[by], 'save_essay_cover', { p_id: id, p_cover: JSON.stringify({ url: PAINTINGS[cover], x: 50, y: 50 }) });
		await db.pg.query(`update essays set published_at = $2, created_at = $2, updated_at = $2 where id = $1`, [id, `${on}T09:00:00Z`]);
	}

	const log = async (who: string, key: Book, extra: object) => {
		const [id, title, author] = BOOKS[key];
		await db.rpc(ids[who], 'save_reading_log', {
			p_id: null, p_book_id: id, p_title: title, p_author: author, p_cover_url: null, p_rating: null, p_liked: null, p_reread: false, p_review: '', p_start_date: null, p_end_date: null, ...extra
		});
	};
	for (const [who, key, on, rating, review = ''] of DIARY) await log(who, key, { p_rating: rating, p_liked: rating > 4 || null, p_review: review, p_end_date: on });
	await log('ines', 'whale', { p_start_date: '2026-12-21', p_page: 212, p_page_count: 635 });
	const [id, bookTitle, author, year] = BOOKS.fire;
	await db.rpc(ids.ines, 'add_to_shelf', { p_book_id: id, p_title: bookTitle, p_author: author, p_cover_i: null, p_first_publish_year: year });
	await db.rpc(ids.ines, 'set_reading_goal', { p_year: 2026, p_goal: 12 });

	const pick = (keys: Book[]) => keys.map((key) => ({ bookId: BOOKS[key][0], title: BOOKS[key][1], bookAuthor: BOOKS[key][2], coverUrl: null }));
	await db.rpc(ids.ines, 'save_profile', { p_bio: 'Ten pages a night. Writes about books, attention and the sea.', p_link: '', p_favorites: JSON.stringify(pick(['middlemarch', 'waves', 'austerlitz', 'darkness'])) });
	await db.rpc(ids.ines, 'save_list', { p_id: null, p_title: 'Books for a long winter', p_description: 'Start in November. Finish when the light does.', p_ranked: true, p_public: true, p_books: pick(['middlemarch', 'whale', 'waves', 'austerlitz', 'stoner']) });

	for (const [who, whom] of [['wren', 'ines'], ['tobias', 'ines'], ['odile', 'ines'], ['ines', 'wren'], ['ines', 'odile'], ['tobias', 'wren']]) await db.rpc(ids[who], 'set_follow', { p_username: whom, p_on: true });
	for (const who of ['wren', 'tobias', 'odile']) await db.rpc(ids[who], 'set_like', { p_kind: 'essay', p_id: essays['On reading slowly'], p_on: true });
	for (const who of ['ines', 'odile']) await db.rpc(ids[who], 'set_like', { p_kind: 'essay', p_id: essays['A short defence of footnotes'], p_on: true });
	await db.rpc(ids.odile, 'add_comment', { p_kind: 'essay', p_id: essays['On reading slowly'], p_body: 'Stopping in the middle of a scene has ruined my sleep and saved my reading.' });
}
