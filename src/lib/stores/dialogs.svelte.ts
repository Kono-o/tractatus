import type { AuthorRef, EssayCard, Favorite, LogCard, Ref, ReportKind } from '$lib/api/schema';
import type { Shared } from '$lib/share';

export interface LogTarget {
	bookId: string;
	title: string;
	bookAuthor: string | null;
	coverUrl: string | null;
}

export type Step = 'you' | 'books' | 'goal' | 'people' | 'recovery';
/** For somebody who has been here before: only what is still missing, and what must not get lost over it. */
export interface Unfinished { steps: Step[]; bio: string; link: string; favorites: Favorite[] }

export type About = { author: AuthorRef } & ({ kind: 'essay'; item: EssayCard } | { kind: 'log'; item: LogCard });

/** Sheets that any page can open. The layout renders one of each. */
class Dialogs {
	/** Why the reader is being asked to sign in; null when closed. `join` is for someone who has no account yet. */
	signIn = $state<{ reason: string; join?: boolean } | null>(null);
	log = $state<{ book: LogTarget; existing: LogCard | null; reading: boolean } | null>(null);
	/** Choosing a book first, for actions that start without one. */
	pick = $state<{ title: string; onpick: (book: LogTarget) => void } | null>(null);
	/** Which lists a book belongs in. */
	lists = $state<LogTarget | null>(null);
	/** The jump-to-anything box. */
	search = $state(false);
	/** Sending a page to somebody. Opened by `share`. */
	share = $state.raw<Shared | null>(null);
	/** Sending something to other readers here. */
	send = $state.raw<Ref | null>(null);
	/** Beginning a conversation. */
	newChat = $state(false);
	/** Everything else that can be done with an essay or a review. */
	more = $state.raw<About | null>(null);
	/** Whom the reader is about to block. */
	block = $state.raw<AuthorRef | null>(null);
	report = $state<{ kind: ReportKind; id: string; what: string } | null>(null);
	/** The first few minutes of an account, or what was left out of them. */
	welcome = $state.raw<'new' | Unfinished | null>(null);
	/** Offered when signing up ends without one, and again from settings. */
	recovery = $state(false);
	/** What works without a connection, and what waits for one. */
	offline = $state(false);
	/** Asked before a session ends, and from where. */
	signOut = $state(false);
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

	/** What only somebody with an account can have open. It must not come back with the next one. */
	forget(): void {
		this.signOut = this.recovery = this.newChat = this.offline = this.search = false;
		this.pick = this.share = null;
		this.welcome = null;
		this.lists = this.block = this.send = null;
		// What was written in it is kept for whoever wrote it.
		this.log = this.more = this.report = null;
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

	closeAll(): void {
		for (const close of [...this.#open].reverse()) close();
	}
}

export const dialogs = new Dialogs();
