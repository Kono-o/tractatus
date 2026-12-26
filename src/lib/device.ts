/** Somewhere to be signed in, in words that its owner recognises. */
export interface Device {
	/** "Firefox on Windows", or "Tractatus on Android" for our own app. */
	name: string;
	/** What the phone's maker calls it, where it still says so: "SM-A336M". */
	model: string;
	kind: 'phone' | 'tablet' | 'computer';
}

/** The first that fits: most browsers also claim to be the ones further down. */
const BROWSERS: [RegExp, string][] = [
	[/Instagram/, 'Instagram'], [/FBAN|FBAV/, 'Facebook'], [/TikTok|musical_ly/, 'TikTok'],
	[/Edg(e|A|iOS)?\//, 'Edge'], [/OPR\/|Opera/, 'Opera'], [/SamsungBrowser/, 'Samsung Internet'], [/Vivaldi/, 'Vivaldi'],
	[/Firefox|FxiOS/, 'Firefox'],
	// A page inside an Android app, and none of the others: the app is ours.
	[/; wv\)/, 'Tractatus'],
	[/Chrome|CriOS/, 'Chrome'], [/Safari/, 'Safari']
];
const SYSTEMS: [RegExp, string][] = [[/iPhone|iPod/, 'iPhone'], [/iPad/, 'iPad'], [/Android/, 'Android'], [/Windows/, 'Windows'], [/CrOS/, 'ChromeOS'], [/Mac OS X|Macintosh/, 'Mac'], [/Linux|X11/, 'Linux']];

/** From what a browser says about itself, which is mostly there to be mistaken for another one. */
export function device(agent: string): Device {
	const first = (list: [RegExp, string][]) => list.find(([sign]) => sign.test(agent))?.[1];
	const [browser, system] = [first(BROWSERS), first(SYSTEMS)];
	const tablet = system === 'iPad' || (system === 'Android' && !/Mobile/.test(agent));
	// Chrome says "K" for every phone there is, and Firefox leaves the model out.
	const model = /Android [\d.]+; ([^;)]+?)(?: Build\/[^;)]*)?[;)]/.exec(agent)?.[1] ?? '';
	return {
		name: browser && system ? `${browser} on ${system}` : (browser ?? system ?? 'Unknown device'),
		model: /^(K|Mobile|Tablet|wv)$/.test(model) ? '' : model,
		kind: tablet ? 'tablet' : system === 'iPhone' || system === 'Android' ? 'phone' : 'computer'
	};
}
