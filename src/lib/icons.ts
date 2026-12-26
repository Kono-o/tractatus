/**
 * What the app can look like on a home screen. How each is painted is in scripts/icons.ts, and Android
 * has an entry in its launcher for every one. The first two go by the names they had when there were no others.
 */
export const ICONS = [
	// The light, on black and on paper.
	{ id: 'dark', name: 'Dusk' },
	{ id: 'midnight', name: 'Midnight' },
	{ id: 'tide', name: 'Tide' },
	{ id: 'moss', name: 'Moss' },
	{ id: 'ember', name: 'Ember' },
	{ id: 'light', name: 'Dawn' },
	{ id: 'sand', name: 'Sand' },
	{ id: 'lilac', name: 'Lilac' },
	{ id: 'paper', name: 'Paper' },
	{ id: 'ink', name: 'Ink' },
	// The sheets that stand in for a picture.
	{ id: 'violet', name: 'Violet' },
	{ id: 'cobalt', name: 'Cobalt' },
	{ id: 'jade', name: 'Jade' },
	{ id: 'peony', name: 'Peony' },
	{ id: 'coral', name: 'Coral' },
	{ id: 'amber', name: 'Amber' },
	// Bound in cloth, and stamped.
	{ id: 'oxblood', name: 'Oxblood' },
	{ id: 'bottle', name: 'Bottle green' },
	{ id: 'prussian', name: 'Prussian blue' },
	{ id: 'vellum', name: 'Vellum' }
] as const;

export type IconId = (typeof ICONS)[number]['id'];
export const isIcon = (id: unknown): id is IconId => ICONS.some((icon) => icon.id === id);

/** One for each theme. */
export type Icons = Record<'dark' | 'light', IconId>;

/** Out of what was kept. Until 2.2 that was one for both, or `match` for Dusk by night and Dawn by day. */
export function iconsFrom({ icon, icons }: { icon?: unknown; icons?: Partial<Record<keyof Icons, unknown>> | null }): Icons {
	const both = isIcon(icon) ? icon : 'dark';
	return { dark: isIcon(icons?.dark) ? icons.dark : both, light: isIcon(icons?.light) ? icons.light : icon === 'match' ? 'light' : both };
}
