import { ENDPOINTS, GROUPS, type Endpoint, type EndpointId, type Group } from './v1';

/** The pages under /developers, in the order they are read. The last part of a reference page's address is its group. */
export const DOCS = '/developers';

export type Hue = 'sky' | 'lilac' | 'sage' | 'apricot' | 'butter' | 'rose';
export interface Part {
	slug: string;
	href: string;
	name: Group;
	about: string;
	hue: Hue;
	calls: { id: EndpointId; endpoint: Endpoint }[];
}

const HUES: Record<Group, Hue> = { Diary: 'butter', Shelf: 'sage', Essays: 'lilac', Lists: 'apricot', Account: 'sage', People: 'rose', Public: 'sky', Batch: 'lilac' };

export const GUIDES = [
	{ href: DOCS, name: 'Start here' },
	{ href: `${DOCS}/keys`, name: 'Keys' },
	{ href: `${DOCS}/basics`, name: 'How it behaves' },
	{ href: `${DOCS}/examples`, name: 'Things to make' }
];

export const PARTS: Part[] = (Object.entries(GROUPS) as [Group, string][]).map(([name, about]) => ({
	slug: name.toLowerCase(), href: `${DOCS}/${name.toLowerCase()}`, name, about, hue: HUES[name],
	calls: (Object.entries(ENDPOINTS) as [EndpointId, Endpoint][]).filter(([, e]) => e.group === name).map(([id, endpoint]) => ({ id, endpoint }))
}));

export const PAGES: { href: string; name: string }[] = [...GUIDES, ...PARTS];
export const callHref = (id: EndpointId) => `${DOCS}/${ENDPOINTS[id].group.toLowerCase()}#${id}`;
