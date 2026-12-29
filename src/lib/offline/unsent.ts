/** Messages written without a connection, by conversation, until they are sent. */
const PREFIX = 'tractatus:unsent:';
const place = (reader: string, chat = '') => `${PREFIX}${reader}:${chat}`;

export function keepUnsent(reader: string, chat: string, messages: readonly object[]): void {
	try {
		if (messages.length) localStorage.setItem(place(reader, chat), JSON.stringify(messages));
		else localStorage.removeItem(place(reader, chat));
	} catch {
		/* they are still on the screen */
	}
}
export function unsentIn<T>(reader: string, chat: string): T[] {
	try {
		const kept: unknown = JSON.parse(localStorage.getItem(place(reader, chat)) ?? '[]');
		return Array.isArray(kept) ? (kept as T[]) : [];
	} catch {
		return [];
	}
}
/** The conversations that have some. */
export function unsentChats(reader: string): string[] {
	try {
		return Object.keys(localStorage).filter((key) => key.startsWith(place(reader))).map((key) => key.slice(place(reader).length));
	} catch {
		return [];
	}
}
export const forgetUnsent = (reader: string): void => unsentChats(reader).forEach((chat) => keepUnsent(reader, chat, []));
