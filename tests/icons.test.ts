import { existsSync, readFileSync, readdirSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { ICONS, iconsFrom, isIcon } from '../src/lib/icons';

const res = 'android/app/src/main/res';
const manifest = readFileSync('android/app/src/main/AndroidManifest.xml', 'utf8');
/** By the same rule as IconSwitcherPlugin.java. */
const entryOf = (id: string) => (id === 'dark' ? '.MainActivity' : id === 'light' ? '.LauncherLight' : `.Icon${id[0].toUpperCase()}${id.slice(1)}`);
const aliases = [...manifest.matchAll(/<activity-alias([\s\S]*?)<\/activity-alias>/g)].map(([, body]) => ({
	name: /android:name="(.*?)"/.exec(body)![1],
	on: /android:enabled="(.*?)"/.exec(body)![1] === 'true',
	icon: /android:icon="@mipmap\/ic_launcher_(.*?)"/.exec(body)![1],
	opens: /android:targetActivity="(.*?)"/.exec(body)![1],
	launcher: body.includes('android.intent.category.LAUNCHER')
}));

describe('the app’s icons', () => {
	it('each have an entry in the launcher, and one is on', () => {
		for (const { id } of ICONS) expect(aliases.find(({ name }) => name === entryOf(id)), id).toMatchObject({ icon: id, opens: '.EntryActivity', launcher: true });
		// The one more is what the dark one was called in 2.0.
		expect(aliases).toHaveLength(ICONS.length + 1);
		expect(aliases.filter(({ on }) => on).map(({ name }) => name)).toEqual(['.MainActivity']);
	});
	it('are all drawn', () => {
		for (const { id } of ICONS) {
			for (const file of [`static/icons/${id}.jpg`, `${res}/drawable-nodpi/ic_launcher_${id}.jpg`, `${res}/mipmap-xhdpi/ic_launcher_${id}.png`]) expect(existsSync(file), file).toBe(true);
			const layers = [...readFileSync(`${res}/mipmap-anydpi-v26/ic_launcher_${id}.xml`, 'utf8').matchAll(/@drawable\/(\w+)/g)].map(([, name]) => name);
			expect(layers).toHaveLength(3);
			for (const name of layers) expect(existsSync(`${res}/drawable/${name}.xml`) || existsSync(`${res}/drawable-nodpi/${name}.jpg`), name).toBe(true);
		}
		expect(readdirSync('static/icons')).toHaveLength(ICONS.length);
	});
	it('are known by their names', () => {
		expect(new Set(ICONS.map(({ name }) => name)).size).toBe(ICONS.length);
		expect([isIcon('dark'), isIcon('jade'), isIcon('match'), isIcon('../x'), isIcon(null)]).toEqual([true, true, false, false, false]);
	});
	it('are kept for each theme, also from when there was one for both', () => {
		expect(iconsFrom({})).toEqual({ dark: 'dark', light: 'dark' });
		expect(iconsFrom({ icon: 'jade' })).toEqual({ dark: 'jade', light: 'jade' });
		expect(iconsFrom({ icon: 'match' })).toEqual({ dark: 'dark', light: 'light' });
		expect(iconsFrom({ icon: 'jade', icons: { dark: 'ember', light: 'sand' } })).toEqual({ dark: 'ember', light: 'sand' });
		// Nothing that is no longer there, or never was.
		expect(iconsFrom({ icons: { dark: '../x', light: 'sand' } })).toEqual({ dark: 'dark', light: 'sand' });
		expect(iconsFrom({ icon: 7, icons: null })).toEqual({ dark: 'dark', light: 'dark' });
	});
});
