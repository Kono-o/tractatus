import type { LogCard, ReportKind } from '$lib/api/schema';

export interface LogTarget {
	bookId: string;
	title: string;
	bookAuthor: string | null;
	coverUrl: string | null;
}

/** Sheets that any page can open. The layout renders one of each. */
class Dialogs {
	/** Why the reader is being asked to sign in; null when closed. */
	signIn = $state<{ reason: string } | null>(null);
	log = $state<{ book: LogTarget; existing: LogCard | null; reading: boolean } | null>(null);
	/** Choosing a book first, for actions that start without one. */
	pick = $state<{ title: string; onpick: (book: LogTarget) => void } | null>(null);
	/** Which lists a book belongs in. */
	lists = $state<LogTarget | null>(null);
	/** The jump-to-anything box. */
	search = $state(false);
	report = $state<{ kind: ReportKind; id: string; what: string } | null>(null);
	/** The first few minutes of an account. */
	welcome = $state(false);
	/** Offered when signing up ends without one, and again from settings. */
	recovery = $state(false);
	/** Bumped whenever the reader's own logs change, for pages that show them. */
	logsRevision = $state(0);

	#open = new Set<() => void>();

	requireSignIn(signedIn: boolean, reason: string): boolean {
		if (signedIn) return true;
		this.signIn = { reason };
		return false;
	}

	editLog(book: LogTarget, existing: LogCard | null = null, reading = false): void {
		const { bookId, title, bookAuthor, coverUrl } = book;
		this.log = { book: { bookId, title, bookAuthor, coverUrl }, existing, reading };
	}

	/** "Log a book" from a menu: find it, then fill in the rest. */
	pickAndLog(signedIn: boolean, reading = false): void {
		if (!this.requireSignIn(signedIn, 'Sign in to keep a record of what you read.')) return;
		this.pick = {
			title: reading ? 'What are you reading?' : 'Which book?',
			onpick: (book) => this.editLog(book, null, reading)
		};
	}

	/** Open sheets register how to close themselves, for Android's Back button. */
	register(close: () => void): () => void {
		this.#open.add(close);
		return () => this.#open.delete(close);
	}

	/** Something is open over the page. */
	get busy(): boolean {
		return this.#open.size > 0;
	}

	closeTop(): boolean {
		const top = [...this.#open].at(-1);
		top?.();
		return Boolean(top);
	}
}

export const dialogs = new Dialogs();
