import { expect, it } from 'vitest';
import { compareTime, parse } from '../src/lib/server/api/request';
import type { Field } from '../src/lib/api/v1';

const value = (type: Field['type'], raw: unknown) => parse({ field: { type, about: '' } }, { field: raw }, 'body').field;

it('rejects impossible dates and broken timestamps instead of rolling over the month', () => {
	expect(value('date', '2024-02-29')).toBe('2024-02-29');
	for (const text of ['2025-02-29', '2026-04-31T10:30:00Z', '2024-01-01Tgarbage']) {
		expect(() => value('date', text)).toThrow();
		expect(() => value('time', text)).toThrow();
	}
});

it('preserves the order of updates within one millisecond including URL offsets', () => {
	const earlier = '2026-04-23T18:00:00.123001Z';
	const later = '2026-04-23T23:30:00.123002 05:30';
	expect(value('time', later)).toBe('2026-04-23T18:00:00.123002Z');
	expect(compareTime(earlier, String(value('time', later)))).toBeLessThan(0);
	expect(compareTime(earlier, '2026-04-23T18:00:00.123001+00:00')).toBe(0);
});

it('rejects arrays masquerading as booleans or nested book objects', () => {
	expect(() => value('boolean', [true])).toThrow();
	expect(() => value('books', [[]])).toThrow();
});
