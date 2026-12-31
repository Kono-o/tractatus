/** What a page says about itself, for a link card. */
import { lookup as resolve, type LookupAddress } from 'node:dns';
import http from 'node:http';
import https from 'node:https';
import { BlockList, isIP } from 'node:net';
import { decodeEntities } from '$lib/markdown/grammar';

export interface PageInfo {
	href: string;
	title: string;
	description: string;
	image: string | null;
}

/** Addresses that are not out on the internet. Nobody gets to look at them through this server. */
const inside = new BlockList();
for (const [net, bits] of [['0.0.0.0', 8], ['10.0.0.0', 8], ['100.64.0.0', 10], ['127.0.0.0', 8], ['169.254.0.0', 16], ['172.16.0.0', 12], ['192.0.0.0', 24], ['192.0.2.0', 24], ['192.168.0.0', 16], ['198.18.0.0', 15], ['198.51.100.0', 24], ['203.0.113.0', 24], ['224.0.0.0', 3]] as const)
	inside.addSubnet(net, bits, 'ipv4');
for (const [net, bits] of [['::', 127], ['64:ff9b::', 96], ['100::', 64], ['2001::', 32], ['2001:db8::', 32], ['2002::', 16], ['fc00::', 7], ['fe80::', 10], ['ff00::', 8]] as const) inside.addSubnet(net, bits, 'ipv6');
export const isInside = (address: string): boolean => {
	const family = isIP(address);
	return !family || inside.check(address, family === 6 ? 'ipv6' : 'ipv4');
};

/** Checked at the moment of connecting, so a name cannot be one thing when asked and another when used. */
const publicLookup = (host: string, options: object, done: (error: Error | null, address: any, family?: number) => void) =>
	resolve(host, { ...options, all: true }, (error, found) => {
		const list = found as LookupAddress[] | undefined;
		if (error || !list?.length) return done(error ?? new Error('no address'), '');
		if (list.some(({ address }) => isInside(address))) return done(new Error('not a public address'), '');
		if ('all' in options && options.all) done(null, list);
		else done(null, list[0].address, list[0].family);
	});

const LARGEST = 400_000;

/** These say little about a video to a program that asks for its page, but answer here. */
const ASK: [RegExp, string][] = [
	[/(^|\.)(youtube\.com|youtu\.be)$/, 'https://www.youtube.com/oembed?format=json&url='],
	[/(^|\.)vimeo\.com$/, 'https://vimeo.com/api/oembed.json?url='],
	[/^open\.spotify\.com$/, 'https://open.spotify.com/oembed?url='],
	[/(^|\.)tiktok\.com$/, 'https://www.tiktok.com/oembed?url='],
	[/(^|\.)soundcloud\.com$/, 'https://soundcloud.com/oembed?format=json&url=']
];
export function describeMedia(json: string, href: string): PageInfo {
	const parsed = JSON.parse(json) as Record<string, unknown> | null;
	if (!parsed || typeof parsed !== 'object') throw new Error('invalid oembed');
	const { title, author_name, provider_name, thumbnail_url } = parsed;
	const text = (value: unknown, most: number) => words(typeof value === 'string' ? value : '', most);
	const image = typeof thumbnail_url === 'string' && thumbnail_url.startsWith('https://') && thumbnail_url.length < 1000 ? thumbnail_url : null;
	return { href, title: text(title, 160), description: [text(author_name, 80), text(provider_name, 40)].filter(Boolean).join(', '), image };
}

function read(url: URL, signal: AbortSignal, wanted = /html/i): Promise<{ to: string } | { html: string; type: string }> {
	return new Promise((give, fail) => {
		const bare = url.hostname.replace(/^\[|\]$/g, '');
		if (!/^https?:$/.test(url.protocol) || (url.port && !/^(80|443)$/.test(url.port)) || url.username || (isIP(bare) && isInside(bare))) return fail(new Error('refused'));
		const request = (url.protocol === 'https:' ? https : http).get(
			url,
			{ lookup: publicLookup as never, signal, headers: { 'user-agent': 'Mozilla/5.0 (compatible; TractatusBot/1.0; link preview)', accept: 'text/html,application/xhtml+xml', 'accept-language': 'en' } },
			(response) => {
				const { statusCode = 0, headers } = response;
				if (statusCode >= 300 && statusCode < 400 && headers.location) return response.destroy(), give({ to: headers.location });
				const type = headers['content-type'] ?? '';
				if (statusCode !== 200 || !wanted.test(type)) return response.destroy(), fail(new Error(`answered ${statusCode} ${type}`));
				const chunks: Buffer[] = [];
				let size = 0;
				let tail = '';
				let settled = false;
				const finish = () => {
					if (settled) return;
					settled = true;
					give({ html: new TextDecoder(charset(type, chunks[0]), { fatal: false }).decode(Buffer.concat(chunks)), type });
				};
				response.on('data', (chunk: Buffer) => {
					if (settled) return;
					chunks.push(chunk);
					const probe = tail + chunk.toString('latin1').toLowerCase();
					tail = probe.slice(-7);
					// Everything worth having is in the head.
					if ((size += chunk.length) > LARGEST || probe.includes('</head>')) {
						response.destroy();
						finish();
					}
				});
				response.on('end', finish);
				response.on('error', (err) => {
					if (!settled) {
						settled = true;
						fail(err);
					}
				});
			}
		);
		request.on('error', fail);
	});
}
function charset(type: string, start: Buffer | undefined): string {
	const name = /charset=["']?([\w-]+)/i.exec(type)?.[1] ?? /<meta[^>]+charset=["']?([\w-]+)/i.exec(start?.toString('latin1').slice(0, 2048) ?? '')?.[1] ?? 'utf-8';
	try {
		return new TextDecoder(name).encoding;
	} catch {
		return 'utf-8';
	}
}

const words = (text: string | undefined, most: number) => {
	const plain = decodeEntities((text ?? '').replace(/&#x([0-9a-f]{1,6});/gi, (_, n) => glyph(parseInt(n, 16))).replace(/&#(\d{1,7});/g, (_, n) => glyph(Number(n)))).replace(/\s+/g, ' ').trim();
	return plain.length > most ? `${plain.slice(0, most).replace(/\s+\S*$/, '')}…` : plain;
};
const glyph = (code: number) => (code > 31 && code < 0x110000 && (code < 0xd800 || code > 0xdfff) ? String.fromCodePoint(code) : ' ');

export function describe(html: string, href: string): PageInfo {
	const meta = new Map<string, string>();
	for (const [tag] of html.matchAll(/<meta\s[^>]*>/gi)) {
		const attribute = (name: string) => new RegExp(`\\s${name}\\s*=\\s*(?:"([^"]*)"|'([^']*)'|([^\\s>]+))`, 'i').exec(tag)?.slice(1).find((v) => v !== undefined);
		const name = (attribute('property') ?? attribute('name'))?.toLowerCase();
		const content = attribute('content');
		if (name && content && !meta.has(name)) meta.set(name, content);
	}
	const pick = (...names: string[]) => names.map((n) => meta.get(n)).find(Boolean);
	const source = decodeEntities(pick('og:image:secure_url', 'og:image', 'og:image:url', 'twitter:image', 'twitter:image:src') ?? '');
	const image = source && URL.canParse(source, href) ? new URL(source, href).href : '';
	return {
		href,
		title: words(pick('og:title', 'twitter:title') ?? /<title[^>]*>([\s\S]*?)<\/title>/i.exec(html)?.[1], 160),
		description: words(pick('og:description', 'twitter:description', 'description'), 220),
		image: image.startsWith('https://') && image.length < 1000 ? image : null
	};
}

/** Throws whenever there is nothing to say, whatever the reason. */
export async function pageInfo(address: string): Promise<PageInfo> {
	const signal = AbortSignal.timeout(6000);
	let url = new URL(address);
	const place = ASK.find(([host]) => host.test(url.hostname))?.[1];
	if (place) {
		const answer = await read(new URL(place + encodeURIComponent(address)), signal, /json/i).catch(() => null);
		if (answer && 'html' in answer) return describeMedia(answer.html, address);
	}
	for (let hops = 0; hops < 5; hops++) {
		const answer = await read(url, signal);
		if ('html' in answer) return describe(answer.html, address);
		url = new URL(answer.to, url);
	}
	throw new Error('too many redirects');
}
