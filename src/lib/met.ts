/** Whether whoever holds this phone has seen the first few pages of the app. */
const KEY = 'tractatus:met';

export function isNew(): boolean {
	try {
		return !localStorage.getItem(KEY);
	} catch {
		// Nothing can be kept here, so they would be shown every time.
		return false;
	}
}

export function met(): void {
	try {
		localStorage.setItem(KEY, '1');
	} catch {
		/* see above */
	}
}
