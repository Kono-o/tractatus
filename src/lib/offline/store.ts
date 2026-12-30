/**
 * What this device keeps for when there is no connection: the last answer to everything that was asked,
 * and what the reader did that the server has not heard of yet. All of it belongs to one reader and goes
 * when they sign out. Where a browser allows no database there is simply nothing kept.
 */
export interface Kept {
	reader: string;
	fn: string;
	args: string;
	at: number;
	body: unknown;
}
/** Something done without a connection. The same thing done twice is one of these. */
export interface Waiting {
	reader: string;
	key: string;
	fn: string;
	args: Record<string, unknown>;
	at: number;
	/** In words, for the list of them. */
	says: string;
	/** How often the server stumbled over it. */
	tries?: number;
}

const MOST = 600;
let opening: Promise<IDBDatabase | null> | undefined;

function open(): Promise<IDBDatabase | null> {
	return (opening ??= new Promise<IDBDatabase | null>((done) => {
		try {
			const asked = indexedDB.open('tractatus', 1);
			asked.onupgradeneeded = () => {
				asked.result.createObjectStore('answers', { keyPath: ['reader', 'fn', 'args'] }).createIndex('at', 'at');
				asked.result.createObjectStore('waiting', { keyPath: ['reader', 'key'] });
			};
			asked.onsuccess = () => {
				asked.result.onclose = () => (opening = undefined);
				done(asked.result);
			};
			asked.onerror = asked.onblocked = () => done(null);
		} catch {
			done(null);
		}
	}));
}

/** One transaction. Null when it could not be made, since none of this is worth failing over. */
async function use<T>(name: 'answers' | 'waiting', mode: IDBTransactionMode, run: (store: IDBObjectStore) => IDBRequest<T>): Promise<T | null> {
	const db = await open();
	if (!db) return null;
	return new Promise((done) => {
		try {
			const deal = db.transaction(name, mode);
			const asked = run(deal.objectStore(name));
			deal.oncomplete = () => done(asked.result ?? null);
			deal.onerror = deal.onabort = () => done(null);
		} catch {
			done(null);
		}
	});
}
const ofReader = (reader: string) => IDBKeyRange.bound([reader], [reader, []]);

export const answers = {
	get: (reader: string, fn: string, args: string) => use<Kept>('answers', 'readonly', (s) => s.get([reader, fn, args])),
	of: async (reader: string, fn: string): Promise<Kept[]> => (await use('answers', 'readonly', (s) => s.getAll(IDBKeyRange.bound([reader, fn], [reader, fn, []])))) ?? [],
	put: (one: Kept) => use('answers', 'readwrite', (s) => s.put(one)),
	forget: (reader: string) => use('answers', 'readwrite', (s) => s.delete(ofReader(reader))),
	/** The oldest make room. */
	async tidy(): Promise<void> {
		const many = (await use('answers', 'readonly', (s) => s.count())) ?? 0;
		if (many <= MOST) return;
		let left = many - MOST;
		await use('answers', 'readwrite', (s) => {
			const asked = s.index('at').openCursor();
			asked.onsuccess = () => {
				const cursor = asked.result;
				if (!cursor || !left--) return;
				cursor.delete();
				cursor.continue();
			};
			return asked;
		});
	}
};

export const waiting = {
	/** In the order they were done. */
	of: async (reader: string): Promise<Waiting[]> => ((await use<Waiting[]>('waiting', 'readonly', (s) => s.getAll(ofReader(reader)))) ?? []).sort((a, b) => a.at - b.at),
	/** False when it could not be kept, and then it must not be said that it was. */
	put: async (one: Waiting): Promise<boolean> => (await use('waiting', 'readwrite', (s) => s.put(one))) !== null,
	/** Whether this is still what is to be sent, and nothing newer has taken its place. */
	still: async ({ reader, key, at }: Waiting): Promise<boolean> => (await use<Waiting | undefined>('waiting', 'readonly', (s) => s.get([reader, key])))?.at === at,
	drop: (reader: string, key: string) => use('waiting', 'readwrite', (s) => s.delete([reader, key])),
	forget: (reader: string) => use('waiting', 'readwrite', (s) => s.delete(ofReader(reader)))
};
