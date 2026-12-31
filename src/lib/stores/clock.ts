import { browser } from '$app/environment';
import { auth } from '$lib/api/auth.svelte';
import { noteTime } from '$lib/api/mutations';
import type { TimeEntry, TimeKind } from '$lib/api/schema';
import { today } from '$lib/format';
import { social } from './social.svelte';

/**
 * Counts how long is spent reading essays and writing them, for the reader's own numbers. Only while the
 * page is in front and somebody is there, and not at all when they have turned it off.
 */
const KEY = 'tractatus:time';
const TICK = 5000;
const SEND = 90_000;
/** How long nothing may move before nobody is there. A page takes a while to read, and a sentence less long to write. */
const PATIENCE: Record<TimeKind, number> = { reading: 120_000, writing: 60_000 };

const counted = new Map<string, TimeEntry>();
let owner: string | null = null;
let sent = 0;
let generation = 0;

const nameOf = ({ day, kind, essay = '' }: TimeEntry) => `${day} ${kind} ${essay}`;
function add(entry: TimeEntry): void {
	const known = counted.get(nameOf(entry));
	if (!known) return void counted.set(nameOf(entry), { ...entry });
	known.seconds += entry.seconds;
	if (entry.finished) known.finished = true;
}

/** What could not be sent, kept for the next time. */
function takeKept(): void {
	for (const key of [KEY, `${KEY}:${owner}`]) {
		try {
			const kept = JSON.parse(localStorage.getItem(key) ?? 'null') as { owner: string; entries: TimeEntry[] } | null;
			if (kept?.owner !== owner) continue;
			localStorage.removeItem(key);
			if (!Array.isArray(kept.entries)) continue;
			for (const entry of kept.entries) {
				if (!entry || (entry.kind !== 'reading' && entry.kind !== 'writing')) continue;
				if (!Number.isFinite(entry.seconds) || entry.seconds < 0 || typeof entry.day !== 'string') continue;
				const date = new Date(entry.day + 'T00:00:00Z');
				if (!Number.isFinite(date.getTime()) || date.toISOString().slice(0, 10) !== entry.day) continue;
				if (entry.essay !== undefined && typeof entry.essay !== 'string') continue;
				add({ ...entry, finished: entry.finished === true || undefined });
			}
		} catch {
			// A damaged legacy entry must not hide the current reader's queue.
		}
	}
}
function keep(entries: TimeEntry[], whose: string): void {
	if (whose !== owner || whose !== auth.userId || !social.countsTime) return;
	entries.forEach(add);
	takeKept();
	try {
		localStorage.setItem(`${KEY}:${whose}`, JSON.stringify({ owner: whose, entries: [...counted.values()] }));
		counted.clear();
	} catch {
		/* it stays here for as long as the page does */
	}
}

/** An old retry must never undo a request to erase time. */
export function forgetTime(): void {
	generation++;
	if (!auth.userId) return;
	if (owner === auth.userId) counted.clear();
	try {
		localStorage.removeItem(`${KEY}:${auth.userId}`);
		if (JSON.parse(localStorage.getItem(KEY) ?? 'null')?.owner === auth.userId) localStorage.removeItem(KEY);
	} catch {
		// Storage may be disabled.
	}
}

export async function sendTime(): Promise<void> {
	if (!owner || owner !== auth.userId) return counted.clear();
	if (!social.countsTime) return;
	takeKept();
	const entries = [...counted.values()].filter(({ seconds, finished }) => seconds >= 1 || finished).slice(0, 200).map((entry) => ({ ...entry, seconds: Math.round(entry.seconds) }));
	if (!entries.length) return;
	for (const entry of entries) counted.delete(nameOf(entry));
	sent = Date.now();
	const whose = owner;
	const started = generation;
	// Only the submitted batch leaves storage. The tail must survive an app restart.
	if (counted.size) keep([], whose);
	try {
		const result = await noteTime(entries);
		if (result.ok) return;
	} catch {
		// Retry when the device can reach the server again.
	}
	if (generation === started) keep(entries, whose);
}

/** What was left over when the page was last closed. */
export function sendLeft(): void {
	if (owner !== auth.userId) counted.clear();
	owner = auth.userId;
	void sendTime();
}

/** Counts until it is called off. `what` is asked each time, since the page may turn into another one. Null is nothing just now. */
export function count(kind: TimeKind, what: () => { essay?: string } | null): () => void {
	if (!browser) return () => {};
	let moved = Date.now();
	let last = Date.now();
	const stir = () => (moved = Date.now());
	const EVENTS = ['scroll', 'pointermove', 'pointerdown', 'keydown', 'wheel', 'touchmove'] as const;
	for (const event of EVENTS) addEventListener(event, stir, { passive: true, capture: true });

	const tick = (leaving = false) => {
		const now = Date.now();
		// A phone that slept through some of them has not been read on.
		const passed = Math.max(0, Math.min(now - last, TICK * 2)) / 1000;
		last = now;
		if ((document.hidden && !leaving) || now - moved > PATIENCE[kind] || !auth.userId || !social.countsTime) return;
		const of = what();
		if (!of) return;
		if (owner !== auth.userId) counted.clear(), (owner = auth.userId);
		add({ day: today(), kind, seconds: passed, ...of });
		if (now - sent > SEND) void sendTime();
	};
	const timer = setInterval(() => tick(), TICK);
	const hide = () => {
		if (!document.hidden) return void (last = moved = Date.now());
		tick(true);
		// A page that is being closed has no time to send anything. One that was only put away has.
		if (owner && counted.size) keep([], owner);
		setTimeout(() => void sendTime(), 800);
	};
	document.addEventListener('visibilitychange', hide);
	sent ||= Date.now();
	return () => {
		clearInterval(timer);
		document.removeEventListener('visibilitychange', hide);
		for (const event of EVENTS) removeEventListener(event, stir, { capture: true });
		void sendTime();
	};
}

/** They got to the end of it. */
export function finished(essay: string): void {
	if (!auth.userId || !social.countsTime) return;
	if (owner !== auth.userId) counted.clear(), (owner = auth.userId);
	add({ day: today(), kind: 'reading', seconds: 0, essay, finished: true });
}
