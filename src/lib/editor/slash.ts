import { Extension, type Editor, type Extensions, type Range } from '@tiptap/core';
import { PluginKey } from '@tiptap/pm/state';
import Suggestion, { exitSuggestion, type SuggestionOptions } from '@tiptap/suggestion';

/** `/` for anything, `@` for a reader, `[[` for a book or an essay. */
export type TriggerKind = 'blocks' | 'people' | 'pages';
export interface TriggerState {
	kind: TriggerKind;
	query: string;
	range: Range;
	rect: DOMRect;
}
export interface TriggerHandlers {
	/** The menu should be showing this, or nothing. */
	show(kind: TriggerKind, state: TriggerState | null): void;
	/** Answers whether the key was used. */
	key(event: KeyboardEvent): boolean;
}

const keys: Record<TriggerKind, PluginKey> = { blocks: new PluginKey('slash'), people: new PluginKey('people'), pages: new PluginKey('pages') };
export const dismiss = (editor: Editor, kind: TriggerKind) => exitSuggestion(editor.view, keys[kind]);

/** `[[` may be followed by several words, up to the end of what has been typed. */
const brackets: SuggestionOptions['findSuggestionMatch'] = ({ $position }) => {
	const before = $position.parent.textBetween(0, $position.parentOffset, undefined, '\ufffc');
	const match = /\[\[([^[\]\n\ufffc]{0,60})$/.exec(before);
	if (!match) return null;
	const from = $position.start() + match.index;
	return { range: { from, to: $position.pos }, query: match[1], text: match[0] };
};

/** The name of a block may be two words. Anything longer was only a sentence with a slash in it. */
const slash: SuggestionOptions['findSuggestionMatch'] = ({ $position }) => {
	const before = $position.parent.textBetween(0, $position.parentOffset, undefined, '\ufffc');
	const match = /(?:^|\s)(\/([^\s/\ufffc]{0,14}|[^\s/\ufffc]{1,14} [^\s/\ufffc]{0,14}))$/.exec(before);
	return match && { range: { from: $position.pos - match[1].length, to: $position.pos }, query: match[2], text: match[1] };
};

/** Notices the characters. What a menu holds and looks like is the component's business. */
const trigger = (kind: TriggerKind, handlers: TriggerHandlers, options: Partial<SuggestionOptions>) =>
	Extension.create({
		name: `trigger-${kind}`,
		addProseMirrorPlugins() {
			const show = (props: { query: string; range: Range; clientRect?: (() => DOMRect | null) | null }) => {
				const rect = props.clientRect?.();
				handlers.show(kind, rect ? { kind, query: props.query, range: props.range, rect } : null);
			};
			return [
				Suggestion({
					editor: this.editor as Editor,
					pluginKey: keys[kind],
					allow: ({ state, range }) => {
						const $at = state.doc.resolve(range.from);
						return !$at.parent.type.spec.code && !$at.marks().some((m) => m.type.name === 'code' || m.type.name === 'link');
					},
					items: () => [],
					render: () => ({ onStart: show, onUpdate: show, onExit: () => handlers.show(kind, null), onKeyDown: ({ event }) => handlers.key(event) }),
					...options
				})
			];
		}
	});

export const triggers = (handlers: TriggerHandlers): Extensions => [
	trigger('blocks', handlers, { findSuggestionMatch: slash }),
	trigger('people', handlers, { char: '@' }),
	trigger('pages', handlers, { findSuggestionMatch: brackets })
];
