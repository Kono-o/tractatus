import { Extension, InputRule } from '@tiptap/core';
import Typography from '@tiptap/extension-typography';
import { NodeSelection, TextSelection, type EditorState, type Transaction } from '@tiptap/pm/state';

/** Curly quotes, dashes and ellipses as you type, except inside code or a formula still being written. */
export const Typographer = Typography.extend({
	addInputRules() {
		return (this.parent?.() ?? []).map(
			(rule) =>
				new InputRule({
					find: rule.find,
					undoable: rule.undoable,
					handler: (props) => {
						const { $from } = props.state.selection;
						const before = $from.parent.textBetween(0, $from.parentOffset, undefined, '\ufffc');
						const open = (c: string) => (before.split(c).length - 1) % 2 === 1;
						if (open('`') || (open('$') && !/\$\d/.test(before)) || $from.marks().some((m) => m.type.name === 'code')) return null;
						return rule.handler(props);
					}
				})
		);
	}
}).configure({
	leftArrow: false, rightArrow: false, copyright: false, trademark: false, servicemark: false, registeredTrademark: false,
	oneHalf: false, oneQuarter: false, threeQuarters: false, plusMinus: false, notEqual: false, laquo: false, raquo: false,
	multiplication: false, superscriptTwo: false, superscriptThree: false
});

/** Swaps the block the cursor is in with its neighbour. In a list, that is the item. */
export function moveBlock(direction: -1 | 1) {
	return ({ state, tr, dispatch }: { state: EditorState; tr: Transaction; dispatch?: unknown }): boolean => {
		const { selection } = state;
		const { $from, $to } = selection;
		// The innermost list item, or else the outermost block.
		let depth = selection instanceof NodeSelection ? $from.depth + 1 : 1;
		if (!(selection instanceof NodeSelection)) {
			for (let d = $from.depth; d > 0; d--) {
				if (/^(listItem|taskItem)$/.test($from.node(d).type.name)) {
					depth = d;
					break;
				}
			}
		}
		const parent = $from.node(depth - 1);
		const index = $from.index(depth - 1);
		const last = $to.depth >= depth - 1 && $to.node(depth - 1) === parent && !(selection instanceof NodeSelection) ? $to.index(depth - 1) : index;
		const other = direction < 0 ? index - 1 : last + 1;
		if (other < 0 || other >= parent.childCount) return false;
		if (!dispatch) return true;

		const start = $from.start(depth - 1);
		const at = (i: number) => {
			let pos = start;
			for (let n = 0; n < i; n++) pos += parent.child(n).nodeSize;
			return pos;
		};
		const neighbour = parent.child(other);
		const [from, to] = [at(index), at(last + 1)];
		if (direction < 0) tr.insert(to, neighbour).delete(at(other), from);
		else tr.delete(to, to + neighbour.nodeSize).insert(from, neighbour);
		const shift = direction * neighbour.nodeSize;
		tr.setSelection(
			selection instanceof NodeSelection
				? NodeSelection.create(tr.doc, selection.from + shift)
				: TextSelection.create(tr.doc, selection.anchor + shift, selection.head + shift)
		);
		tr.scrollIntoView();
		return true;
	};
}

export const MoveBlocks = Extension.create({
	name: 'moveBlocks',
	addKeyboardShortcuts() {
		return {
			'Alt-ArrowUp': () => this.editor.commands.command(moveBlock(-1)),
			'Alt-ArrowDown': () => this.editor.commands.command(moveBlock(1))
		};
	}
});
