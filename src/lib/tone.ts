/** What kind of news a message is. It decides the colour and the icon, so that neither has to say it alone. */
export type Tone = 'error' | 'warn' | 'offline' | 'wait' | 'info' | 'ok';

/** For something that went wrong, from what the reader is told about it. */
export function toneOf(message: string): Tone {
	if (/\boffline\b/i.test(message)) return 'offline';
	return /too (many|quickly|fast)|very (quickly|fast)|\bwait\b/i.test(message) ? 'wait' : 'error';
}
