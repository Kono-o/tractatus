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
	tractatus: ['OL1410381W', 'Tractatus Logico-Philosophicus', 'Ludwig Wittgenstein', 1921],
	investigations: ['OL1410380W', 'Philosophical Investigations', 'Ludwig Wittgenstein', 1953],
	zarathustra: ['OL98130W', 'Thus Spoke Zarathustra', 'Friedrich Nietzsche', 1883],
	evil: ['OL98174W', 'Beyond Good and Evil', 'Friedrich Nietzsche', 1886],
	ego: ['OL1445824W', 'The Ego and Its Own', 'Max Stirner', 1844],
	arithmetic: ['OL608737W', 'The Foundations of Arithmetic', 'Gottlob Frege', 1884],
	will: ['OL1183657W', 'The World as Will and Representation', 'Arthur Schopenhauer', 1818],
	trembling: ['OL112736W', 'Fear and Trembling', 'Søren Kierkegaard', 1843],
	ethics: ['OL35989W', 'Ethics', 'Baruch Spinoza', 1677],
	reason: ['OL99844W', 'Critique of Pure Reason', 'Immanuel Kant', 1781],
	time: ['OL77609W', 'Being and Time', 'Martin Heidegger', 1927],
	sisyphus: ['OL1230601W', 'The Myth of Sisyphus', 'Albert Camus', 1942]
} as const;
type Book = keyof typeof BOOKS;

const ESSAYS: { by: string; on: string; title: string; tags: string[]; cover?: keyof typeof PAINTINGS; text: string }[] = [
	{
		by: 'ines', on: '2026-12-24', title: 'Looking at the duck twice', tags: ['wittgenstein', 'language'], cover: 'castle',
		text: `My copy of Wittgenstein’s *Philosophical Investigations* has a pencil mark beside the duck-rabbit. A previous reader has written, in very small letters, ==ears==.

I saw the rabbit first. It took me a good minute to find the duck, and by then I was a little annoyed with the stranger who had tipped the balance.

## The second look

Try it with the Turner at the top of this page. Find the castle on the far bank. Now look at the patch of blue just below it. How long did it take you to see the water as a reflection?

I can remember the moment the duck appeared. What I can’t remember is what the drawing looked like just before it did. Even when I see the rabbit again, I know exactly where the beak is.

I put a slip of paper over the pencil mark before lending the book to my sister. She turned the page sideways and asked me what I thought the duck was eating.`
	},
	{
		by: 'wren', on: '2026-12-22', title: 'The morning star is the evening star', tags: ['frege', 'logic'], cover: 'harbour',
		text: `For a long time people had two names for two lights, one before the sun and one after it. Then somebody noticed that it was a single light, and that it was not even a star.

Frege wants to know what it was that they found out. Not that Venus is Venus: nobody needed the sky for that. The two names had one bearer from the first night, and still it was news. So a name has to carry something besides what it names, and he called that its sense.

I think of this whenever somebody I have known for years is introduced to me by their job.`
	},
	{
		by: 'tobias', on: '2026-12-19', title: 'A short defence of the egoist', tags: ['stirner'],
		text: `Stirner is the only honest author on the shelf.[^1] Everybody else there writes on behalf of something: God, mankind, the truth, the reader. He writes on behalf of Max Stirner, and says so on the first page.

Take away the causes and you do not get a worse person. You get a person who has to say *I want this* out loud.[^2]

[^1]: It was not his real name, which is why that claim is up there.
[^2]: He dedicated the book to his sweetheart, so there was one cause left.`
	},
	{
		by: 'odile', on: '2026-12-15', title: 'What comes round again', tags: ['nietzsche', 'memory'], cover: 'wave',
		text: `Suppose a demon crept in one night, says Nietzsche, and told you that you would live this same life once more, and then innumerable times, with nothing new in it, down to the spider and the moonlight between the trees. Would you curse him?

My grandmother lived by the tide tables and would not have seen what the fuss was about. High water, low water, the same again tomorrow and a little later. When she died we found that she had underlined her favourite days.`
	},
	{
		by: 'wren', on: '2026-12-11', title: 'Philosophy with a hammer, gently', tags: ['nietzsche'], cover: 'blossom',
		text: `Everybody pictures him smashing things. But that hammer is for tapping. You touch an idol with it as if with a tuning fork, and listen for whether it is hollow.

I have been trying it on my own shelf. Most of it rings. One or two of the thick ones do not, and I will not say which.`
	}
];

const DIARY: [string, Book, string, number, string?][] = [
	['ines', 'zarathustra', '2026-12-20', 5, 'He comes down from the mountain with a gift, and the crowd would rather watch the tightrope walker. Nobody has ever been so lonely at such volume.'],
	['ines', 'tractatus', '2026-11-28', 4.5, 'Seven propositions, and the last is a single sentence. I closed it and said nothing for a while, which I suppose is the point.'],
	['ines', 'will', '2026-11-02', 4.5, 'The gloomiest book I know, and I have rarely been in better company.'],
	['ines', 'arithmetic', '2026-10-17', 4],
	['ines', 'trembling', '2026-09-06', 5],
	['ines', 'evil', '2026-08-14', 4.5, 'He asks why we want truth, and why not rather untruth. I had no answer ready.'],
	['ines', 'sisyphus', '2026-07-03', 4],
	['ines', 'investigations', '2026-05-22', 5],
	['ines', 'time', '2026-04-09', 3.5],
	['ines', 'ethics', '2026-02-18', 4, 'Everything in it is proved, joy included.'],
	['wren', 'zarathustra', '2026-12-12', 4.5, 'I put this off for eleven years because of the exclamation marks. Do not do that. He is funny, and nobody told me.'],
	['wren', 'tractatus', '2026-12-05', 5, 'Read the numbers aloud as well. They are half of the music.'],
	['wren', 'ego', '2026-10-30', 4.5],
	['tobias', 'ego', '2026-12-17', 5, 'All things are nothing to him, and he is having a wonderful time.'],
	['tobias', 'zarathustra', '2026-09-20', 4, 'The last man blinks. I have stopped blinking in public.'],
	['tobias', 'tractatus', '2026-08-03', 4, 'I understood it on the second reading, which by its own account means that I can throw it away.'],
	['odile', 'tractatus', '2026-11-14', 5, 'He builds a ladder out of sentences, climbs it, and tells you to throw it away. I have kept mine.'],
	['odile', 'ethics', '2026-12-09', 4.5, 'Geometry, and then all at once it is about being happy.'],
	['odile', 'zarathustra', '2026-06-11', 5]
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
	await log('ines', 'reason', { p_start_date: '2026-12-21', p_page: 212, p_page_count: 785 });
	const [id, bookTitle, author, year] = BOOKS.ego;
	await db.rpc(ids.ines, 'add_to_shelf', { p_book_id: id, p_title: bookTitle, p_author: author, p_cover_i: null, p_first_publish_year: year });
	await db.rpc(ids.ines, 'set_reading_goal', { p_year: 2026, p_goal: 12 });

	const pick = (keys: Book[]) => keys.map((key) => ({ bookId: BOOKS[key][0], title: BOOKS[key][1], bookAuthor: BOOKS[key][2], coverUrl: null }));
	await db.rpc(ids.ines, 'save_profile', { p_bio: 'Reading Wittgenstein with a book club in Lisbon. I write about language and painting.', p_link: '', p_favorites: JSON.stringify(pick(['zarathustra', 'tractatus', 'trembling', 'evil'])) });
	await db.rpc(ids.ines, 'save_list', { p_id: null, p_title: 'Reading Wittgenstein', p_description: 'Two books by Wittgenstein and three to read alongside them.', p_ranked: true, p_public: true, p_books: pick(['tractatus', 'investigations', 'zarathustra', 'trembling', 'will']) });

	for (const [who, whom] of [['wren', 'ines'], ['tobias', 'ines'], ['odile', 'ines'], ['ines', 'wren'], ['ines', 'odile'], ['tobias', 'wren']]) await db.rpc(ids[who], 'set_follow', { p_username: whom, p_on: true });
	for (const who of ['wren', 'tobias', 'odile']) await db.rpc(ids[who], 'set_like', { p_kind: 'essay', p_id: essays['Looking at the duck twice'], p_on: true });
	for (const who of ['ines', 'odile']) await db.rpc(ids[who], 'set_like', { p_kind: 'essay', p_id: essays['A short defence of the egoist'], p_on: true });
	await db.rpc(ids.odile, 'add_comment', { p_kind: 'essay', p_id: essays['Looking at the duck twice'], p_body: 'I saw the duck first. Now I want to know what the next reader will write.' });

	// What is said in messages. The one who starts a conversation is followed by the others, so nobody has to ask.
	await db.rpc(ids.odile, 'set_follow', { p_username: 'tobias', p_on: true });
	await db.rpc(ids.wren, 'set_follow', { p_username: 'odile', p_on: true });
	const say = async (who: string, chat: string, body: string, refs: object[] = [], reply: string | null = null) =>
		(await db.rpc(ids[who], 'send_message', { p_chat: chat, p_id: crypto.randomUUID(), p_body: body, p_refs: JSON.stringify(refs), p_reply_to: reply })).message.id as string;
	const chat = async (who: string, whom: string[], title = '') => (await db.rpc(ids[who], 'start_chat', { p_people: whom, p_title: title, p_group: whom.length > 1 })).chat.id as string;
	const book = (key: Book) => ({ kind: 'book', ...pick([key])[0] });
	const pair = await chat('ines', ['wren']);
	await say('wren', pair, 'Your sister is right about the duck.', [{ kind: 'essay', id: essays['Looking at the duck twice'], quote: 'She turned the page sideways and asked me what I thought the duck was eating.' }]);
	const crumbs = await say('ines', pair, 'Crumbs, by the look of it.');
	await say('wren', pair, 'Put that in the next one.', [], crumbs);
	await say('odile', await chat('odile', ['ines']), 'Is the Turner in Lisbon or did you go to London for it?');
	const club = await chat('ines', ['wren', 'tobias', 'odile'], 'Thursday book club');
	await say('ines', club, 'Which one next? I vote for this.', [book('trembling')]);
	const dark = await say('tobias', club, 'Only if somebody brings cake. It is a dark book for January.');
	await say('odile', club, 'I will bring it.', [], dark);
	await say('wren', club, 'Then read this before we meet, it is short.', [{ kind: 'essay', id: essays['What comes round again'] }]);
	await say('ines', club, 'Thursday at seven, then. @tobias, you have the big table.');
}
