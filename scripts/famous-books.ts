/**
 * Looks up the books a new reader can choose from and writes `src/lib/famous.json`.
 *
 *   node scripts/famous-books.ts
 *
 * To change the list, change it here and run this again. It says which it could not find.
 */
import { writeFileSync } from 'node:fs';

const BOOKS = `
Nineteen Eighty-Four / George Orwell
Animal Farm / George Orwell
To Kill a Mockingbird / Harper Lee
The Great Gatsby / F. Scott Fitzgerald
Pride and Prejudice / Jane Austen
Emma / Jane Austen
Jane Eyre / Charlotte Brontë
Wuthering Heights / Emily Brontë
Great Expectations / Charles Dickens
A Tale of Two Cities / Charles Dickens
Middlemarch / George Eliot
Moby Dick / Herman Melville
Frankenstein / Mary Shelley
Dracula / Bram Stoker
The Picture of Dorian Gray / Oscar Wilde
Crime and Punishment / Fyodor Dostoevsky
The Brothers Karamazov / Fyodor Dostoevsky
Notes from Underground / Fyodor Dostoevsky
Anna Karenina / Leo Tolstoy
War and Peace / Leo Tolstoy
The Master and Margarita / Mikhail Bulgakov
The Metamorphosis / Franz Kafka
The Trial / Franz Kafka
The Stranger / Albert Camus
The Plague / Albert Camus
The Myth of Sisyphus / Albert Camus
Nausea / Jean-Paul Sartre
The Count of Monte Cristo / Alexandre Dumas
Les Misérables / Victor Hugo
Madame Bovary / Gustave Flaubert
Candide / Voltaire
The Little Prince / Antoine de Saint-Exupéry
Don Quixote / Miguel de Cervantes
One Hundred Years of Solitude / Gabriel García Márquez
Love in the Time of Cholera / Gabriel García Márquez
Ficciones / Jorge Luis Borges
Pedro Páramo / Juan Rulfo
The House of the Spirits / Isabel Allende
The Alchemist / Paulo Coelho
Invisible Cities / Italo Calvino
The Name of the Rose / Umberto Eco
The Divine Comedy / Dante Alighieri
The Odyssey / Homer
The Iliad / Homer
Hamlet / William Shakespeare
Macbeth / William Shakespeare
Faust / Johann Wolfgang von Goethe
Siddhartha / Hermann Hesse
Steppenwolf / Hermann Hesse
The Magic Mountain / Thomas Mann
All Quiet on the Western Front / Erich Maria Remarque
The Book Thief / Markus Zusak
Mrs Dalloway / Virginia Woolf
To the Lighthouse / Virginia Woolf
A Room of One's Own / Virginia Woolf
Ulysses / James Joyce
Lolita / Vladimir Nabokov
Pale Fire / Vladimir Nabokov
The Old Man and the Sea / Ernest Hemingway
For Whom the Bell Tolls / Ernest Hemingway
The Grapes of Wrath / John Steinbeck
East of Eden / John Steinbeck
Of Mice and Men / John Steinbeck
The Catcher in the Rye / J. D. Salinger
On the Road / Jack Kerouac
The Bell Jar / Sylvia Plath
Beloved / Toni Morrison
Invisible Man / Ralph Ellison
Their Eyes Were Watching God / Zora Neale Hurston
The Color Purple / Alice Walker
Things Fall Apart / Chinua Achebe
Half of a Yellow Sun / Chimamanda Ngozi Adichie
Midnight's Children / Salman Rushdie
The God of Small Things / Arundhati Roy
A Fine Balance / Rohinton Mistry
The White Tiger / Aravind Adiga
Norwegian Wood / Haruki Murakami
Kafka on the Shore / Haruki Murakami
Kokoro / Natsume Soseki
No Longer Human / Osamu Dazai
Never Let Me Go / Kazuo Ishiguro
The Remains of the Day / Kazuo Ishiguro
Pachinko / Min Jin Lee
The Vegetarian / Han Kang
The Kite Runner / Khaled Hosseini
Persepolis / Marjane Satrapi
Maus / Art Spiegelman
Watchmen / Alan Moore
The Handmaid's Tale / Margaret Atwood
Brave New World / Aldous Huxley
Fahrenheit 451 / Ray Bradbury
Slaughterhouse-Five / Kurt Vonnegut
Catch-22 / Joseph Heller
Lord of the Flies / William Golding
A Clockwork Orange / Anthony Burgess
Dune / Frank Herbert
Foundation / Isaac Asimov
Neuromancer / William Gibson
The Left Hand of Darkness / Ursula K. Le Guin
The Dispossessed / Ursula K. Le Guin
Kindred / Octavia E. Butler
Solaris / Stanisław Lem
Do Androids Dream of Electric Sheep? / Philip K. Dick
The Hitchhiker's Guide to the Galaxy / Douglas Adams
Good Omens / Terry Pratchett
American Gods / Neil Gaiman
The Hobbit / J. R. R. Tolkien
The Fellowship of the Ring / J. R. R. Tolkien
Harry Potter and the Philosopher's Stone / J. K. Rowling
A Game of Thrones / George R. R. Martin
The Lion, the Witch and the Wardrobe / C. S. Lewis
Alice's Adventures in Wonderland / Lewis Carroll
The Hunger Games / Suzanne Collins
Project Hail Mary / Andy Weir
The Shining / Stephen King
And Then There Were None / Agatha Christie
The Hound of the Baskervilles / Arthur Conan Doyle
Rebecca / Daphne du Maurier
The Secret History / Donna Tartt
Normal People / Sally Rooney
The Road / Cormac McCarthy
Blood Meridian / Cormac McCarthy
Infinite Jest / David Foster Wallace
Circe / Madeline Miller
The Song of Achilles / Madeline Miller
A Little Life / Hanya Yanagihara
Life of Pi / Yann Martel
The Prophet / Kahlil Gibran
Meditations / Marcus Aurelius
The Republic / Plato
Nicomachean Ethics / Aristotle
Tao Te Ching / Laozi
The Art of War / Sun Tzu
Thus Spoke Zarathustra / Friedrich Nietzsche
Beyond Good and Evil / Friedrich Nietzsche
Tractatus Logico-Philosophicus / Ludwig Wittgenstein
Critique of Pure Reason / Immanuel Kant
The Second Sex / Simone de Beauvoir
Discipline and Punish / Michel Foucault
Gödel, Escher, Bach / Douglas R. Hofstadter
Man's Search for Meaning / Viktor E. Frankl
The Diary of a Young Girl / Anne Frank
Night / Elie Wiesel
Long Walk to Freedom / Nelson Mandela
I Know Why the Caged Bird Sings / Maya Angelou
Ways of Seeing / John Berger
Sapiens / Yuval Noah Harari
Thinking, Fast and Slow / Daniel Kahneman
A Brief History of Time / Stephen Hawking
Cosmos / Carl Sagan
The Selfish Gene / Richard Dawkins
Silent Spring / Rachel Carson
On the Origin of Species / Charles Darwin
Surely You're Joking, Mr. Feynman! / Richard P. Feynman
`.trim().split('\n').map((line) => line.split(' / ') as [string, string]);

/** The catalogue has these under another title, so it is told which one is meant, and which cover. */
const KNOWN: Record<string, [bookId: string, cover: number]> = {
	'Nineteen Eighty-Four': ['OL1168083W', 12414339], 'Notes from Underground': ['OL21025633W', 10445973], 'The Metamorphosis': ['OL498556W', 12820198],
	Nausea: ['OL1161171W', 7087893], 'The Little Prince': ['OL10263W', 10708272], 'Don Quixote': ['OL503666W', 14428305],
	'The House of the Spirits': ['OL1905255W', 9870682], 'Kafka on the Shore': ['OL2625431W', 15259162], 'The Vegetarian': ['OL17334243W', 7412625],
	Persepolis: ['OL5735175W', 12648921], 'The Republic': ['OL51831W', 14410204], 'The Second Sex': ['OL767941W', 15266113],
	'The Brothers Karamazov': ['OL10432709W', 2983404], 'Anna Karenina': ['OL267096W', 2560652], 'The Trial': ['OL498463W', 9866627],
	'The Master and Margarita': ['OL676009W', 6403379], 'The Stranger': ['OL1230613W', 14625750], 'The Plague': ['OL1230715W', 15773216],
	'The Myth of Sisyphus': ['OL1230601W', 15773324], 'One Hundred Years of Solitude': ['OL274505W', 15773115], 'The Alchemist': ['OL796465W', 8314135],
	'Love in the Time of Cholera': ['OL274518W', 14766017], 'Invisible Cities': ['OL15297W', 15767849], 'The Name of the Rose': ['OL8996439W', 10790060],
	'The Divine Comedy': ['OL93082W', 10629494], Steppenwolf: ['OL872773W', 15773442], 'The Magic Mountain': ['OL14866824W', 421649],
	'Norwegian Wood': ['OL2625457W', 7771557], 'No Longer Human': ['OL3923952W', 15768074], Maus: ['OL2056818W', 9243291],
	'Thus Spoke Zarathustra': ['OL98130W', 2131741], "Man's Search for Meaning": ['OL1268413W', 9583667], Night: ['OL14856842W', 9153946],
	'Beyond Good and Evil': ['OL98174W', 14444933], 'Critique of Pure Reason': ['OL99844W', 8462052], 'The Great Gatsby': ['OL468431W', 13495186],
	'Pride and Prejudice': ['OL66554W', 14348046], 'Jane Eyre': ['OL1095427W', 7507933], 'Wuthering Heights': ['OL21177W', 14540874],
	'Great Expectations': ['OL8721462W', 13123385], 'A Tale of Two Cities': ['OL8193465W', 13772260], 'The Picture of Dorian Gray': ['OL8193416W', 15143684],
	'War and Peace': ['OL267171W', 14767214], 'The Count of Monte Cristo': ['OL20201553W', 15456851], 'Les Misérables': ['OL1063588W', 12584939],
	Candide: ['OL100672W', 12736203], 'Pedro Páramo': ['OL1731119W', 9286827], 'The Odyssey': ['OL26446888W', 14951513],
	Hamlet: ['OL9170454W', 12923802], Macbeth: ['OL258902W', 12923060], 'The Grapes of Wrath': ['OL23205W', 14141701],
	'Of Mice and Men': ['OL23204W', 15153901], 'On the Road': ['OL65906W', 15773266], 'Invisible Man': ['OL495470W', 15267098],
	'The God of Small Things': ['OL1052133W', 10513783], Kokoro: ['OL1174972W', 15774620], 'Never Let Me Go': ['OL59038W', 8740419],
	'The Fellowship of the Ring': ['OL27513W', 14656489], "Alice's Adventures in Wonderland": ['OL138052W', 14545933], 'And Then There Were None': ['OL471565W', 14571732],
	Rebecca: ['OL36633W', 15204751], 'Tao Te Ching': ['OL45499W', 295887], 'The Art of War': ['OL244537W', 869702],
	'Tractatus Logico-Philosophicus': ['OL1410381W', 12621893], 'A Brief History of Time': ['OL1892617W', 14589690]
};

interface Doc { key: string; title: string; cover_i?: number; edition_count: number }
const plain = (text: string) => text.toLowerCase().normalize('NFD').replace(/[^a-z0-9]/g, '');
async function find([title, author]: [string, string]) {
	const known = KNOWN[title];
	if (known) return { found: title, editions: 99, bookId: known[0], title, bookAuthor: author, cover: known[1] };
	const query = new URLSearchParams({ title: title.replace(/[?!,]/g, ''), author, fields: 'key,title,cover_i,edition_count', sort: 'editions', limit: '8' });
	for (let go = 0; go < 3; go++) {
		const answer = await fetch(`https://openlibrary.org/search.json?${query}`, { signal: AbortSignal.timeout(20_000) }).catch(() => null);
		if (!answer?.ok) continue;
		const { docs } = (await answer.json()) as { docs: Doc[] };
		const covered = docs.filter((doc) => doc.cover_i);
		const doc = covered.find((doc) => plain(doc.title) === plain(title)) ?? covered[0];
		return doc && { found: doc.title, editions: doc.edition_count, bookId: doc.key.replace('/works/', ''), title, bookAuthor: author, cover: doc.cover_i! };
	}
}
const out: NonNullable<Awaited<ReturnType<typeof find>>>[] = [];
const left = [...BOOKS];
await Promise.all(Array.from({ length: 5 }, async () => {
	for (let book = left.shift(); book; book = left.shift()) {
		const one = await find(book);
		if (!one) console.log('not found:', book.join(', '));
		else {
			if (plain(one.found) !== plain(one.title) || one.editions < 12) console.log('check:', one.title, '->', one.found, one.bookId, one.editions, 'editions');
			out.push(one);
		}
	}
}));
const order = new Map(BOOKS.map(([title], i) => [title, i]));
out.sort((a, b) => order.get(a.title)! - order.get(b.title)!);
writeFileSync(new URL('../src/lib/famous.json', import.meta.url), `[\n${out.map(({ bookId, title, bookAuthor, cover }) => `\t${JSON.stringify([bookId, title, bookAuthor, cover])}`).join(',\n')}\n]\n`);
console.log(out.length, 'of', BOOKS.length, 'and', new Set(out.map(({ bookId }) => bookId)).size, 'different');
