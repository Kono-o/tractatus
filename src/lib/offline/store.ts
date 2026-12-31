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
	if (opening) return opening;
	let request: IDBOpenDBRequest;
	try {
		request = indexedDB.open('tractatus', 1);
	} catch {
		// Storage can become available later, for example after permission changes.
		return Promise.resolve(null);
	}
	const attempt = new Promise<IDBDatabase | null>((done) => {
		let abandoned = false;
		const fail = () => {
			clearTimeout(timer);
			abandoned = true;
			if (opening === attempt) opening = undefined;
			done(null);
		};
		// Some browsers leave open requests pending when a tab is suspended during an upgrade.
		const timer = setTimeout(fail, 8000);
		request.onupgradeneeded = () => {
			request.result.createObjectStore('answers', { keyPath: ['reader', 'fn', 'args'] }).createIndex('at', 'at');
			request.result.createObjectStore('waiting', { keyPath: ['reader', 'key'] });
		};
		request.onsuccess = () => {
			clearTimeout(timer);
			const db = request.result;
			if (abandoned) return db.close();
			const release = () => {
				if (opening === attempt) opening = undefined;
			};
			db.onclose = release;
			db.onversionchange = () => {
				release();
				db.close();
			};
			done(db);
		};
		request.onerror = request.onblocked = fail;
	});
	opening = attempt;
	return attempt;
}

/** One transaction. Null when it could not be made, since none of this is worth failing over. */
async function use<T>(name: 'answers' | 'waiting', mode: IDBTransactionMode, run: (store: IDBObjectStore) => IDBRequest<T>): Promise<T | null> {
	const connection = open();
	const db = await connection;
	if (!db) return null;
	return new Promise((done) => {
		const release = () => {
			if (opening === connection) opening = undefined;
			db.close();
		};
		try {
			const deal = db.transaction(name, mode);
			const asked = run(deal.objectStore(name));
			// A suspended browser can strand a transaction without an error event.
			// Don't leave every later queued edit waiting for it.
			const timer = setTimeout(() => {
				try { deal.abort(); } catch { /* already finished */ }
				release();
				done(null);
			}, 10_000);
			deal.oncomplete = () => {
				clearTimeout(timer);
				done(asked.result ?? null);
			};
			deal.onerror = deal.onabort = () => {
				clearTimeout(timer);
				done(null);
			};
		} catch (error) {
			if (error instanceof DOMException && error.name === 'InvalidStateError') release();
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
	/** Check and update in one transaction so a newer edit cannot be removed by an old response. */
	async settle(one: Waiting, tries?: number): Promise<boolean> {
		const saved = await use<Waiting | undefined>('waiting', 'readwrite', (store) => {
			const key = [one.reader, one.key];
			const request = store.get(key);
			request.onsuccess = () => {
				if (request.result?.at !== one.at) return;
				if (tries === undefined) store.delete(key);
				else store.put({ ...request.result, tries });
			};
			return request;
		});
		return saved?.at === one.at;
	},
	forget: (reader: string) => use('waiting', 'readwrite', (s) => s.delete(ofReader(reader)))
};
