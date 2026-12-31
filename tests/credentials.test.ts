import { expect, test } from 'vitest';
import { passwordProblem } from '$lib/api/credentials';

test('new passwords count Unicode characters for the minimum and UTF-8 bytes for the limit', () => {
	expect(passwordProblem('📚'.repeat(3))).toContain('6 characters');
	expect(passwordProblem('📚'.repeat(6))).toBeNull();
	expect(passwordProblem('é'.repeat(36))).toBeNull();
	expect(passwordProblem('é'.repeat(37))).toContain('72 bytes');
});
