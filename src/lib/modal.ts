import { untrack } from 'svelte';
import { dialogs } from '$lib/stores/dialogs.svelte';

// A native modal puts the rest of the document out of reach, including Undo.
// Keep one live region, inside the topmost open dialog while there is one.
const stack: HTMLDialogElement[] = [];
let messages: HTMLElement | undefined;
let home: Node | null = null;
function placeMessages() {
	const parent = stack.at(-1) ?? home;
	if (messages && parent && messages.parentNode !== parent) parent.appendChild(messages);
}
export function liveMessages(node: HTMLElement) {
	messages = node;
	home = node.parentNode;
	placeMessages();
	return () => {
		messages = undefined;
		home = null;
	};
}

/** The page behind holds still while anything is open over it. */
const still = () => document.documentElement.classList.toggle('held', document.querySelector('dialog[open]:not([popover])') !== null);

/**
 * Opens a native modal dialog for as long as it is mounted: the browser supplies the focus trap,
 * Escape and the inert page behind. Android's Back button closes it through `onclose`.
 */
export const modal = (onclose: () => void) => (dialog: HTMLDialogElement) => {
	let before: Element | null;
	let unregister = () => {};

	const open = () => {
		before = document.activeElement;
		// Moving focus runs other components' blur handlers right here; what they read is not ours to track.
		untrack(() => {
			dialog.showModal();
			stack.push(dialog);
			placeMessages();
			dialog.querySelector<HTMLElement>('[data-autofocus]')?.focus();
		});
		unregister = dialogs.register(onclose);
		still();
	};
	open();

	/**
	 * The page is the reader's again the moment the dialog starts to go. What is left of it plays
	 * out above the page as a popover, which holds neither the focus nor the pointer.
	 */
	const release = () => {
		if (!dialog.open) return;
		unregister();
		stack.splice(stack.indexOf(dialog), 1);
		placeMessages();
		dialog.inert = true;
		// The browser hands focus back by itself, and would scroll to it.
		const { scrollX, scrollY } = window;
		dialog.close();
		dialog.setAttribute('aria-hidden', 'true');
		still();
		window.scrollTo({ left: scrollX, top: scrollY, behavior: 'instant' });
		if ('showPopover' in dialog && dialog.isConnected) {
			dialog.popover = 'manual';
			dialog.showPopover();
		}
		const lost = !document.activeElement || document.activeElement === document.body;
		if (lost && before instanceof HTMLElement && before.isConnected) before.focus({ preventScroll: true });
	};

	/** Asked for again while it was still going, it turns around. Svelte says so only by lifting `inert`. */
	let going: HTMLElement;
	const turned = new MutationObserver(() => {
		if (going.inert) return;
		turned.disconnect();
		dialog.removeAttribute('popover');
		dialog.removeAttribute('aria-hidden');
		dialog.inert = false;
		open();
	});
	// Things inside come and go too; only the panel leaving means the dialog is.
	const leaving = ({ target }: Event) => {
		if (target !== dialog && (target as Element).parentElement !== dialog) return;
		release();
		going = target as HTMLElement;
		turned.observe(going, { attributeFilter: ['inert'] });
	};
	dialog.addEventListener('outrostart', leaving, true);

	return () => {
		dialog.removeEventListener('outrostart', leaving, true);
		turned.disconnect();
		release();
		unregister();
		still();
	};
};
