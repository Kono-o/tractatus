import type { AuthorRef, Notice } from './api/schema';

/** Several notices that say the same thing, told once: the newest of them, and whoever else did it. */
export interface News extends Notice {
	others: AuthorRef[];
}

/**
 * Ten people liking one essay is one piece of news, and so is one person following twice. What was
 * said in words always stands alone.
 */
export function gather(notices: Notice[]): News[] {
	const told = new Map<string, News>();
	const news: News[] = [];
	for (const notice of notices) {
		const about = notice.kind === 'like' ? `like ${notice.owner} ${notice.slug ?? notice.bookId}` : notice.kind === 'follow' ? `follow ${notice.actor.userId}` : null;
		const known = about && told.get(about);
		if (!known) {
			const item: News = { ...notice, others: [] };
			news.push(item);
			if (about) told.set(about, item);
			continue;
		}
		known.read &&= notice.read;
		if (![known.actor, ...known.others].some((p) => p.userId === notice.actor.userId)) known.others.push(notice.actor);
	}
	return news;
}

/** What comes after the first name: "and bertrand", "and 4 others". */
export const company = ({ others }: News): string =>
	!others.length ? '' : others.length === 1 ? ` and @${others[0].username}` : ` and ${others.length} others`;
