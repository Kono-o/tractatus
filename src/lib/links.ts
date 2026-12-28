import { normalizeOlid } from '$lib/api/books';

/** Every internal address in one place. The `@` keeps usernames from ever shadowing a page. */
export const profileHref = (username: string) => `/@${encodeURIComponent(username)}`;
export const essayHref = (username: string, slug: string) => `${profileHref(username)}/${encodeURIComponent(slug)}`;
export const reviewHref = (username: string, bookId: string) => `${profileHref(username)}/book/${normalizeOlid(bookId) ?? ''}`;
export const bookHref = (bookId: string) => `/book/${normalizeOlid(bookId) ?? ''}`;
export const listHref = (username: string, slug: string) => `${profileHref(username)}/list/${encodeURIComponent(slug)}`;
export const authorHref = (authorId: string) => `/author/${authorId}`;
export const tagHref = (tag: string) => `/tag/${encodeURIComponent(tag)}`;
export const yearHref = (year: number | string) => `/year/${year}`;
/** For others, once its reader has made it one. */
export const sharedYearHref = (username: string, year: number) => `${profileHref(username)}/year/${year}`;
export const editHref = (id: string) => `/write/${id}`;
export const editListHref = (slug: string) => `/lists/${encodeURIComponent(slug)}/edit`;

export function searchHref(query: string, scope = 'books', sort = ''): string {
	const params = new URLSearchParams();
	if (query.trim()) params.set('q', query.trim().slice(0, 200));
	if (scope !== 'books') params.set('in', scope);
	if (sort && scope === 'books') params.set('sort', sort);
	const text = params.toString();
	return text ? `/search?${text}` : '/search';
}
