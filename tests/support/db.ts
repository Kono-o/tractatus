/**
 * An in-process Postgres with just enough of Supabase around it (auth schema, API roles, realtime
 * publication, default grants) to run the real migration files and call the real RPCs.
 */
import { readFileSync, readdirSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { PGlite } from '@electric-sql/pglite';
import { pgcrypto } from '@electric-sql/pglite/contrib/pgcrypto';

const MIGRATIONS = fileURLToPath(new URL('../../supabase/migrations/', import.meta.url));

const STUBS = `
	create role anon nologin;
	create role authenticated nologin;
	create role service_role nologin bypassrls;
	create role authenticator noinherit login;
	create schema extensions;
	create extension pgcrypto schema extensions;
	create schema auth;
	create table auth.users (
		id uuid primary key default gen_random_uuid(),
		email text unique,
		encrypted_password text,
		raw_user_meta_data jsonb,
		created_at timestamptz not null default now(),
		updated_at timestamptz
	);
	create table auth.sessions (
		id uuid primary key default gen_random_uuid(),
		user_id uuid not null references auth.users (id) on delete cascade,
		created_at timestamptz default now(),
		updated_at timestamptz default now(),
		not_after timestamptz,
		refreshed_at timestamp,
		user_agent text,
		ip inet,
		aal text default 'aal1'
	);
	create table auth.mfa_factors (
		id uuid primary key default gen_random_uuid(),
		user_id uuid not null references auth.users (id) on delete cascade,
		friendly_name text,
		factor_type text not null default 'totp',
		status text not null default 'unverified',
		secret text,
		created_at timestamptz not null default now(),
		updated_at timestamptz not null default now()
	);
	create function auth.jwt() returns jsonb language sql stable as
		$$ select nullif(current_setting('request.jwt.claims', true), '')::jsonb $$;
	create function auth.uid() returns uuid language sql stable as
		$$ select nullif(current_setting('request.jwt.claim.sub', true), '')::uuid $$;
	grant usage on schema auth, public to anon, authenticated, service_role;
	grant execute on function auth.uid(), auth.jwt() to anon, authenticated, service_role;
	-- Supabase's default privileges: the reason "revoke from public" alone is not enough.
	alter default privileges in schema public grant all on tables to anon, authenticated, service_role;
	alter default privileges in schema public grant execute on functions to anon, authenticated, service_role;
	create publication supabase_realtime;
`;

export function migrationFiles(): string[] {
	return readdirSync(MIGRATIONS)
		.filter((name) => name.endsWith('.sql'))
		.sort();
}

export interface Db {
	pg: PGlite;
	/** Creates an account the way signup does and returns its id. */
	user(username: string, email?: string): Promise<string>;
	/** Calls an RPC through the API role a request would use. `as: null` is a signed-out visitor. */
	rpc<T = any>(as: string | null, fn: string, args?: Record<string, unknown>, session?: string | null, aal?: string): Promise<T>;
	migrate(name: string): Promise<void>;
}

export async function createDb(options: { through?: string } = {}): Promise<Db> {
	const pg = await PGlite.create({ extensions: { pgcrypto } });
	await pg.exec(STUBS);
	const migrate = async (name: string) => {
		await pg.exec(readFileSync(MIGRATIONS + name, 'utf8'));
	};
	for (const name of migrationFiles()) {
		if (options.through && name > options.through) break;
		await migrate(name);
	}

	const gated = (await pg.query<{ yes: boolean }>(`select to_regprocedure('public.before_request()') is not null as yes`)).rows[0].yes;

	return {
		pg,
		migrate,
		async user(username, email = `tr_${username}@example.com`) {
			const { rows } = await pg.query<{ id: string }>(
				`insert into auth.users (email, raw_user_meta_data) values ($1, $2) returning id`,
				[email, JSON.stringify({ username })]
			);
			return rows[0].id;
		},
		async rpc(as, fn, args = {}, session = null, aal = 'aal1') {
			const names = Object.keys(args);
			const call = names.map((n, i) => `${n} => $${i + 1}`).join(', ');
			return pg.transaction(async (tx) => {
				await tx.query(`select set_config('request.jwt.claim.sub', $1, true), set_config('request.jwt.claims', $2, true)`, [as ?? '', JSON.stringify({ sub: as, session_id: session, aal })]);
				await tx.exec(`set local role ${as ? 'authenticated' : 'anon'}`);
				// PostgREST does this ahead of every call, once 0018 has told it to.
				if (gated) await tx.query('select public.before_request()');
				const { rows } = await tx.query<{ r: any }>(
					`select public.${fn}(${call}) as r`,
					names.map((n) => args[n])
				);
				return rows[0]?.r;
			});
		}
	};
}
