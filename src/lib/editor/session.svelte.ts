/**
 * One essay being edited: what is on screen, what the server has, and how the first becomes the
 * second. It has no opinion about UI, so the rules that keep people from losing work can be tested.
 *
 *   - Every edit is copied to this device at once, and to the server after a pause.
 *   - Saves are strictly one at a time. Edits made during one are picked up by the next.
 *   - Every save names the revision it was based on. A mismatch stops and asks; it never overwrites.
 *   - A published essay is not autosaved: readers would watch it change mid-sentence. It stays a
 *     device copy until the writer presses Update.
 */
import type { EssayWrite } from '$lib/api/mutations';
import type { EssayConflict, EssayCover, OwnEssay, Result, SaveEssayResult } from '$lib/api/schema';
import { ApiError, errorMessage } from '$lib/api/errors';

export interface LocalCopy {
	id: string;
	title: string;
	content: string;
	/** The server revision this was typed on top of; null if the server never had it. */
	rev: number | null;
	at: number;
}

export interface CopyStore {
	read(id: string): LocalCopy | null;
	write(copy: LocalCopy): boolean;
	clear(id: string): void;
}

export type SaveState = 'saved' | 'dirty' | 'saving' | 'offline' | 'error' | 'conflict';

export interface SessionDeps {
	save(write: EssayWrite): Promise<SaveEssayResult>;
	/** Look up the actual visibility before resolving a conflicting create. */
	existing?(id: string): Promise<OwnEssay | null>;
	copies: CopyStore;
	saveCover?(id: string, cover: EssayCover | null): Promise<Result<object>>;
	/** Called once, when a new essay first exists on the server. */
	onCreated?(id: string): void;
	autosaveMs?: number;
	retryMs?: number;
}

export class EssaySession {
	readonly id: string;
	title = $state('');
	content = $state('');
	status = $state<SaveState>('saved');
	message = $state<string | null>(null);
	isPublic = $state(false);
	/** Publish may have succeeded even though the response never came back. */
	publicationUnknown = $state(false);
	slug = $state('');
	publishedAt = $state<string | null>(null);
	savedAt = $state<string | null>(null);
	tags = $state.raw<string[]>([]);
	summary = $state('');
	cover = $state.raw<EssayCover | null>(null);
	conflict = $state<EssayConflict | null>(null);
	/** A newer copy found on this device when the essay was opened. */
	recovered = $state<LocalCopy | null>(null);
	/** False when the browser refused to keep a device copy (storage full or blocked). */
	backedUp = $state(true);
	/** Bumped when content is replaced from outside the editor, so the editor reloads it. */
	contentVersion = $state(0);

	exists = $state(false);
	/** A local edit to an essay now missing on the server needs consent before recreation. */
	missingRev = $state<number | null>(null);
	#rev: number | null = null;
	#base = $state.raw({ title: '', content: '' });
	#deps: SessionDeps;
	#timer: ReturnType<typeof setTimeout> | undefined;
	#running: Promise<boolean> | null = null;
	#closed = false;
	#deleting = false;
	/** Sent, and never answered. It may have arrived all the same. */
	#unsure: { title: string; content: string } | null = null;
	/** A cover chosen before there was an essay to put it on. */
	#coverDue = false;
	#coverWrite: Promise<void> | null = null;

	readonly dirty = $derived(this.title !== this.#base.title || this.content !== this.#base.content);
	readonly empty = $derived(!this.title.trim() && !this.content.trim());

	constructor(essay: OwnEssay | { id: string }, deps: SessionDeps) {
		this.id = essay.id;
		this.#deps = deps;
		if ('content' in essay) {
			this.exists = true;
			this.title = essay.title;
			this.content = essay.content;
			this.#base = { title: essay.title, content: essay.content };
			this.#rev = essay.rev;
			this.isPublic = essay.isPublic;
			this.slug = essay.slug;
			this.publishedAt = essay.publishedAt;
			this.savedAt = essay.updatedAt;
			this.tags = essay.tags ?? [];
			this.summary = essay.summary ?? '';
			this.cover = essay.cover ?? null;
		}
		const copy = deps.copies.read(this.id);
		if (!copy) return;
		if (copy.title === this.title && copy.content === this.content) {
			deps.copies.clear(this.id);
		} else if (!this.exists) {
			this.missingRev = copy.rev;
			this.#adopt(copy);
		} else if (copy.rev === this.#rev) {
			// Typed on top of exactly what the server still has: simply unfinished work.
			this.#adopt(copy);
			this.recovered = { ...copy };
		} else {
			this.recovered = copy;
		}
	}

	edit(change: { title?: string; content?: string }): void {
		if (change.title !== undefined) this.title = change.title;
		if (change.content !== undefined) this.content = change.content;
		if (!this.dirty && !this.#running) {
			this.#deps.copies.clear(this.id);
			if (this.status === 'dirty') this.status = 'saved';
			return;
		}
		this.#keepCopy();
		if (this.status !== 'conflict' && this.status !== 'saving') this.status = 'dirty';
		this.#schedule();
	}

	/** Puts other text in the editor: an earlier version, a file, what was typed as markdown. */
	replace(change: { title?: string; content?: string }): void {
		this.edit(change);
		this.contentVersion++;
	}

	/** Like tags, a cover is not part of the text: it is saved at once, and takes no revision. */
	async setCover(cover: EssayCover | null): Promise<void> {
		// A slow upload must finish before a later replacement or removal reaches the server.
		while (this.#coverWrite) await this.#coverWrite.catch(() => {});
		if (this.#deleting) throw new Error('This essay is being deleted.');
		const before = this.cover;
		this.cover = cover;
		if (!this.exists) return void (this.#coverDue = true);
		this.#coverWrite = this.#writeCover(cover);
		try {
			await this.#coverWrite;
			this.#coverDue = false;
		} catch (error) {
			this.cover = before;
			throw error;
		} finally {
			this.#coverWrite = null;
		}
	}

	async #writeCover(cover: EssayCover | null): Promise<void> {
		const result = await this.#deps.saveCover?.(this.id, cover);
		if (result && !result.ok) throw new Error(result.message);
	}

	async #flushCover(): Promise<boolean> {
		if (!this.#coverDue || this.#deleting) return true;
		try {
			await this.setCover(this.cover);
			this.status = this.dirty ? 'dirty' : 'saved';
			this.message = null;
			return true;
		} catch (error) {
			this.status = 'error';
			this.message = 'The text was saved, but the cover could not be saved. ' + errorMessage(error);
			return false;
		}
	}

	/** Resolves true when this save succeeds. Later edits can still be dirty. */
	async save(options: { isPublic?: boolean } = {}): Promise<boolean> {
		clearTimeout(this.#timer);
		// Wait out a save in flight: its response carries the revision this one must name.
		while (this.#running) await this.#running;
		if (this.#closed || this.#deleting || this.conflict || this.missingRev !== null) return false;
		// An autosave or close queued behind Publish must never update the public text.
		if (options.isPublic === undefined && (this.isPublic || this.publicationUnknown)) return !this.dirty;
		if (!this.exists && this.empty) return true;
		const unchanged = !this.dirty && this.exists && (options.isPublic === undefined || options.isPublic === this.isPublic);
		if (unchanged && !this.#coverDue) return true;
		this.#running = unchanged ? this.#flushCover() : this.#send(options);
		try {
			return await this.#running;
		} finally {
			this.#running = null;
			// The writer kept typing while that was in the air.
			if (this.dirty && this.status === 'saved') {
				this.status = 'dirty';
				this.#schedule();
			}
		}
	}

	async #send(options: { isPublic?: boolean }): Promise<boolean> {
		const sent = { title: this.title, content: this.content };
		this.status = 'saving';
		this.message = null;
		let result: SaveEssayResult;
		try {
			result = await this.#deps.save({
				id: this.id,
				exists: this.exists,
				...sent,
				isPublic: options.isPublic,
				// Revisions start at zero. A create may insert, but must never silently update an existing id.
				expectedRev: this.#rev ?? -1
			});
		} catch (error) {
			this.#unsure = sent;
			if (options.isPublic && !this.isPublic) this.publicationUnknown = true;
			const offline = error instanceof ApiError && error.kind === 'offline';
			this.status = offline ? 'offline' : 'error';
			this.message = errorMessage(error);
			if (offline || (error instanceof ApiError && error.kind === 'server')) this.#schedule(this.#deps.retryMs ?? 15_000);
			return false;
		}

		if (this.#closed) return false;

		if (!result.ok) {
			const lost = this.#unsure;
			this.#unsure = null;
			if (result.error === 'conflict' && !this.exists) {
				// A stale ?new link or an earlier create whose acknowledgement got lost.
				const current = await this.#deps.existing?.(this.id).catch(() => null);
				if (!current || current.rev !== result.serverRev) {
					this.status = 'error';
					this.message = 'This essay already exists. Reopen it to check the saved version.';
					return false;
				}
				this.exists = true;
				this.isPublic = current.isPublic;
				this.slug = current.slug;
				this.tags = current.tags ?? [];
				this.summary = current.summary ?? '';
				this.publishedAt = current.publishedAt;
				this.savedAt = current.updatedAt;
				if (!lost || current.isPublic || lost.title.trim() !== current.title.trim() || lost.content !== current.content) {
					this.#coverDue = false;
				}
				if (!this.#coverDue) this.cover = current.cover ?? null;
				this.#deps.onCreated?.(this.id);
			}
			if (result.error === 'conflict' && lost && !this.isPublic && lost.title.trim() === result.serverTitle.trim() && lost.content === result.serverContent) {
				// What is there is their own, from the time nobody answered.
				this.#base = lost;
				this.#rev = result.serverRev;
				return this.#send(options);
			}
			if (result.error === 'conflict') {
				this.conflict = result;
				this.status = 'conflict';
			} else {
				this.status = 'error';
				if (result.error === 'rate_limited') this.#schedule(this.#deps.retryMs ?? 15_000);
			}
			this.message = result.message;
			return false;
		}

		const created = !this.exists;
		this.#unsure = null;
		this.exists = true;
		this.#base = sent;
		this.#rev = result.rev;
		this.slug = result.slug;
		this.publicationUnknown = false;
		this.isPublic = result.isPublic;
		this.publishedAt = result.publishedAt;
		this.savedAt = result.updatedAt;
		this.status = 'saved';
		this.recovered = null;
		// A second tab may have written a newer copy while this save was in flight.
		const copy = this.#deps.copies.read(this.id);
		if (!copy || (copy.title === this.title && copy.content === this.content)) {
			if (this.dirty) this.#keepCopy();
			else this.#deps.copies.clear(this.id);
		}
		if (created) this.#deps.onCreated?.(this.id);
		return this.#flushCover();
	}

	/** Someone else's edit reached the server first. Keep one; the other is gone on purpose. */
	async resolve(choice: 'mine' | 'theirs'): Promise<void> {
		const conflict = this.conflict;
		if (!conflict) return;
		this.conflict = null;
		this.recovered = null;
		this.message = null;
		this.#rev = conflict.serverRev;
		this.#base = { title: conflict.serverTitle, content: conflict.serverContent };
		if (choice === 'theirs') {
			this.#replace(conflict.serverTitle, conflict.serverContent);
			this.#deps.copies.clear(this.id);
			this.savedAt = conflict.serverUpdatedAt;
			this.status = 'saved';
		} else {
			this.status = 'dirty';
			await this.save({ isPublic: this.isPublic });
		}
	}

	/** Answers the "unsaved work on this device" notice. */
	settleRecovered(choice: 'device' | 'server'): void {
		const copy = this.recovered;
		if (!copy) return;
		this.recovered = null;
		if (choice === 'device') {
			this.#adopt(copy);
			this.#keepCopy();
			this.#schedule();
		} else {
			this.#replace(this.#base.title, this.#base.content);
			this.#deps.copies.clear(this.id);
			this.status = 'saved';
		}
	}

	async restoreDraft(): Promise<boolean> {
		if (this.missingRev === null || this.#closed || this.#deleting) return false;
		this.missingRev = null;
		this.#keepCopy();
		return this.save();
	}

	/** Leaving the page. Drafts are flushed; a published essay keeps its device copy. */
	async close(): Promise<void> {
		clearTimeout(this.#timer);
		while (this.#running) await this.#running;
		if (!this.isPublic && this.dirty) await this.save();
		this.#closed = true;
		clearTimeout(this.#timer);
	}

	/** Wait for a pending create before deciding whether there is a server copy to delete. */
	async remove(erase: (id: string) => Promise<void>): Promise<void> {
		if (this.#deleting || this.#closed) throw new Error('This essay is already closing.');
		this.#deleting = true;
		clearTimeout(this.#timer);
		try {
			while (this.#running) await this.#running;
			if (this.conflict) throw new Error('Choose which version to keep before deleting this essay.');
			if (!this.exists && this.#unsure && this.#deps.existing) {
				const current = await this.#deps.existing(this.id);
				if (current && (current.isPublic || current.rev !== 0 || current.title.trim() !== this.#unsure.title.trim() || current.content !== this.#unsure.content)) {
					throw new Error('Reopen the essay to check the saved version before deleting it.');
				}
				if (!current) this.#unsure = null;
			}
			if (this.#coverWrite) await this.#coverWrite.catch(() => {});
			// A lost response can mean that the server created the draft anyway.
			if (this.exists || this.#unsure) await erase(this.id);
			this.#closed = true;
			this.#deps.copies.clear(this.id);
		} finally {
			this.#deleting = false;
			if (!this.#closed && this.dirty) this.#schedule();
		}
	}

	#adopt(copy: LocalCopy): void {
		this.#replace(copy.title, copy.content);
		if (this.dirty) this.status = 'dirty';
	}

	#replace(title: string, content: string): void {
		this.title = title;
		this.content = content;
		this.contentVersion++;
	}

	#keepCopy(): void {
		if (this.#closed) return;
		this.backedUp = this.#deps.copies.write({
			id: this.id,
			title: this.title,
			content: this.content,
			rev: this.#rev ?? this.missingRev,
			at: Date.now()
		});
	}

	#schedule(ms = this.#deps.autosaveMs ?? 1500): void {
		clearTimeout(this.#timer);
		if (this.#closed || this.#deleting || this.isPublic || this.publicationUnknown || this.conflict) return;
		this.#timer = setTimeout(() => void this.save(), ms);
	}
}
