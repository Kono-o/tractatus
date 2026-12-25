import { readFileSync } from 'node:fs';
import { expect, it } from 'vitest';
import { rss } from '../src/lib/server/rss';
import { FRAME_HOSTS, cardHtml, embedHtml, embedOf } from '../src/lib/markdown/embeds';

const SAMPLES = [
	'https://www.youtube.com/watch?v=aqz-KE-bpKQ&t=1m30s', 'https://youtu.be/aqz-KE-bpKQ', 'https://www.youtube.com/playlist?list=PLabc', 'https://vimeo.com/76979871',
	'https://www.loom.com/share/0123456789abcdef0123456789abcdef', 'https://www.tiktok.com/@a.b/video/7123456789012345678', 'https://open.spotify.com/intl-de/album/4uLU6hMCjMI75M1A2tKUQC?si=x',
	'https://music.apple.com/gb/album/one/123?i=456', 'https://podcasts.apple.com/us/podcast/one/id123', 'https://soundcloud.com/some-one/a-song', 'https://www.deezer.com/en/track/3135556',
	'https://tidal.com/browse/track/123', 'https://x.com/some_one/status/1234567890', 'https://www.instagram.com/p/Cabc-_1/', 'https://archive.org/details/some.thing', 'https://codepen.io/some/pen/abcDEF',
	'https://www.figma.com/design/abc123/Name'
];

it('frames only what the content policy lets in', () => {
	const policy = readFileSync(new URL('../svelte.config.js', import.meta.url), 'utf8');
	const allowed = [.../const FRAMES[^[]*\[\]\} \*\/ \(\[([\s\S]*?)\]/.exec(policy)![1].matchAll(/'([^']+)'/g)].map((m) => m[1]);
	expect(allowed).toEqual(FRAME_HOSTS);
	for (const address of SAMPLES) {
		const embed = embedOf(address);
		expect(embed, address).not.toBeNull();
		expect(FRAME_HOSTS, address).toContain(new URL(embed!.src.replace('{theme}', 'dark')).hostname);
	}
});
it('leaves other pages, and lookalikes, alone', () => {
	for (const address of ['https://example.com', 'https://youtube.com.evil.test/watch?v=aqz-KE-bpKQ', 'https://evil.test/?https://youtu.be/aqz-KE-bpKQ', 'https://open.spotify.com/', 'https://soundcloud.com/discover/x', 'javascript:alert(1)', 'https://x.com/someone', 'http://plain.test/a.mp3', 'https://youtu.be/"><script>'])
		expect(embedOf(address), address).toBeNull();
});
it('sends feeds one picture for a card, not the one it is coloured by too', async () => {
	const html = cardHtml({ href: 'https://e.test/a', title: 'A', description: '', image: 'https://e.test/a.jpg' });
	expect(html.match(/<img/g)).toHaveLength(2);
	const feed = await rss('https://t.test', '/feed.xml', { title: 'T', path: '/', description: '' }, [{ title: 'A', path: '/a', author: 'ada', date: null, html }]).text();
	expect(feed.match(/&lt;img/g)).toHaveLength(1);
});
it('escapes whatever it is given', () => {
	const nasty = `https://e.test/a"onerror="x<b>'.mp3`;
	expect(embedHtml(nasty)).not.toMatch(/<b>|"onerror=/);
	const card = cardHtml({ href: 'https://e.test/"x', title: '<img src=x onerror=1>', description: '"><script>', image: 'javascript:1' });
	expect(card).not.toMatch(/<script>|<img|href="https:\/\/e\.test\/"x/);
	expect(cardHtml({ href: 'javascript:alert(1)', title: 'x', description: '', image: null })).toBe('x');
});
