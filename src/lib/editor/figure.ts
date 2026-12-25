import Image from '@tiptap/extension-image';
import { Plugin, PluginKey } from '@tiptap/pm/state';
import { pictureSize } from '$lib/pictures';
import { Decoration, DecorationSet, type EditorView } from '@tiptap/pm/view';

const waiting = new PluginKey<DecorationSet>('uploads');

/** Holds the place of a picture that is still being sent. It is never part of the essay. */
export function placeUpload(view: EditorView, id: object, preview: string, pos: number): void {
	view.dispatch(view.state.tr.setMeta(waiting, { add: { id, preview, pos } }));
}
/** Where the placeholder has got to, or null if the writer deleted the text around it. */
export function takeUpload(view: EditorView, id: object): number | null {
	const [found] = waiting.getState(view.state)?.find(undefined, undefined, (spec) => spec.id === id) ?? [];
	view.dispatch(view.state.tr.setMeta(waiting, { remove: id }));
	return found?.from ?? null;
}

/** A picture with its caption underneath, typed in place. */
export const Figure = Image.extend({
	addAttributes() {
		return {
			...this.parent?.(),
			size: { default: null, parseHTML: (el) => el.getAttribute('data-size'), renderHTML: ({ size }) => (size ? { 'data-size': size } : {}) }
		};
	},
	addNodeView() {
		return ({ node, editor, getPos }) => {
			let current = node;
			const dom = document.createElement('figure');
			const img = document.createElement('img');
			const caption = document.createElement('input');
			caption.placeholder = 'Add a caption';
			caption.maxLength = 300;
			caption.setAttribute('aria-label', 'Caption');
			dom.append(img, caption);
			const show = () => {
				if (img.getAttribute('src') !== current.attrs.src) img.src = current.attrs.src;
				img.alt = current.attrs.alt ?? '';
				if (document.activeElement !== caption) caption.value = current.attrs.title ?? '';
				dom.classList.toggle('captioned', Boolean(caption.value));
				dom.classList.toggle('is-wide', current.attrs.size === 'wide');
				dom.classList.toggle('is-small', current.attrs.size === 'small');
				// In a row, each takes the share that makes them equally tall.
				const shape = pictureSize(current.attrs.src);
				if (shape) dom.style.setProperty('--share', String(shape.width / shape.height));
			};
			show();
			img.onerror = () => dom.classList.add('broken');
			img.onload = () => {
				dom.classList.remove('broken');
				dom.style.setProperty('--share', String(img.naturalWidth / img.naturalHeight));
			};

			caption.addEventListener('input', () => {
				const pos = getPos();
				if (pos === undefined) return;
				editor.view.dispatch(editor.state.tr.setNodeAttribute(pos, 'title', caption.value || null));
			});
			caption.addEventListener('keydown', (event) => {
				if (event.key !== 'Enter' && event.key !== 'ArrowDown' && event.key !== 'Escape') return;
				if (event.isComposing) return;
				event.preventDefault();
				const pos = getPos();
				if (pos === undefined) return;
				const after = pos + current.nodeSize;
				const chain = editor.chain();
				if (event.key === 'Enter') chain.insertContentAt(after, { type: 'paragraph' });
				chain.focus(after + 1).run();
			});
			return {
				dom,
				update(next) {
					if (next.type !== current.type) return false;
					current = next;
					show();
					return true;
				},
				selectNode: () => dom.classList.add('ProseMirror-selectednode'),
				deselectNode: () => dom.classList.remove('ProseMirror-selectednode'),
				stopEvent: (event) => event.target === caption,
				ignoreMutation: () => true
			};
		};
	},
	addProseMirrorPlugins() {
		return [
			new Plugin<DecorationSet>({
				key: waiting,
				state: {
					init: () => DecorationSet.empty,
					apply(tr, set) {
						set = set.map(tr.mapping, tr.doc);
						const change = tr.getMeta(waiting) as { add?: { id: object; preview: string; pos: number }; remove?: object } | undefined;
						if (change?.add) {
							const { id, preview, pos } = change.add;
							const element = () => {
								const box = document.createElement('figure');
								box.className = 'uploading';
								const img = document.createElement('img');
								img.src = preview;
								box.append(img, Object.assign(document.createElement('span'), { textContent: 'Uploading…' }));
								return box;
							};
							set = set.add(tr.doc, [Decoration.widget(pos, element, { id })]);
						}
						if (change?.remove) set = set.remove(set.find(undefined, undefined, (spec) => spec.id === change.remove));
						return set;
					}
				},
				props: {
					decorations(state) {
						return waiting.getState(state);
					}
				}
			})
		];
	}
}).configure({ inline: false, allowBase64: false });
