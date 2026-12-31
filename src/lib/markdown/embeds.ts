/**
 * What an address standing alone on a line turns into. Nothing here is stored: the essay keeps the
 * plain address, so it still means something to every other program that reads markdown.
 */
import { furnish } from '$lib/binding';
import { cloth, fit } from '$lib/cloth';
import { escapeHtml, safeHref, safeImage } from './grammar';

export interface Embed {
	/** Whose it is, for "Play on …". */
	name: string;
	/** A video waits to be pressed. A player and a post load once they are near the screen. */
	kind: 'video' | 'player' | 'post' | 'audio' | 'film';
	/** `{theme}` becomes light or dark. */
	src: string;
	/** Width over height, or else a height in pixels. */
	ratio?: number;
	height?: number;
	image?: string;
}

/** Everywhere a frame may come from. The content policy in svelte.config.js has the same list. */
export const FRAME_HOSTS = [
	'www.youtube-nocookie.com', 'player.vimeo.com', 'www.loom.com', 'www.tiktok.com', 'open.spotify.com', 'embed.music.apple.com', 'embed.podcasts.apple.com',
	'w.soundcloud.com', 'widget.deezer.com', 'embed.tidal.com', 'platform.twitter.com', 'www.instagram.com', 'archive.org', 'codepen.io', 'www.figma.com'
];

/** "1h2m3s", "90" or "90s" as seconds. */
function seconds(text: string | null): number {
	const [, h = 0, m = 0, s = 0] = /^(?:(\d+)h)?(?:(\d+)m)?(?:(\d+)s?)?$/.exec(text ?? '') ?? [];
	return Number(h) * 3600 + Number(m) * 60 + Number(s);
}

type Reader = (url: URL, path: string) => Embed | null;

function youtube(url: URL, path: string): Embed | null {
	const id = url.hostname === 'youtu.be' ? path.slice(1) : path === '/watch' ? url.searchParams.get('v') : /^\/(?:shorts|embed|live|v)\/([^/]+)/.exec(path)?.[1];
	const list = url.searchParams.get('list');
	const base = { name: 'YouTube', kind: 'video' as const, ratio: path.startsWith('/shorts/') ? 9 / 16 : 16 / 9 };
	if (id && /^[\w-]{11}$/.test(id)) {
		const start = seconds(url.searchParams.get('t') ?? url.searchParams.get('start'));
		return { ...base, src: `https://www.youtube-nocookie.com/embed/${id}?autoplay=1&rel=0${start ? `&start=${start}` : ''}`, image: `https://i.ytimg.com/vi/${id}/hqdefault.jpg` };
	}
	return list && /^[\w-]+$/.test(list) ? { ...base, src: `https://www.youtube-nocookie.com/embed/videoseries?list=${list}&autoplay=1` } : null;
}
function apple(name: string, host: string): Reader {
	return (url, path) => (/^\/[a-z]{2}\/(album|song|playlist|station|music-video|podcast)\//.test(path)
		? { name, kind: 'player', src: `https://${host}${path}?${url.searchParams.has('i') ? `i=${encodeURIComponent(url.searchParams.get('i')!)}&` : ''}theme={theme}`, height: url.searchParams.has('i') || path.includes('/song/') ? 175 : 450 }
		: null);
}
function post(): Reader {
	return (_url, path) => {
		const id = /^\/\w+\/status(?:es)?\/(\d+)/.exec(path)?.[1];
		return id ? { name: 'X', kind: 'post', src: `https://platform.twitter.com/embed/Tweet.html?id=${id}&dnt=true&theme={theme}`, height: 320 } : null;
	};
}
const from = (pattern: RegExp, make: (match: RegExpExecArray, url: URL) => Embed): Reader => (url, path) => {
	const match = pattern.exec(path);
	return match && make(match, url);
};

const HOSTS: Record<string, Reader> = {
	'youtube.com': youtube, 'm.youtube.com': youtube, 'music.youtube.com': youtube, 'youtu.be': youtube, 'youtube-nocookie.com': youtube,
	'vimeo.com': from(/^\/(?:channels\/\w+\/|video\/)?(\d+)(?:\/([0-9a-f]+))?/, ([, id, key]) => ({ name: 'Vimeo', kind: 'video', src: `https://player.vimeo.com/video/${id}?autoplay=1&dnt=1${key ? `&h=${key}` : ''}`, ratio: 16 / 9 })),
	'loom.com': from(/^\/(?:share|embed)\/([0-9a-f]{32})/, ([, id]) => ({ name: 'Loom', kind: 'video', src: `https://www.loom.com/embed/${id}?autoplay=1`, ratio: 16 / 10 })),
	'tiktok.com': from(/^\/@[\w.-]+\/video\/(\d+)/, ([, id]) => ({ name: 'TikTok', kind: 'video', src: `https://www.tiktok.com/player/v1/${id}?autoplay=1`, ratio: 9 / 16 })),
	'open.spotify.com': from(/^\/(?:intl-[a-z-]+\/)?(track|album|playlist|artist|episode|show)\/(\w+)/, ([, what, id]) => ({
		name: 'Spotify', kind: 'player', src: `https://open.spotify.com/embed/${what}/${id}`, height: what === 'track' || what === 'episode' || what === 'show' ? 152 : 352
	})),
	'music.apple.com': apple('Apple Music', 'embed.music.apple.com'),
	'podcasts.apple.com': apple('Apple Podcasts', 'embed.podcasts.apple.com'),
	'soundcloud.com': from(/^\/(?!discover|search|you\b|stream|upload|pages)[\w-]+\/(sets\/)?[\w-]+/, ([path, set]) => ({
		name: 'SoundCloud', kind: 'player', src: `https://w.soundcloud.com/player/?url=${encodeURIComponent(`https://soundcloud.com${path}`)}&color=%235f51ad&show_teaser=false&show_reposts=false`, height: set ? 380 : 166
	})),
	'deezer.com': from(/^\/(?:[a-z]{2}\/)?(track|album|playlist|artist|episode|show)\/(\d+)/, ([, what, id]) => ({
		name: 'Deezer', kind: 'player', src: `https://widget.deezer.com/widget/{theme}/${what}/${id}`, height: what === 'track' || what === 'episode' ? 150 : 300
	})),
	'tidal.com': from(/^\/(?:browse\/)?(track|album|playlist)\/([\w-]+)/, ([, what, id]) => ({ name: 'TIDAL', kind: 'player', src: `https://embed.tidal.com/${what}s/${id}`, height: what === 'track' ? 120 : 400 })),
	'x.com': post(), 'twitter.com': post(), 'mobile.twitter.com': post(),
	'instagram.com': from(/^\/(?:[\w.]+\/)?(?:p|reel|tv)\/([\w-]+)/, ([, id]) => ({ name: 'Instagram', kind: 'post', src: `https://www.instagram.com/p/${id}/embed/captioned/`, height: 640 })),
	'archive.org': from(/^\/details\/([\w.-]+)/, ([, id]) => ({ name: 'the Internet Archive', kind: 'player', src: `https://archive.org/embed/${id}`, ratio: 16 / 10 })),
	'codepen.io': from(/^\/([\w-]+)\/(?:pen|full|details)\/(\w+)/, ([, who, id]) => ({ name: 'CodePen', kind: 'player', src: `https://codepen.io/${who}/embed/${id}?default-tab=result&theme-id={theme}`, height: 420 })),
	'figma.com': from(/^\/(?:file|design|proto|board)\/\w+/, (_m, url) => ({ name: 'Figma', kind: 'player', src: `https://www.figma.com/embed?embed_host=share&url=${encodeURIComponent(url.href)}`, ratio: 16 / 10 }))
};

export function embedOf(address: string): Embed | null {
	if (!/^https?:\/\/\S+$/.test(address) || !URL.canParse(address)) return null;
	const url = new URL(address);
	const path = url.pathname.replace(/\/+$/, '') || '/';
	const host = url.hostname.replace(/^www\./, '');
	const found = Object.hasOwn(HOSTS, host) ? HOSTS[host](url, path) : null;
	if (found) return found;
	if (url.protocol !== 'https:') return null;
	const rawName = /[^/]*$/.exec(path)?.[0] ?? '';
	const decodeName = () => {
		try {
			return decodeURIComponent(rawName.replace(/%(?![0-9a-f]{2})/gi, '%25'));
		} catch {
			return rawName;
		}
	};
	if (/\.(mp3|m4a|ogg|oga|opus|wav|flac)$/i.test(path)) return { name: decodeName(), kind: 'audio', src: url.href, height: 54 };
	if (/\.(mp4|webm|m4v|mov)$/i.test(path)) return { name: decodeName(), kind: 'film', src: url.href, ratio: 16 / 9 };
	return null;
}

/** Works before any script has run, and where none ever will: at worst it is a link. */
export function embedHtml(address: string): string {
	const embed = embedOf(address);
	if (!embed) return '';
	const { name, kind, src, ratio, height, image } = embed;
	const shape = ratio ? `--ratio:${+ratio.toFixed(4)}` : `--height:${height}px`;
	const open = `<div class="embed embed--${kind}${ratio && ratio < 1 ? ' embed--tall' : ''}" data-embed="${escapeHtml(address)}" style="${shape}">`;
	if (kind === 'audio') return `${open}<audio controls preload="none" src="${escapeHtml(src)}" aria-label="${escapeHtml(name)}"></audio></div>`;
	if (kind === 'film') return `${open}<video controls playsinline preload="metadata" src="${escapeHtml(src)}" aria-label="${escapeHtml(name)}"></video></div>`;
	const picture = image ? `<img src="${escapeHtml(image)}" alt="" loading="lazy" decoding="async" referrerpolicy="no-referrer">` : '';
	const says = kind === 'video' ? 'Play on' : kind === 'post' ? 'Read on' : 'Open on';
	return `${open}<a href="${escapeHtml(address)}" target="_blank" rel="noopener noreferrer nofollow ugc">${picture}<span>${says} ${escapeHtml(name)}</span></a></div>`;
}

export interface Card {
	href: string;
	title: string;
	/** For a book, its author. */
	description: string;
	image: string | null;
}

/** A cloth binding, as in Cover.svelte. */
export function clothHtml(title: string, author: string): string {
	const { paper, ink, pale, deep, stamp } = cloth(title);
	return (
		`<span class="plain ${stamp} stamp-${stamp}" style="--paper:${paper};--print:${ink};--pale:${pale};--deep:${deep};--fit:${(100 * fit(title)).toFixed(1)}cqi">` +
		`<b data-letter="${escapeHtml(title.match(/[\p{L}\p{N}]/u)?.[0] ?? '')}"><span>${escapeHtml(title)}</span></b>${author ? `<em>${escapeHtml(author)}</em>` : ''}</span>`
	);
}

/** The same book that Cover.svelte shows, for where there is nothing but HTML. */
function bookHtml(title: string, author: string, src: string): string {
	const { style, whole, under, on } = furnish(title);
	const things = (names: string[]) => names.map((name) => `<i class="${name}"></i>`).join('');
	const front = src ? `<img src="${escapeHtml(src)}" alt="" loading="lazy" decoding="async" referrerpolicy="no-referrer">` : clothHtml(title, author);
	return `<span class="tome${whole && ` ${whole}`}" style="${style}" aria-hidden="true">${things(under)}<span class="board">${front}${things(on)}</span></span>`;
}

/** What a page here is, by its address: an essay, a review and so on, and whose. */
function ownPage(href: string): { kind: 'book' | 'reader' | 'essay' | 'review' | 'list' | 'comment'; says: string; quoted: boolean } | null {
	if (href.startsWith('/book/')) return { kind: 'book', says: '', quoted: false };
	const [, name, rest = '', hash = ''] = /^\/@([\w-]+)\/?([^#?]*)[^#]*(#.*)?$/.exec(href) ?? [];
	if (!name) return null;
	if (hash.startsWith('#comment-')) return { kind: 'comment', says: 'Comment', quoted: true };
	const kind = !rest ? 'reader' : rest.startsWith('book/') ? 'review' : rest.startsWith('list/') ? 'list' : 'essay';
	const says = { reader: 'Reader', review: `Review by @${name}`, list: `List by @${name}`, essay: `Essay by @${name}` }[kind];
	return { kind, says, quoted: hash.startsWith('#q=') };
}

/** A link with its picture: a page somewhere else, or a book, an essay or anything else here. */
export function cardHtml({ href, title, description, image }: Card): string {
	const to = safeHref(href);
	if (!to) return escapeHtml(title);
	const outside = /^https?:/i.test(to);
	const src = image && safeImage(image);
	const own = outside ? null : ownPage(to);
	const site = own ? own.says : outside && URL.canParse(to) ? new URL(to).hostname.replace(/^www\./, '') : '';
	const book = own?.kind === 'book' || own?.kind === 'review' || (own?.kind === 'list' && Boolean(src));
	const look = book ? ' link-card--book' : own?.kind === 'reader' && src ? ' link-card--face' : src && !own?.quoted ? ' link-card--pictured' : '';
	return (
		`<a class="link-card${look}${own?.quoted ? ' link-card--quoted' : ''}" href="${escapeHtml(to)}"${outside ? ' target="_blank" rel="noopener noreferrer nofollow ugc"' : ''}>` +
		`<span class="says"><b>${escapeHtml(title || site || to)}</b>${description ? `<span>${escapeHtml(description)}</span>` : ''}${site ? `<small>${escapeHtml(site)}</small>` : ''}</span>` +
		`${book ? bookHtml(title, own?.kind === 'book' ? description : '', src || '') : src && look ? `<img src="${escapeHtml(src)}" alt="" loading="lazy" decoding="async" referrerpolicy="no-referrer">` : ''}</a>`
	);
}
