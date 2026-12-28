import type { Editor } from '@tiptap/core';
import { closeHistory } from '@tiptap/pm/history';
import { NodeSelection, TextSelection } from '@tiptap/pm/state';
import { send } from '$lib/api/avatar';
import { embedOf } from '$lib/markdown/embeds';
import { safeHref } from '$lib/markdown/grammar';
import type { Ref } from '$lib/api/schema';
import { cardOf, pathOf, refFromLink } from '$lib/refs';
import { siteOrigin } from '$lib/site';

/** What somebody typed for an address, made whole. Null when it is not one. */
export function wholeAddress(typed: string): string | null {
	const text = typed.trim();
	if (!text) return null;
	return safeHref(/^[a-z][a-z\d+.-]*:|^[/#]/i.test(text) ? text : text.includes('@') && !text.includes('/') ? `mailto:${text}` : `https://${text}`);
}

/** A page of this site keeps working wherever the site moves to, and inside the app. */
const local = (href: string) => (href.startsWith(`${siteOrigin()}/`) ? href.slice(siteOrigin().length) : href);
const host = (href: string) => (URL.canParse(href) ? new URL(href).hostname.replace(/^www\./, '') : href);

/** Asks what a page says about itself. The card stands there meanwhile, and stays if nobody answers. */
async function fill(editor: Editor, href: string) {
	const whole = new URL(href, siteOrigin()).href;
	// What is ours we know better than its page can say.
	const ref = await refFromLink(whole).catch(() => null);
	const said = (ref && cardOf(ref)) ?? (await send<{ title: string; description: string; image: string | null }>('/api/link', 'POST', whole).catch(() => null));
	if (editor.isDestroyed) return;
	let done = false;
	editor.state.doc.descendants((node, pos) => {
		if (done || node.type.name !== 'card' || !node.attrs.waiting || node.attrs.href !== href) return !done;
		const { title, description, image } = said ?? node.attrs;
		// Undo takes away the card, not what it says.
		editor.view.dispatch(editor.state.tr.setNodeMarkup(pos, undefined, { href, title: title || node.attrs.title, description: description ?? '', image: image ?? null, waiting: false }).setMeta('addToHistory', false));
		done = true;
		return false;
	});
}
const waiting = (href: string) => ({ type: 'card', attrs: { href, title: host(href), waiting: true } });

export function addCard(editor: Editor, address: string): void {
	const href = local(address);
	editor.chain().focus().putBlock(waiting(href)).run();
	void fill(editor, href);
}
/** Something from here that was looked up already. */
export function addRef(editor: Editor, ref: Ref): void {
	const card = cardOf(ref);
	if (card) editor.chain().focus().putBlock({ type: 'card', attrs: { ...card } }).run();
}
export function addEmbed(editor: Editor, url: string): void {
	editor.chain().focus().putBlock({ type: 'embed', attrs: { url } }).run();
}

/** One form of a link for another, where it stands. */
export function become(editor: Editor, pos: number, form: 'link' | 'card' | 'embed'): void {
	const { state, view } = editor;
	const node = state.doc.nodeAt(pos);
	if (!node) return;
	const { schema } = state;
	const href = String(node.attrs.url ?? node.attrs.href ?? node.firstChild?.marks.find((m) => m.type.name === 'link')?.attrs.href ?? '');
	const to = pos + node.nodeSize;
	if (form === 'link') {
		const text = schema.text(node.attrs.title || href, [schema.marks.link.create({ href })]);
		const tr = closeHistory(state.tr).replaceWith(pos, to, schema.nodes.paragraph.create(null, text));
		view.dispatch(tr.setSelection(TextSelection.create(tr.doc, pos + 1 + text.nodeSize)));
	} else {
		const made = form === 'embed' ? schema.nodes.embed.create({ url: href }) : schema.nodes.card.create(waiting(local(href)).attrs);
		const tr = closeHistory(state.tr).replaceWith(pos, to, made);
		view.dispatch(tr.setSelection(NodeSelection.create(tr.doc, pos)));
		if (form === 'card') void fill(editor, local(href));
	}
	view.focus();
}

/** An address pasted on an empty line becomes the song, the video, or the essay here. Undo makes it a link again. */
export function pasteAddress(editor: Editor, address: string): boolean {
	const { $from, empty } = editor.state.selection;
	const holder = $from.depth ? $from.node($from.depth - 1) : null;
	const index = holder ? $from.index($from.depth - 1) : 0;
	const { embed, card, paragraph } = editor.schema.nodes;
	const path = pathOf(address);
	const own = path && /^\/(@|book\/)/.test(path);
	if (!empty || $from.parent.type !== paragraph || $from.parent.content.size || !holder?.canReplaceWith(index, index + 1, embed) || !(own || embedOf(address))) return false;
	editor.chain().focus().insertContent({ type: 'text', text: address, marks: [{ type: 'link', attrs: { href: address } }] }).run();
	const { state, view } = editor;
	const at = state.selection.$from.before();
	const tr = closeHistory(state.tr).replaceWith(at, state.selection.$from.after(), own ? card.create(waiting(path).attrs) : embed.create({ url: address }));
	if (!tr.doc.resolve(at + 1).nodeAfter?.isTextblock) tr.insert(at + 1, paragraph.create());
	view.dispatch(tr.setSelection(TextSelection.create(tr.doc, at + 2)).scrollIntoView());
	if (own) void fill(editor, path);
	return true;
}
