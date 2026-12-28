import type { Tongue } from '$lib/ink';
import type { Hue } from './docs';

/**
 * The parts of the documentation that are not made from the table of calls. The pages under /developers
 * show them, and /developers.md has them as one file. In the text, `code` and [links](/where) work as in markdown.
 */
export interface Topic {
	id: string;
	title: string;
	text: string[];
	code?: { name?: string; tongue: Tongue; text: string }[];
	/** Two columns, the first of them code if `coded`. */
	rows?: { coded?: true; of: [string, string][] };
	hue?: Hue;
}

export interface Place {
	/** Where the API is, without a slash at the end. */
	base: string;
	key: string;
	/** Whose profile the public examples are about. */
	user: string;
}

export const KEYS = ({ base, key }: Place): Topic[] => [
	{
		id: 'making',
		title: 'Making one',
		text: [
			'Keys are made on [the page for them](/keys), which is in the menu under your picture. Name each one after what will use it, so that you know later which to delete. You can have twenty.',
			'Decide there whether it may change things or only read them, and how long it should work. For a spreadsheet or a website, reading is enough.',
			'The key is shown once. We keep only a fingerprint of it, so it cannot be looked up again. If you lose it, make another.'
		]
	},
	{
		id: 'sending',
		title: 'Sending it',
		text: [
			'Put it in the `Authorization` header, after the word `Bearer`. If what you use can only send plain headers, `X-Api-Key` with nothing but the key works as well.',
			'Some things can only open an address, like a cell of a spreadsheet. For those, a key that can only read may go into the address as `key`. One that can change things is refused there, because addresses end up in histories and logs.'
		],
		code: [
			{ name: 'In a header', tongue: 'curl', text: `curl "${base}/me" \\\n  -H "Authorization: Bearer ${key}"` },
			{ name: 'In the address', tongue: 'curl', text: `curl "${base}/me/diary.csv?key=${key}"` }
		]
	},
	{
		id: 'without',
		title: 'Without one',
		text: [
			'Whatever anybody can see on Tractatus can be read without a key: profiles, published essays, diaries, public lists, books and their reviews. Those are the calls under [Public](/developers/public).',
			'Everything whose path begins with `/me` is about whoever owns the key, and needs one.'
		],
		code: [{ tongue: 'curl', text: `curl "${base}/books/Dune"` }]
	},
	{
		id: 'limits',
		title: 'What it cannot do',
		text: ['A key acts as you, with a few doors locked. Even one that can change things cannot'],
		rows: {
			of: [
				['Take over your account', 'It cannot change your password, your username or your recovery code.'],
				['Make more of itself', 'It cannot see, make or delete keys.'],
				['Delete your account', 'That takes you, in Settings.']
			]
		}
	},
	{
		id: 'lost',
		title: 'If somebody else gets it',
		text: [
			'[Delete it](/keys), and it stops working at once. The list there says when each key was last used.',
			'Do not put a key into a web page or an app that you give to others. Anybody who has the page has the key. Ask from a server of yours instead, or use the public calls, which need none.'
		]
	}
];

export const BASICS = ({ base, key, user }: Place): Topic[] => {
	const auth = `-H "Authorization: Bearer ${key}"`;
	return [
		{
			id: 'books',
			title: 'Naming a book',
			text: [
				'Wherever a book is wanted, a title, an ISBN or an Open Library id will do. There is nothing to look up first. When many books share a title, add the author.',
				'If nothing fits well enough, you get a 404 with the nearest guess rather than the wrong book. Your own books go by the title you know them under.'
			],
			code: [{ name: 'All of these are books', tongue: 'json', text: '{ "book": "Dune" }\n{ "book": "Ethics Spinoza" }\n{ "book": "9780140441185" }\n{ "book": "OL893414W" }' }]
		},
		{
			id: 'sending',
			title: 'Sending',
			text: [
				'Send a JSON object. You need not say that it is JSON. A plain form works too, and essays can be sent as markdown files.',
				'Only the fields you send change, and `null` clears one. A name that is spelled wrong is refused, with a guess at what you meant, and never passed over in silence.',
				'Days are written `2026-04-23`. `today` and `yesterday` work as well.'
			],
			code: [
				{ name: 'As JSON', tongue: 'curl', text: `curl -X PATCH "${base}/me/diary/Dune" \\\n  ${auth} \\\n  -d '{"rating": 5, "review": null}'` },
				{ name: 'As a form', tongue: 'curl', text: `curl "${base}/me/diary" \\\n  ${auth} \\\n  -d book=Dune -d rating=4.5` }
			]
		},
		{
			id: 'answers',
			title: 'Answers',
			text: [
				'Everything comes back as JSON. Whatever has a page on Tractatus has its `url`. Moments are in UTC, like `2026-04-23T09:12:41Z`.',
				'New fields can turn up in answers at any time, so let your program pass over those it does not know.'
			],
			code: [{ name: 'Only the fields you want', tongue: 'curl', text: `curl "${base}/users/${user}/diary?fields=title,rating,endDate"` }]
		},
		{
			id: 'pages',
			title: 'Long lists',
			text: [
				'Lists come in pages: `items`, and `hasMore`, which says whether there are others. To get the next page, send `nextCursor` back as `cursor`. What a cursor looks like may change, so use it as it comes.',
				'`limit` says how many you want at once. How many you can have differs, and each call says so.'
			],
			code: [
				{
					name: 'Every entry, page by page', tongue: 'JavaScript',
					text: `async function* everything(path) {\n  let cursor = '';\n  do {\n    const url = \`${base}\${path}?limit=100&cursor=\${cursor}\`;\n    const page = await fetch(url).then((r) => r.json());\n    yield* page.items;\n    cursor = page.nextCursor;\n  } while (cursor);\n}\n\nfor await (const book of everything('/users/${user}/diary')) {\n  console.log(book.title);\n}`
				}
			]
		},
		{
			id: 'formats',
			title: 'Spreadsheets and files',
			text: ['Most lists can come as a spreadsheet, and essays as markdown files. Add `.csv` or `.md` to the end of the path. Everything together comes as `.zip`.'],
			code: [{ tongue: 'curl', text: `curl ${auth} -o diary.csv "${base}/me/diary.csv"\ncurl ${auth} -o essay.md "${base}/me/essays/on-silence.md"\ncurl ${auth} -o everything.zip "${base}/me/export.zip"` }]
		},
		{
			id: 'errors',
			title: 'When it goes wrong',
			text: [
				'The status tells your program what kind of trouble it is, and the message tells you. It is written to be read. `field` names what it is about, if it is about one thing.',
				'Trying again helps with 429, after the seconds in `Retry-After`, and with 500 and 503, after a moment. It does not help with the others.'
			],
			code: [{ name: '422', tongue: 'json', text: '{\n  "error": {\n    "code": "validation",\n    "message": "raiting is not something this takes. Did you mean rating?",\n    "field": "raiting"\n  }\n}' }],
			rows: {
				coded: true,
				of: [
					['401 unauthenticated', 'There is no key, or it is wrong, deleted or expired.'],
					['403 forbidden', 'The key can only read, or it is in an address and can change things.'],
					['404 not_found', 'There is no such thing, or no such path. The message often has a guess.'],
					['405 method_not_allowed', 'The path is right and the method is not. The Allow header has those that are.'],
					['406 not_acceptable', 'It does not come in that format.'],
					['409 conflict', 'It changed since you read it, or what you named could be several things.'],
					['409 limit', 'You have as many of these as there can be.'],
					['422 validation', 'Something you sent is not as it should be.'],
					['429 rate_limited', 'Too much at once.'],
					['500 server', 'Our fault. The message has a number to quote.'],
					['503 unavailable', 'The database or the book catalogue is not answering.']
				]
			}
		},
		{
			id: 'limits',
			title: 'How much, how fast',
			text: ['Each key has 300 requests a minute. Some things have a limit of their own, the same as in the app. To bring in many books, use [Import books](/developers/account#import), which takes a hundred at a time.'],
			rows: {
				of: [
					['Saving diary entries', '60 an hour, and 120 changes of the page you are on'],
					['Adding to your shelf', '120 an hour'],
					['Saving essays', '120 a minute, 60 publishes an hour'],
					['Saving lists', '60 an hour, and 300 books put in or taken out one by one'],
					['Deleting entries or essays', '20 of each an hour'],
					['Likes', '300 an hour'],
					['Comments', '20 in ten minutes'],
					['Following', '120 an hour'],
					['Imports', '100 an hour'],
					['Exports', '10 an hour'],
					['One request', 'Up to 2 MB']
				]
			}
		},
		{
			id: 'asking-again',
			title: 'Asking again',
			text: ['Every answer has an `ETag`. Send it back as `If-None-Match`, and while nothing has changed you get an empty 304. Browsers do this by themselves.'],
			code: [{ tongue: 'curl', text: `curl -i "${base}/me/stats" \\\n  ${auth} \\\n  -H 'If-None-Match: "fV4p0YkqkGmYB0pZJm0W3Zq1x2c"'` }]
		},
		{
			id: 'conflicts',
			title: 'Two at once',
			text: [
				'An essay has a `rev` that goes up whenever it is saved. Send the one you read along with your change. If somebody has saved in between, perhaps you in another window, you get a 409 with the text as it is now, and nothing is overwritten.',
				'Sending the same thing twice does no harm: a book is in your diary once, a like counts once. Only a new essay or comment is new each time. For an essay you can choose the `id` yourself, and then it is made only once.'
			],
			code: [{ tongue: 'curl', text: `curl -X PATCH "${base}/me/essays/on-silence" \\\n  ${auth} \\\n  -d '{"content": "Whereof one cannot speak.", "rev": 3}'` }]
		},
		{
			id: 'browsers',
			title: 'From a web page',
			text: ['Any page may ask, from any address. The [public calls](/developers/public) can go straight into a page of yours. Those that need a key belong on a server, where nobody can read the key.'],
			code: [{ tongue: 'JavaScript', text: `const me = await fetch('${base}/users/${user}').then((r) => r.json());\nconsole.log(\`\${me.finishedThisYear} of \${me.goal} books\`);` }]
		}
	];
};

export const EXAMPLES = ({ base, key, user }: Place): Topic[] => [
	{
		id: 'spreadsheet',
		title: 'Your diary in a spreadsheet',
		hue: 'sage',
		text: ['Put this into a cell of Google Sheets, and it keeps itself up to date. Use a key that can only read, because it is part of the address. In Excel, use Data, then From Web, with the address alone.'],
		code: [{ name: 'Google Sheets', tongue: 'curl', text: `=IMPORTDATA("${base}/me/diary.csv?key=${key}")` }]
	},
	{
		id: 'website',
		title: 'What you are reading, on your own site',
		hue: 'sky',
		text: ['Profiles are public, so this needs no key and runs in the page itself. Change the look as you like.'],
		code: [
			{ name: 'HTML', tongue: 'JavaScript', text: `<ul id="reading"></ul>\n<script type="module">\n  const { items } = await fetch('${base}/users/${user}/diary?limit=5').then((r) => r.json());\n\n  document.querySelector('#reading').append(\n    ...items.map((book) => {\n      const row = document.createElement('li');\n      const link = document.createElement('a');\n      link.href = book.url;\n      link.textContent = book.title;\n      row.append(link, book.endDate ? \` finished \${book.endDate}\` : ' reading now');\n      return row;\n    })\n  );\n</script>` }
		]
	},
	{
		id: 'markdown',
		title: 'Publish a markdown file',
		hue: 'lilac',
		text: ['Title, tags and summary come from the front matter, so notes from Obsidian and posts from Hugo or Jekyll go as they are. Without `published: true` it stays a draft.'],
		code: [
			{ name: 'essay.md', tongue: 'yaml', text: '---\ntitle: On silence\ntags: [language, logic]\ndescription: What cannot be said.\npublished: true\n---\n\nWhereof one cannot *speak*…' },
			{ tongue: 'curl', text: `curl "${base}/me/essays" \\\n  -H "Authorization: Bearer ${key}" \\\n  -H "Content-Type: text/markdown" \\\n  --data-binary @essay.md` }
		]
	},
	{
		id: 'github',
		title: 'Publish whatever you push',
		hue: 'apricot',
		text: ['An action for a repository of essays: each markdown file in the folder `essays` that is new goes to Tractatus when you push it. One with `published: true` at the top is published, the others wait as drafts. Keep the key among the secrets of the repository, as `TRACTATUS_KEY`.'],
		code: [
			{
				name: '.github/workflows/publish.yml', tongue: 'yaml',
				text: `on:\n  push:\n    branches: [main]\n    paths: ['essays/*.md']\njobs:\n  publish:\n    runs-on: ubuntu-latest\n    steps:\n      - uses: actions/checkout@v4\n        with:\n          fetch-depth: 2\n      - env:\n          KEY: \${{ secrets.TRACTATUS_KEY }}\n        run: |\n          git diff --name-only --diff-filter=A HEAD^ -- 'essays/*.md' |\n          while read -r file; do\n            curl --fail-with-body "${base}/me/essays" \\\n              -H "Authorization: Bearer $KEY" \\\n              -H "Content-Type: text/markdown" \\\n              --data-binary "@$file"\n          done`
			}
		]
	},
	{
		id: 'backup',
		title: 'A backup every night',
		hue: 'butter',
		text: ['One line in your crontab. The zip has your essays as markdown, your diary and shelf as spreadsheets, and all of it once more as JSON.'],
		code: [{ name: 'crontab', tongue: 'curl', text: `0 3 * * * curl -s -o ~/tractatus.zip -H "Authorization: Bearer ${key}" "${base}/me/export.zip"` }]
	},
	{
		id: 'import',
		title: 'Bring in books from any spreadsheet',
		hue: 'sage',
		text: ['A hundred at a time, by title and author. Books you already have are left alone, and what cannot be found is listed at the end. Exports from Goodreads and StoryGraph go in without this, [in Settings](/settings#import).'],
		code: [
			{
				tongue: 'Python',
				text: `import csv, requests\n\nwith open("books.csv", newline="") as file:\n    rows = list(csv.DictReader(file))\n\nbooks = [\n    {\n        "book": f"{row['title']} {row['author']}",\n        "status": "read",\n        "rating": float(row["rating"]) if row["rating"] else None,\n        "endDate": row["finished"] or None,\n    }\n    for row in rows\n]\n\nfor start in range(0, len(books), 100):\n    answer = requests.post(\n        "${base}/me/import",\n        headers={"Authorization": "Bearer ${key}"},\n        json={"items": books[start:start + 100]},\n    ).json()\n    for one in answer["missing"]:\n        print(books[start + one["item"]]["book"], "was not found")`
			}
		]
	},
	{
		id: 'year',
		title: 'Your year in the terminal',
		hue: 'rose',
		text: ['A square for every book, month by month.'],
		code: [
			{
				tongue: 'Python',
				text: `import requests\nfrom calendar import month_abbr\nfrom datetime import date\n\nyear = date.today().year\nstats = requests.get(\n    f"${base}/me/stats?year={year}",\n    headers={"Authorization": "Bearer ${key}"},\n).json()\n\nfor number, books in enumerate(stats["months"], start=1):\n    print(month_abbr[number], "■ " * books)\nprint(stats["finished"], "of", stats["goal"] or "as many as you like")`
			}
		]
	},
	{
		id: 'year-pictures',
		title: 'Your year as pictures',
		hue: 'butter',
		text: [
			'Every slide of [your year](/stats) can be saved as a JPEG with a key. `scene` is open, time, books, pages, author, best, records, read, wrote, people, hour, days, thinker or sum, and one you have nothing for answers with 404. `shape` is story, for 1080 by 1920, or square. With `sum`, `paper` picks the colours: own, sea, moss, ember, rose, iris or ink.',
			`If you share the year, its card is at \`/api/og/@${user}/year/2026\` for anybody, and the same \`scene\` and \`shape\` work there.`
		],
		code: [{ tongue: 'curl', text: `for scene in books pages best sum; do\n  curl -s -o "2026-$scene.jpg" -H "Authorization: Bearer ${key}" \\\n    "${base.replace(/\/v1$/, '')}/og/year/2026?scene=$scene&shape=story"\ndone` }]
	},
	{
		id: 'phone',
		title: 'Add a book from your home screen',
		hue: 'sky',
		text: [
			'In Shortcuts on an iPhone, make one with two actions: Ask for Input, and then Get Contents of URL with this address. Set the method to POST, add the header `Authorization` with `Bearer` and your key, and a JSON field `book` that holds the answer.',
			'On Android, HTTP Shortcuts does the same. For a book you are about to read there is `/me/shelf`, for one you have finished `/me/diary`.'
		],
		code: [{ name: 'The address', tongue: 'curl', text: `${base}/me/shelf` }]
	},
	{
		id: 'sync',
		title: 'Keep something else up to date',
		hue: 'lilac',
		text: ['Ask what changed, keep the `next` you are given, and send it as `since` the next time. An empty answer means that nothing did. This is how to follow your diary into Notion, Obsidian or a database.'],
		code: [
			{
				tongue: 'JavaScript',
				text: `import { readFile, writeFile } from 'node:fs/promises';\n\nlet since = await readFile('since.txt', 'utf8').catch(() => '2020-01-01');\nlet news;\ndo {\n  const url = \`${base}/me/changes?since=\${encodeURIComponent(since)}\`;\n  news = await fetch(url, { headers: { Authorization: 'Bearer ${key}' } }).then((r) => r.json());\n  for (const entry of news.diary) console.log(entry.title, entry.rating);\n  for (const essay of news.essays) console.log(essay.title, essay.url);\n  since = news.next;\n} while (news.hasMore);\nawait writeFile('since.txt', since);`
			}
		]
	},
	{
		id: 'at-once',
		title: 'Several things in one go',
		hue: 'apricot',
		text: ['Up to twenty requests in one, in order. Each has its own status, and one that fails does not stop the rest. Good for phones and slow connections.'],
		code: [
			{ tongue: 'curl', text: `curl "${base}/batch" \\\n  -H "Authorization: Bearer ${key}" \\\n  -d '{\n    "requests": [\n      {"method": "POST", "path": "/me/diary", "body": {"book": "Beyond Good and Evil", "rating": 5}},\n      {"method": "POST", "path": "/me/shelf", "body": {"book": "Being and Time"}},\n      {"path": "/me/stats?year=2026"}\n    ]\n  }'` }
		]
	}
];
