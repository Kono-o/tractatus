import { Extension, type Editor, type Range } from '@tiptap/core';
import { PluginKey } from '@tiptap/pm/state';
import Suggestion from '@tiptap/suggestion';

export interface SlashState {
	query: string;
	range: Range;
	rect: DOMRect;
}
export interface SlashHandlers {
	/** The menu should be showing this, or nothing. */
	show(state: SlashState | null): void;
	/** Answers whether the key was used. */
	key(event: KeyboardEvent): boolean;
}

export const slashKey = new PluginKey('slash');

/** Notices "/" at the start of a word. What the menu holds and looks like is the component's business. */
export const SlashMenu = Extension.create<{ handlers: SlashHandlers | null }>({
	name: 'slashMenu',
	addOptions: () => ({ handlers: null }),
	addProseMirrorPlugins() {
		const handlers = this.options.handlers!;
		const show = (props: { query: string; range: Range; clientRect?: (() => DOMRect | null) | null }) => {
			const rect = props.clientRect?.();
			handlers.show(rect ? { query: props.query, range: props.range, rect } : null);
		};
		return [
			Suggestion({
				editor: this.editor as Editor,
				pluginKey: slashKey,
				char: '/',
				allow: ({ state, range }) => {
					const $at = state.doc.resolve(range.from);
					return !$at.parent.type.spec.code && !$at.marks().some((m) => m.type.name === 'code' || m.type.name === 'link');
				},
				items: () => [],
				render: () => ({
					onStart: show,
					onUpdate: show,
					onExit: () => handlers.show(null),
					onKeyDown: ({ event }) => handlers.key(event)
				})
			})
		];
	}
});
