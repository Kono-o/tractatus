/** Notifications outside the app: what one says, and how a browser gets them. The Android app has its own way, in native/push.ts. */

/** One notification, as the website sends it to a device. */
export interface News {
	title: string;
	body: string;
	/** What opens when it is pressed. */
	path: string;
	/** A newer one with the same tag takes the place of the older. */
	tag: string;
	/** Which kind it is. Android lets people turn each off by itself. */
	channel: 'messages' | 'comments' | 'people' | 'essays' | 'year';
	/** A picture of whoever did it. */
	face: string;
	/** Of messages only: who wrote, what, and in which group. */
	who?: string;
	said?: string;
	room?: string;
}

export interface Address {
	endpoint: string;
	key: string;
	secret: string;
}
/** `never`: this browser or phone has no way to. */
export type Leave = 'granted' | 'prompt' | 'denied' | 'never';

/** What a browser and the app each do in their own way. */
export interface Way {
	allowed(): Promise<Leave>;
	/** Has to come from a press, in a browser. */
	ask(): Promise<Leave>;
	/** Where to send to. The same as last time, unless something changed. */
	address(serverKey: string): Promise<Address>;
	/** Answers with the address that is no longer any good. */
	leave(): Promise<string | null>;
	/** Takes away what is on the screen: all of it, or only what has this tag. One that ends in * stands for all that begin so. */
	clear(tag?: string): Promise<void>;
	/** Where it can be allowed again, if there is such a page. */
	settings?(): Promise<void>;
	/** Something came while they were looking at the app, so the system showed nothing and the app has to. */
	heard(run: (news: News) => void): void;
}

const b64 = (data: ArrayBuffer | null) => btoa(String.fromCharCode(...new Uint8Array(data ?? new ArrayBuffer(0)))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
const able = () => 'serviceWorker' in navigator && 'PushManager' in window && 'Notification' in window;
/** Both may wait for ever: `ready` where there is no worker, and `subscribe` where the browser cannot reach its push service. */
async function soon<T>(answer: Promise<T>): Promise<T> {
	let timer: ReturnType<typeof setTimeout> | undefined;
	const timeout = new Promise<never>((_, fail) => {
		timer = setTimeout(() => fail(new Error('Your browser could not turn on notifications. Try again in a moment.')), 20_000);
	});
	try {
		return await Promise.race([answer, timeout]);
	} finally {
		clearTimeout(timer);
	}
}
const leaveOf = (said: NotificationPermission): Leave => (said === 'default' ? 'prompt' : said);

export const inBrowser: Way = {
	allowed: async () => (able() ? leaveOf(Notification.permission) : 'never'),
	ask: async () => (able() ? leaveOf(await Notification.requestPermission()) : 'never'),
	async address(serverKey) {
		const { pushManager } = await soon(navigator.serviceWorker.ready);
		let there = await soon(pushManager.getSubscription());
		// It listens to one key only, and that is not ours any more.
		if (there && b64(there.options.applicationServerKey) !== serverKey) {
			await there.unsubscribe();
			there = null;
		}
		there ??= await soon(pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: serverKey }));
		return { endpoint: there.endpoint, key: b64(there.getKey('p256dh')), secret: b64(there.getKey('auth')) };
	},
	async leave() {
		const there = await (await navigator.serviceWorker.getRegistration())?.pushManager.getSubscription();
		await there?.unsubscribe();
		return there?.endpoint ?? null;
	},
	async clear(tag) {
		if (!able()) return;
		const shown = await (await navigator.serviceWorker.getRegistration())?.getNotifications();
		shown?.forEach((one) => (!tag || (tag.endsWith('*') ? one.tag.startsWith(tag.slice(0, -1)) : one.tag === tag)) && one.close());
	},
	heard(run) {
		if (able()) navigator.serviceWorker.addEventListener('message', ({ data }) => data?.type === 'news' && run(data.news));
	}
};
