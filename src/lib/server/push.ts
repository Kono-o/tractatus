/**
 * Notifications for devices, by Web Push: the same for browsers and for the Android app. What is sent is
 * encrypted for one device (RFC 8291), so Google, Mozilla, Apple and Microsoft, who carry it, cannot read
 * it. Each request is signed with our key (RFC 8292), and a device only listens to that one.
 */
import { createCipheriv, createECDH, createHmac, createPrivateKey, randomBytes, sign, timingSafeEqual } from 'node:crypto';
import type { AuthorRef, Notice, Ref } from '$lib/api/schema';
import { noticeHref } from '$lib/notices';
import type { News } from '$lib/push';
import { NAMES } from '$lib/refs';

export interface Device {
	endpoint: string;
	key: string;
	secret: string;
}
type Told = { actor: AuthorRef; title: string | null; body: string | null };
type Said = Told & { chat: string; group: boolean; what: Ref['kind'] | null; asked: boolean;
	/** What hangs on it is called that, and there are so many. Not told before 0024. */
	about?: string | null; many?: number };
/** As `push_notifications`, `push_message` and `push_message_like` in the database put it. */
export type What =
	| (Said & { kind: 'message' })
	| (Said & { kind: 'message_like' })
	| (Told & Pick<Notice, 'slug' | 'bookId' | 'owner' | 'commentId'> & { kind: Notice['kind']; mine: boolean });

const clip = (text: string, max: number) => (text.length > max ? `${text.slice(0, max - 1).trimEnd()}…` : text);

/** "a book: Ethics", or "3 things". */
const attached = ({ what, about, many = 1 }: Said) => (many > 1 ? `${many} things` : `${NAMES[what ?? 'book'] ?? 'something'}${about ? `: ${about}` : ''}`);

/** In words. `origin` is where the pictures are. Null for a kind that this version knows nothing of. */
export function tell(what: What, origin: string): News | null {
	const { actor } = what;
	const who = `@${actor.username}`;
	const face = actor.avatarUrl || `${origin}/api/face/${encodeURIComponent(actor.avatarSeed || actor.userId)}`;
	const body = clip((what.body ?? '').trim(), 300);
	if (what.kind === 'message_like') {
		const thing = attached(what);
		return { title: `${who} liked your message`, body: body || thing[0].toUpperCase() + thing.slice(1), path: `/messages/${what.chat}`, tag: `liked:${what.chat}`, channel: 'people', face };
	}
	if (what.kind === 'message') {
		const said = body || `Sent ${attached(what)}`;
		const room = what.group ? what.title || 'Group' : '';
		return {
			title: room || (what.asked ? `${who} wants to write to you` : who),
			body: room ? `${who}: ${said}` : said,
			path: `/messages/${what.chat}`, tag: `chat:${what.chat}`, channel: 'messages', face, who, said, room
		};
	}
	const title = clip(what.title ?? '', 120);
	const on = what.bookId ? `${what.mine ? 'your' : `${what.owner}’s`} review of ${title}` : title;
	const WORDS: Record<Notice['kind'], [says: string, more: string, channel: News['channel']]> = {
		follow: [`${who} started following you`, '', 'people'],
		like: [`${who} liked your ${what.bookId ? 'review' : 'essay'}`, title, 'people'],
		comment: [`${who} commented on ${on}`, body, 'comments'],
		reply: [`${who} replied to you`, body, 'comments'],
		publish: [`${who} published an essay`, title, 'essays'],
		mention: [`${who} mentioned you${what.commentId ? '' : ' in an essay'}`, what.commentId ? body : title, 'comments'],
		cite: [`${who} ${what.commentId ? 'quoted you' : 'linked to you in an essay'}`, what.commentId ? body : title, 'comments'],
		comment_like: [`${who} liked your comment`, body, 'people'],
		pin: [`${who} pinned your comment`, body, 'comments'],
		year: [`Your ${title} is here`, 'See what you read and wrote', 'year']
	};
	if (!Object.hasOwn(WORDS, what.kind)) return null;
	const [says, more, channel] = WORDS[what.kind];
	const path = noticeHref(what);
	// Ten people liking one essay is one line on the screen, and every comment is its own.
	return { title: says, body: more, path, tag: `${what.kind}:${path}`, channel, face: what.kind === 'year' ? '' : face };
}

const b64 = (data: Buffer | string) => Buffer.from(data).toString('base64url');
const hmac = (key: Buffer, ...parts: Buffer[]) => createHmac('sha256', key).update(Buffer.concat(parts)).digest();

/** For one device only. `salt` and `own` are for the test; otherwise they are new each time. */
export function encrypt(text: string, { key, secret }: Pick<Device, 'key' | 'secret'>, salt = randomBytes(16), own?: Buffer): Buffer {
	const ours = createECDH('prime256v1');
	if (own) ours.setPrivateKey(own);
	else ours.generateKeys();
	const theirs = Buffer.from(key, 'base64url');
	const point = ours.getPublicKey();
	const one = Buffer.from([1]);
	const shared = hmac(hmac(Buffer.from(secret, 'base64url'), ours.computeSecret(theirs)), Buffer.from('WebPush: info\0'), theirs, point, one);
	const seed = hmac(salt, shared);
	const cipher = createCipheriv('aes-128-gcm', hmac(seed, Buffer.from('Content-Encoding: aes128gcm\0'), one).subarray(0, 16), hmac(seed, Buffer.from('Content-Encoding: nonce\0'), one).subarray(0, 12));
	const size = Buffer.alloc(4);
	size.writeUInt32BE(4096);
	return Buffer.concat([salt, size, Buffer.from([point.length]), point, cipher.update(Buffer.concat([Buffer.from(text), Buffer.from([2])])), cipher.final(), cipher.getAuthTag()]);
}

/** Our half of the key pair that a device may know, from the half that nobody may. */
export function publicKey(own: string): string {
	const pair = createECDH('prime256v1');
	pair.setPrivateKey(Buffer.from(own.trim(), 'base64url'));
	return b64(pair.getPublicKey());
}

/** Says for half a day that it is us. */
export function permit(endpoint: string, own: string, origin: string, now = Date.now()): string {
	const open = publicKey(own);
	const point = Buffer.from(open, 'base64url');
	const jwk = { kty: 'EC', crv: 'P-256', d: b64(Buffer.from(own.trim(), 'base64url')), x: b64(point.subarray(1, 33)), y: b64(point.subarray(33)) };
	const claim = `${b64(JSON.stringify({ typ: 'JWT', alg: 'ES256' }))}.${b64(JSON.stringify({ aud: new URL(endpoint).origin, exp: Math.floor(now / 1000) + 12 * 3600, sub: origin }))}`;
	const signature = sign('sha256', Buffer.from(claim), { key: createPrivateKey({ key: jwk, format: 'jwk' }), dsaEncoding: 'ieee-p1363' });
	return `vapid t=${claim}.${b64(signature)}, k=${open}`;
}

/** The same list as the check on `push_devices.endpoint`. */
const SERVICES = /^https:\/\/(fcm\.googleapis\.com|([a-z0-9-]+\.)*push\.services\.mozilla\.com|web\.push\.apple\.com|([a-z0-9-]+\.)+notify\.windows\.com)\/\S+$/;
export const isKnown = ({ endpoint, key, secret }: Device) => [endpoint, key, secret].every((v) => typeof v === 'string') && SERVICES.test(endpoint);

/** Answers which devices are no longer there. */
export async function deliver(news: News, to: Device[], own: string, origin: string, fetcher: typeof fetch = fetch): Promise<{ sent: number; gone: string[] }> {
	const text = JSON.stringify(news);
	const urgent = news.channel === 'messages' || news.channel === 'comments';
	const permits = new Map<string, string>();
	const gone: string[] = [];
	let sent = 0;
	const one = async (device: Device) => {
		const service = new URL(device.endpoint).origin;
		if (!permits.has(service)) permits.set(service, permit(device.endpoint, own, origin));
		const response = await fetcher(device.endpoint, {
			method: 'POST',
			headers: {
				authorization: permits.get(service)!, 'content-encoding': 'aes128gcm', 'content-type': 'application/octet-stream',
				// A phone that was off for longer has better things to say when it wakes up.
				ttl: String((urgent ? 7 : 3) * 86400), urgency: urgent ? 'high' : 'normal'
			},
			body: new Uint8Array(encrypt(text, device)),
			signal: AbortSignal.timeout(8000)
		});
		if (response.ok) sent++;
		else if (response.status === 404 || response.status === 410) gone.push(device.endpoint);
		else console.error(JSON.stringify({ source: 'push', service, status: response.status, message: (await response.text()).slice(0, 300) }));
	};
	const failed = (await Promise.allSettled(to.map(one))).filter((r) => r.status === 'rejected');
	if (failed.length) console.error(JSON.stringify({ source: 'push', failed: failed.length, message: String((failed[0] as PromiseRejectedResult).reason) }));
	return { sent, gone };
}

export function same(given: string, wanted: string): boolean {
	const [a, b] = [given, wanted].map((v) => createHmac('sha256', 'push').update(v).digest());
	return timingSafeEqual(a, b);
}
