-- 0001_baseline: reproduce the production schema exactly as it stood on 2026-10-24.
--
-- Production had drifted from this repository: reading_logs and reading_list existed in no
-- migration, essays carried an extra is_published column, and 21 overlapping RLS policies had
-- accumulated from both the dashboard and the migration files. This file exists so that
-- `supabase db reset` produces the database the application was actually running against.
--
-- It is written to be idempotent: it is a no-op on the live project and a full definition on a
-- fresh one. Deliberate changes are layered on in 0002.

create table if not exists public.usernames (
  username text primary key,
  user_id uuid not null unique references auth.users (id) on delete cascade,
  avatar_seed text,
  created_at timestamptz not null default now(),
  avatar_url text,
  constraint usernames_format check (username ~ '^[a-z0-9_-]{3,24}$')
);
alter table public.usernames enable row level security;

create table if not exists public.essays (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  title text not null default '',
  slug text not null,
  content text not null default '',
  is_published boolean not null default false,
  is_public boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  published_at timestamptz,
  constraint essays_slug_format check (slug ~ '^[a-z0-9]+(?:-[a-z0-9]+)*$'),
  constraint essays_draft_not_public check (is_published = true or is_public = false),
  constraint essays_user_id_slug_key unique (user_id, slug)
);
alter table public.essays enable row level security;

create table if not exists public.reading_logs (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  book_id text not null,
  title text not null,
  author text,
  cover_url text,
  rating real,
  liked boolean,
  review text,
  read_date text not null default '',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  start_date text,
  end_date text,
  reread boolean default false
);
alter table public.reading_logs enable row level security;

create table if not exists public.reading_list (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  book_id text not null,
  title text not null,
  author text,
  cover_i integer,
  added_at timestamptz default now(),
  first_publish_year integer,
  constraint reading_list_user_id_book_id_key unique (user_id, book_id)
);
alter table public.reading_list enable row level security;

-- Indexes as they existed in production.
create index if not exists essays_user_id_idx on public.essays (user_id);
create index if not exists essays_is_public_idx on public.essays (is_public) where is_public = true;
create index if not exists essays_user_drafts_idx on public.essays (user_id, updated_at desc) where is_published = false;
create index if not exists essays_user_published_idx on public.essays (user_id, published_at desc) where is_published = true;
create index if not exists essays_public_slug_idx on public.essays (slug) where is_published = true and is_public = true;

-- Triggers and functions as they existed in production.
create or replace function public.set_essays_updated_at()
returns trigger language plpgsql as $$
begin
  new.updated_at := now();
  return new;
end;
$$;

drop trigger if exists essays_set_updated_at on public.essays;
create trigger essays_set_updated_at
  before update on public.essays
  for each row execute function public.set_essays_updated_at();

create or replace function public.is_username_available(p_username text)
returns boolean language plpgsql security definer set search_path = public as $$
declare u text := lower(trim(p_username));
begin
  if u is null or u = '' or u !~ '^[a-z0-9_-]{3,24}$' then return false; end if;
  return not exists (select 1 from public.usernames where username = u);
end;
$$;

create or replace function public.register_username(p_username text)
returns void language plpgsql security definer set search_path = public as $$
declare u text := lower(trim(p_username)); uid uuid := auth.uid();
begin
  if uid is null then raise exception 'Not authenticated'; end if;
  if u is null or u = '' or u !~ '^[a-z0-9_-]{3,24}$' then raise exception 'Invalid username'; end if;
  begin
    insert into public.usernames (username, user_id) values (u, uid);
  exception when unique_violation then
    if exists (select 1 from public.usernames where username = u and user_id = uid) then return; end if;
    raise exception 'Username already taken' using errcode = '23505';
  end;
end;
$$;

create or replace function public.rename_username(p_new_username text)
returns void language plpgsql security definer set search_path = public, auth as $$
declare
  uid uuid := auth.uid();
  u text := lower(trim(p_new_username));
  old_u text; v_seed text; v_url text; new_email text;
begin
  if uid is null then raise exception 'Not authenticated'; end if;
  if u is null or u = '' or u !~ '^[a-z0-9_-]{3,24}$' then raise exception 'Invalid username'; end if;

  select username, avatar_seed, avatar_url into old_u, v_seed, v_url
    from public.usernames where user_id = uid order by username limit 1;

  if old_u is not null and old_u = u then return; end if;
  if exists (select 1 from public.usernames where username = u and user_id <> uid) then
    raise exception 'Username already taken' using errcode = '23505';
  end if;

  new_email := 'tr_' || u || '@example.com';
  delete from public.usernames where user_id = uid;
  insert into public.usernames (username, user_id, avatar_seed, avatar_url) values (u, uid, v_seed, v_url);
  update auth.users set
    email = new_email,
    raw_user_meta_data = coalesce(raw_user_meta_data, '{}'::jsonb) || jsonb_build_object('username', u)
    where id = uid;
end;
$$;

create or replace function public.get_avatar_seed()
returns text language plpgsql security definer set search_path = public as $$
declare uid uuid := auth.uid(); seed text;
begin
  if uid is null then return null; end if;
  select avatar_seed into seed from public.usernames where user_id = uid limit 1;
  return seed;
end;
$$;

create or replace function public.save_avatar_seed(p_seed text)
returns void language plpgsql security definer set search_path = public as $$
declare uid uuid := auth.uid();
begin
  if uid is null then raise exception 'Not authenticated'; end if;
  update public.usernames set avatar_seed = p_seed where user_id = uid;
end;
$$;

create or replace function public.get_avatar_url()
returns text language plpgsql security definer set search_path = public as $$
declare uid uuid := auth.uid(); url text;
begin
  if uid is null then return null; end if;
  select avatar_url into url from public.usernames where user_id = uid limit 1;
  return url;
end;
$$;

create or replace function public.save_avatar_url(p_url text)
returns void language plpgsql security definer set search_path = public as $$
declare uid uuid := auth.uid();
begin
  if uid is null then raise exception 'Not authenticated'; end if;
  update public.usernames set avatar_url = p_url where user_id = uid;
end;
$$;

create or replace function public.handle_auth_user_username()
returns trigger language plpgsql security definer set search_path = public, auth as $$
declare u text;
begin
  u := lower(trim(coalesce(new.raw_user_meta_data->>'username', '')));
  if u = '' or u !~ '^[a-z0-9_-]{3,24}$' then return new; end if;
  begin
    insert into public.usernames (username, user_id) values (u, new.id);
  exception when unique_violation then
    raise exception 'Username already taken' using errcode = '23505';
  end;
  return new;
end;
$$;

drop trigger if exists on_auth_user_username on auth.users;
create trigger on_auth_user_username
  after insert on auth.users
  for each row execute function public.handle_auth_user_username();

-- get_own_data_usage as it existed, still carrying the Lift Tracker keys it was forked with.
create or replace function public.get_own_data_usage()
returns jsonb language plpgsql security definer set search_path = public as $$
declare uid uuid := auth.uid(); profile_count int := 0; essay_count int := 0;
begin
  if uid is null then raise exception 'Not authenticated'; end if;
  select count(*)::int into profile_count from public.usernames where user_id = uid;
  select count(*)::int into essay_count from public.essays where user_id = uid;
  return jsonb_build_object(
    'templates', profile_count, 'exercises', 0, 'schedule', 0,
    'workout_history', 0, 'tracked_stats', 0, 'stat_logs', 0,
    'essays', essay_count,
    'estimated_bytes', (profile_count * 250) + (essay_count * 1800), 'exact', true);
end;
$$;

grant execute on function public.is_username_available(text) to anon, authenticated;
grant execute on function public.register_username(text) to authenticated;
grant execute on function public.rename_username(text) to authenticated;
grant execute on function public.get_avatar_seed() to authenticated;
grant execute on function public.save_avatar_seed(text) to authenticated;
grant execute on function public.get_avatar_url() to authenticated;
grant execute on function public.save_avatar_url(text) to authenticated;
grant execute on function public.get_own_data_usage() to authenticated;
grant select on public.usernames to anon;

-- The 21 policies production had accumulated. Duplicate and overlapping definitions are
-- reproduced faithfully here and consolidated in 0002.
drop policy if exists "essays_select_own" on public.essays;
create policy "essays_select_own" on public.essays for select to authenticated using (user_id = auth.uid());
drop policy if exists "essays_select_public" on public.essays;
create policy "essays_select_public" on public.essays for select to anon, authenticated using (is_published = true and is_public = true);
drop policy if exists "essays_select_public_or_own" on public.essays;
create policy "essays_select_public_or_own" on public.essays for select to anon, authenticated using (is_public = true or user_id = auth.uid());
drop policy if exists "essays_insert_own" on public.essays;
create policy "essays_insert_own" on public.essays for insert to authenticated with check (user_id = auth.uid());
drop policy if exists "essays_update_own" on public.essays;
create policy "essays_update_own" on public.essays for update to authenticated using (user_id = auth.uid()) with check (user_id = auth.uid());
drop policy if exists "essays_delete_own" on public.essays;
create policy "essays_delete_own" on public.essays for delete to authenticated using (user_id = auth.uid());

drop policy if exists "reading_logs_select" on public.reading_logs;
create policy "reading_logs_select" on public.reading_logs for select using (auth.uid() = user_id);
drop policy if exists "reading_logs_select_all" on public.reading_logs;
create policy "reading_logs_select_all" on public.reading_logs for select to anon, authenticated using (true);
drop policy if exists "reading_logs_insert" on public.reading_logs;
create policy "reading_logs_insert" on public.reading_logs for insert with check (auth.uid() = user_id);
drop policy if exists "reading_logs_insert_own" on public.reading_logs;
create policy "reading_logs_insert_own" on public.reading_logs for insert to authenticated with check (user_id = auth.uid());
drop policy if exists "reading_logs_update" on public.reading_logs;
create policy "reading_logs_update" on public.reading_logs for update using (auth.uid() = user_id);
drop policy if exists "reading_logs_update_own" on public.reading_logs;
create policy "reading_logs_update_own" on public.reading_logs for update to authenticated using (user_id = auth.uid()) with check (user_id = auth.uid());
drop policy if exists "reading_logs_delete" on public.reading_logs;
create policy "reading_logs_delete" on public.reading_logs for delete using (auth.uid() = user_id);
drop policy if exists "reading_logs_delete_own" on public.reading_logs;
create policy "reading_logs_delete_own" on public.reading_logs for delete to authenticated using (user_id = auth.uid());

drop policy if exists "Users can read their own reading list" on public.reading_list;
create policy "Users can read their own reading list" on public.reading_list for select using (auth.uid() = user_id);
drop policy if exists "Users can add to their own reading list" on public.reading_list;
create policy "Users can add to their own reading list" on public.reading_list for insert with check (auth.uid() = user_id);
drop policy if exists "Users can remove from their own reading list" on public.reading_list;
create policy "Users can remove from their own reading list" on public.reading_list for delete using (auth.uid() = user_id);

drop policy if exists "usernames_select_anon" on public.usernames;
create policy "usernames_select_anon" on public.usernames for select to anon using (true);
drop policy if exists "usernames_select_auth" on public.usernames;
create policy "usernames_select_auth" on public.usernames for select to authenticated using (true);

-- Realtime publication members.
do $$ begin alter publication supabase_realtime add table public.essays; exception when duplicate_object then null; end; $$;
do $$ begin alter publication supabase_realtime add table public.usernames; exception when duplicate_object then null; end; $$;
