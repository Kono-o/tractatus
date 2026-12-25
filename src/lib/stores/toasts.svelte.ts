export interface Toast {
	id: number;
	message: string;
	tone: 'info' | 'error';
	action?: { label: string; run: () => void };
}

let nextId = 1;

class Toasts {
	items = $state<Toast[]>([]);

	show(message: string, action?: Toast['action']): void {
		this.#push({ id: nextId++, message, tone: 'info', action }, action ? 7000 : 3500);
	}

	error(message: string): void {
		this.#push({ id: nextId++, message, tone: 'error' }, 7000);
	}

	dismiss(id: number): void {
		this.items = this.items.filter((t) => t.id !== id);
	}

	#push(toast: Toast, ms: number): void {
		// The same failure twice in a row is one message, not a stack of them.
		this.items = [...this.items.filter((t) => t.message !== toast.message), toast].slice(-3);
		setTimeout(() => this.dismiss(toast.id), ms);
	}
}

export const toasts = new Toasts();
