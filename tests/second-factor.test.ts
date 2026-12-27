import { beforeAll, expect, it } from 'vitest';
import { createDb, type Db } from './support/db';

let db: Db;
let ada: string;
let bob: string;
const app = (user: string, status = 'verified') => db.pg.query(`insert into auth.mfa_factors (user_id, status) values ($1, $2)`, [user, status]);

beforeAll(async () => {
	db = await createDb();
	[ada, bob] = [await db.user('ada'), await db.user('bob')];
	await app(ada);
	// Begun and never finished, which asks for nothing yet.
	await app(bob, 'unverified');
});

it('turns away a password alone once an app is set up, for every call', async () => {
	for (const fn of ['my_profile', 'my_social', 'create_recovery_code', 'list_api_keys', 'my_sessions'])
		await expect(db.rpc(ada, fn), fn).rejects.toMatchObject({ code: 'PT403' });
	expect(await db.rpc(ada, 'my_profile', {}, null, 'aal2')).toMatchObject({ username: 'ada' });
	expect(await db.rpc(bob, 'my_profile')).toMatchObject({ username: 'bob' });
	expect(await db.rpc(null, 'public_profile', { p_username: 'ada' })).toMatchObject({ username: 'ada' });
});

it('leaves the account’s own programs alone', async () => {
	const { key } = await db.rpc(ada, 'create_api_key', { p_name: 'Shelf' }, null, 'aal2');
	expect(await db.rpc(null, 'api_call', { p_key: key, p_calls: JSON.stringify([{ fn: 'my_profile' }]) })).toMatchObject({ ok: true, username: 'ada' });
});

it('lets go of the app with a recovery code, and only then', async () => {
	const { code } = await db.rpc(ada, 'create_recovery_code', {}, null, 'aal2');
	const factors = async () => (await db.pg.query('select 1 from auth.mfa_factors where user_id = $1', [ada])).rows.length;
	expect(await db.rpc(null, 'reset_password_with_code', { p_username: 'ada', p_code: 'T000', p_password: 'another one' })).toMatchObject({ ok: false });
	expect(await factors()).toBe(1);
	expect(await db.rpc(null, 'reset_password_with_code', { p_username: 'ada', p_code: code, p_password: 'another one' })).toEqual({ ok: true });
	expect(await factors()).toBe(0);
	expect(await db.rpc(ada, 'my_profile')).toMatchObject({ username: 'ada' });
});
