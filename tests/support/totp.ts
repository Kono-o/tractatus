import { createHmac } from 'node:crypto';

const LETTERS = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ234567';

/** What an authenticator app shows for this key. */
export function totp(secret: string, at = Date.now()): string {
	let bits = '';
	for (const letter of secret.replace(/[\s=]/g, '').toUpperCase()) bits += LETTERS.indexOf(letter).toString(2).padStart(5, '0');
	const key = Buffer.from(bits.match(/.{8}/g)!.map((byte) => parseInt(byte, 2)));
	const counter = Buffer.alloc(8);
	counter.writeBigUInt64BE(BigInt(Math.floor(at / 30_000)));
	const hash = createHmac('sha1', key).update(counter).digest();
	const from = hash[19] & 15;
	return String((hash.readUInt32BE(from) & 0x7fffffff) % 1_000_000).padStart(6, '0');
}

export const newSecret = () => Array.from(crypto.getRandomValues(new Uint8Array(32)), (n) => LETTERS[n % 32]).join('');
