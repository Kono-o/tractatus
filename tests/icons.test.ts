import { existsSync, readFileSync, readdirSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { DAWN, DUSK, EVENTS, sameIcon, eyePaths, STYLES, anyLook, artOf, coloursOf, eventOn, everyIcon, formerly, iconId, iconsFrom, inksOn, planOf, nextOn, seen, type Look } from '../src/lib/icons';

const res = 'android/app/src/main/res';
const manifest = readFileSync('android/app/src/main/AndroidManifest.xml', 'utf8');
/** What android/app/icons.gradle makes the launcher's entries of. */
const list: { own: string[]; former: Record<string, string>; every: ReturnType<typeof everyIcon> } = JSON.parse(readFileSync('android/app/icons.json', 'utf8'));
const every = new Set(list.every.flatMap(({ grounds, marks }) => grounds.flatMap((ground) => marks.map((mark) => `${mark}_${ground}`))));

describe('the app’s icons', () => {
	it('keeps the lower curve fixed and validates custom colours independently of the launcher', () => {
		expect(eyePaths(true)[0].endsWith(eyePaths(false)[0])).toBe(true);
		const custom = { ...DUSK, foreground: '#fab012', background: '#153e39' };
		const read = (dark: unknown) => iconsFrom({ icons: { dark }, picked: true }).dark;
		expect(read(custom)).toEqual(custom);
		expect(sameIcon(custom, DUSK)).toBe(false);
		expect(artOf(custom).ink).toBe(custom.foreground);
		expect(artOf(custom, 'diwali')).toEqual(artOf(DUSK, 'diwali'));
		expect(iconId(custom)).toBe(iconId(DUSK));
		expect(read({ ...DUSK, foreground: 'url(/x)', picture: 'https://example.org/photo', background: '#abc' })).toEqual(DUSK);
	});
	it('are all in the launcher', () => {
		expect(list.every).toEqual(everyIcon());
		// Android takes no more than so much at once when it is asked for all of them.
		expect(every.size).toBeLessThan(1500);
		for (let i = 0; i < 500; i++) {
			const look = anyLook();
			expect(every).toContain(iconId(look));
			for (const { id } of EVENTS) expect(every).toContain(iconId(look, id));
		}
	});
	it('are drawn, each layer of them', () => {
		for (const { grounds, marks } of list.every) {
			for (const ground of grounds) {
				const plain = ground.startsWith('plain_');
				expect(existsSync(plain ? `${res}/drawable/ic_ground_${ground}.xml` : `${res}/drawable-nodpi/ic_ground_${ground}.jpg`), ground).toBe(true);
				expect(existsSync(`static/icons/${ground}.jpg`), ground).toBe(!plain);
			}
			for (const mark of marks) expect(existsSync(`${res}/drawable/ic_mark_${mark}.xml`), mark).toBe(true);
		}
		expect(readdirSync('static/icons')).toHaveLength(list.every.flatMap(({ grounds }) => grounds).filter((ground) => !ground.startsWith('plain_')).length);
	});
	it('go on by the names a home screen may already have', () => {
		const icons = Object.fromEntries([...manifest.matchAll(/<activity-alias\s+android:name="(.*?)"\s+android:enabled="(.*?)"[\s\S]*?ic_launcher_(\w+)"/g)].map(([, name, on, icon]) => [name, [on, icon]]));
		expect(icons).toEqual({ '.MainActivity': ['true', iconId(DUSK)], '.MainActivityDark': ['false', iconId(DUSK)], '.LauncherLight': ['false', iconId(DAWN)] });
		expect(list.own).toEqual([iconId(DUSK), iconId(DAWN)]);
		// The eighteen of 2.5 that had an entry of their own.
		expect(Object.keys(list.former)).toHaveLength(18);
		expect(list.former.IconOxblood).toBe('shut_gold_ring_cloth_red');
		for (const icon of Object.values(list.former)) expect(every).toContain(icon);
	});
	it('never have an eye that cannot be seen', () => {
		expect(seen({ ...DUSK, ink: 'black' }).ink).toBe('white');
		expect(seen({ ...DAWN, ink: 'white' }).ink).toBe('black');
		expect(seen({ ...DAWN, ink: 'gold' }).ink).toBe('gold');
		for (const { id: style } of STYLES) for (const { id: colour } of coloursOf(style)) expect(inksOn({ style, colour }).length, `${style} ${colour}`).toBeGreaterThan(1);
		// Another material may not come in that colour.
		expect(seen({ ...DAWN, style: 'wood' })).toMatchObject({ style: 'wood', colour: 'night', ink: 'white' });
		expect(seen({ ...DUSK, style: 'paper' })).toMatchObject({ colour: 'day', ink: 'black' });
		// Gold is a darker one on paper, or it would be lost.
		expect(artOf({ ...DAWN, ink: 'gold' }).ink).not.toBe(artOf({ ...DUSK, ink: 'gold' }).ink);
	});
	it('are kept for each theme, also from when there were twenty, or one for both', () => {
		const old = Object.fromEntries(formerly().map(({ id, look }) => [id, look]));
		const own: Look = { open: true, ink: 'rose', style: 'plain', colour: 'blue', ornament: 'stars' };
		expect(iconsFrom({})).toEqual({ dark: DUSK, light: DAWN });
		// Dusk by day was what everybody had, unless they went and put it on.
		expect(iconsFrom({ icons: { dark: own, light: DUSK } })).toEqual({ dark: own, light: DAWN });
		expect(iconsFrom({ icons: { dark: own, light: DUSK }, picked: true })).toEqual({ dark: own, light: DUSK });
		expect(iconsFrom({ icon: 'jade' })).toEqual({ dark: old.jade, light: old.jade });
		expect(iconsFrom({ icon: 'match' })).toEqual({ dark: DUSK, light: DAWN });
		expect(iconsFrom({ icon: 'jade', icons: { dark: 'ember', light: own } })).toEqual({ dark: old.ember, light: own });
		// Nothing that there never was.
		expect(iconsFrom({ icons: { dark: '../x', light: { ...own, colour: 'constructor' } } })).toEqual({ dark: DUSK, light: DAWN });
		expect(iconsFrom({ icon: 'constructor', icons: null })).toEqual({ dark: DUSK, light: DAWN });
	});
});

describe('holidays', () => {
	const on = (day: string) => eventOn(new Date(`${day}T12:00:00`));
	it('come when they do', () => {
		expect(['2026-12-17', '2026-12-18', '2026-12-26', '2026-12-27', '2026-12-31', '2027-01-02', '2027-01-03'].map(on)).toEqual([null, 'christmas', 'christmas', null, 'newyear', 'newyear', null]);
		expect(['2027-02-06', '2027-02-14', '2027-03-09', '2027-03-28', '2027-10-29', '2027-10-31', '2028-10-17'].map(on)).toEqual(['lunar', 'valentine', 'eid', 'easter', 'diwali', 'halloween', 'diwali']);
		expect(['2027-03-22', '2028-03-17', '2027-03-20', '2027-04-23', '2027-06-21', '2027-09-15', '2028-11-01', '2028-12-14'].map(on)).toEqual(['holi', 'patrick', 'nowruz', 'books', 'midsummer', 'autumn', 'dead', 'hanukkah']);
		expect(['2027-01-14', '2027-01-26', '2027-03-06', '2027-04-14', '2027-08-15', '2027-08-17', '2027-08-25', '2027-09-05', '2027-09-12', '2027-10-09', '2027-11-14'].map(on)).toEqual(['sankranti', 'republic', 'shivaratri', 'baisakhi', 'independence', 'rakhi', 'janmashtami', 'ganesh', 'onam', 'dussehra', 'gurpurab']);
		expect(['2027-01-06', '2027-02-08', '2027-03-08', '2027-03-19', '2027-04-22', '2027-06-24', '2027-06-28', '2027-07-07', '2028-08-30', '2027-11-25'].map(on)).toEqual(['reyes', 'carnival', 'women', 'fallas', 'earth', 'sanjuan', 'pride', 'sanfermin', 'tomatina', 'thanksgiving']);
		expect(nextOn(new Date(2027, 0, 8, 12))).toEqual({ name: 'Sankranti and Pongal', at: new Date(2027, 0, 13), on: false });
		expect(nextOn(new Date(2027, 0, 13, 12))).toMatchObject({ on: true });
		// Easter goes by the moon as well, but by a rule. In 2031 its Sunday is Baisakhi, which has only two days.
		expect(['2028-04-16', '2029-04-01', '2030-04-21', '2031-04-12'].map(on)).toEqual(['easter', 'easter', 'easter', 'easter']);
	});
	it('give way to one another, and none is left out', () => {
		for (let year = 2027; year <= 2032; year++) {
			const met = new Set(Array.from({ length: 366 }, (_, day) => eventOn(new Date(year, 0, 1 + day, 12))));
			// In 2032 Diwali falls on it.
			for (const { id } of EVENTS) if (id !== 'dead' || year !== 2032) expect(met, `${id} ${year}`).toContain(id);
		}
	});
	it('are planned for a year, for the phone to change the icon by itself', () => {
		const plan = planOf(DUSK, true, new Date(2026, 11, 28, 15));
		expect(plan[0].icon).toBe(iconId(DUSK));
		expect(plan[1]).toEqual({ at: new Date(2026, 11, 31).getTime(), icon: 'shut_white_newyear_fete_newyear' });
		expect(plan[2]).toEqual({ at: new Date(2027, 0, 3).getTime(), icon: iconId(DUSK) });
		expect(plan.every(({ at }, i) => !i || at > plan[i - 1].at)).toBe(true);
		for (const { icon } of plan) expect(every).toContain(icon);
		// By day it is on paper.
		expect(planOf(DAWN, true, new Date(2026, 11, 31))[0].icon).toBe('open_black_newyear_glow_day');
		expect(planOf(DUSK, false, new Date(2026, 11, 24))).toEqual([{ at: new Date(2026, 11, 24).getTime(), icon: iconId(DUSK) }]);
	});
});
