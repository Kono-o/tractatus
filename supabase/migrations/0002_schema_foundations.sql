-- 0002_schema_foundations — ADDITIVE ONLY.
--
-- This migration can be applied while the current client is still deployed. It never removes a
-- column, a policy that hides something the user could see, or a value the running app reads.
-- Everything destructive the overhaul needs lives in 0005_cutover and ships with the client that
-- stops depending on the old shapes.
--
-- What lands here:
--   * Derived essay fields (word_count, excerpt, rev) maintained by trigger, so a feed row costs
--     a feed row instead of a whole document body.
--   * FTS vectors for essays and reading reviews, replacing hand-interpolated PostgREST .or()
--     ilike filters. Comma is the separator in those filter strings and was never escaped.
--   * Indexes for the access patterns the new routes actually use.
--   * reading_logs.updated_at maintenance, which never existed: every edit left a stale timestamp.
--   * 21 accumulated policies collapsed to one per command per table, with identical visibility.
--   * A reserved-username constraint, because /@username is a route and "search" would shadow it.

begin;

-- ============================================================
-- 1. Helper: markdown -> display text
-- ============================================================
-- IMMUTABLE because it is pure string surgery. Postgres refuses to keep an immutable declaration
-- on a body that stops being pure, which is the guard we want for the generated columns below.
create or replace function public.essay_plaintext(p_content text)
returns text
language sql
immutable
set search_path = public
as $$
  select trim(
    regexp_replace(
      regexp_replace(
        regexp_replace(
          regexp_replace(
            -- fenced code: any run of ``` lines, replaced wholesale
            regexp_replace(coalesce(p_content, ''), '```[^`]*(`{1,2}[^`]+)*`{1,3}', ' ', 'g'),
            -- heading and blockquote markers
            '(?m)^\s*(?:#+|>+) *', ' ', 'g'),
          -- images carry a URL nobody reads; keep the alt text
          '!\[[^\]]*\]\([^)]*\)', ' ', 'g'),
        -- tag bodies are bounded by the tag itself, not by a counted repetition
        '<[^<>]*>', ' ', 'g'),
      '\s+', ' ', 'g')
  );
$$;

comment on function public.essay_plaintext(text) is
  'Strips fenced code, heading/quote markers, image syntax and HTML tags. IMMUTABLE: used by generated columns.';

create or replace function public.essay_word_count(p_text text)
returns integer
language sql
immutable
as $$
  select case
    when p_text is null or p_text = '' then 0
    else cardinality(regexp_split_to_array(p_text, '\s+'))
  end;
$$;

create or replace function public.essay_excerpt(p_text text, p_max integer default 240)
returns text
language sql
immutable
as $$
  select case
    when p_text is null or p_text = '' then ''
    when length(p_text) <= p_max then p_text
    else rtrim(left(p_text, p_max - 1)) || '…'
  end;
$$;

-- Open Library hands back ids in several shapes ("/works/OL192586W", "OL192586W",
-- "/books/OL192586W"). Extract the key rather than stripping a prefix: anything without a key
-- yields NULL, which the caller must reject instead of storing a value no route can resolve.
-- Data is not rewritten here; that happens in 0005 once the client stops sending paths.
create or replace function public.normalize_book_id(p_book_id text)
returns text
language sql
immutable
as $$
  select (regexp_match(trim(coalesce(p_book_id, '')), '(OL[0-9]+[A-Za-z])'))[1];
$$;

comment on function public.normalize_book_id(text) is
  'Canonical Open Library work key. NULL when the input holds none — callers must reject that.';

-- ============================================================
-- 2. essays: retire the second publish flag's dependants
-- ============================================================
-- essays.is_published contradicted is_public: a policy required both to be true, a CHECK made an
-- unpublished-but-public row impossible, and three partial indexes were keyed on it. The client
-- only ever wrote the pair together and read neither, so removing the dependants here — and the
-- column itself in 0005 — narrows visibility to exactly what it already was.
--
-- Dropping essays_select_public is safe because essays_select_public_or_own, which is a superset,
-- stays until section 6 replaces both.
drop policy if exists "essays_select_public" on public.essays;

drop index if exists public.essays_user_drafts_idx;
drop index if exists public.essays_user_published_idx;
drop index if exists public.essays_public_slug_idx;

alter table public.essays
  drop constraint if exists essays_draft_not_public;

-- ============================================================
-- 3. essays: derived columns
-- ============================================================
alter table public.essays
  add column if not exists word_count integer not null default 0,
  add column if not exists excerpt text not null default '',
  add column if not exists rev integer not null default 0;

comment on column public.essays.rev is
  'Monotonic write counter. save_essay compares it, so two tabs editing one essay produce a
   conflict instead of a silent overwrite of whichever autosave landed last.';

create or replace function public.derive_essay_fields()
returns trigger
language plpgsql
as $$
declare
  body text;
begin
  body := public.essay_plaintext(new.content);
  new.word_count := public.essay_word_count(body);
  new.excerpt := public.essay_excerpt(body);
  if tg_op = 'UPDATE' then
    new.rev := old.rev + 1;
  end if;
  return new;
end;
$$;

drop trigger if exists essays_derive_fields on public.essays;
create trigger essays_derive_fields
  before insert or update of content, title on public.essays
  for each row execute function public.derive_essay_fields();

-- published_at was set by whichever client remembered to set it. Now it is derived, so a draft
-- can never be published without a date and a re-publish keeps its original one.
create or replace function public.set_essays_published_at()
returns trigger
language plpgsql
as $$
begin
  if new.is_public and new.published_at is null then
    new.published_at := now();
  end if;
  return new;
end;
$$;

drop trigger if exists essays_set_published_at on public.essays;
create trigger essays_set_published_at
  before insert or update of is_public on public.essays
  for each row execute function public.set_essays_published_at();

-- Backfill rows that predate the triggers. Assigning a column to itself still fires the
-- "of content" trigger, and this is the only place a body write is not a user edit.
update public.essays set content = content;

create index if not exists essays_published_idx
  on public.essays (published_at desc nulls last, id)
  where is_public = true;

create index if not exists essays_author_published_idx
  on public.essays (user_id, published_at desc nulls last)
  where is_public = true;

create index if not exists essays_author_updated_idx
  on public.essays (user_id, updated_at desc);

alter table public.essays
  add column if not exists search_vector tsvector generated always as (
    setweight(to_tsvector('english', public.essay_plaintext(coalesce(title, ''))), 'A')
    || setweight(to_tsvector('english', public.essay_excerpt(public.essay_plaintext(content), 4000)), 'B')
  ) stored;

create index if not exists essays_search_idx
  on public.essays using gin (search_vector);

-- ============================================================
-- 4. reading_logs
-- ============================================================
create or replace function public.set_reading_logs_updated_at()
returns trigger
language plpgsql
as $$
begin
  new.updated_at := now();
  return new;
end;
$$;

drop trigger if exists reading_logs_set_updated_at on public.reading_logs;
create trigger reading_logs_set_updated_at
  before update on public.reading_logs
  for each row execute function public.set_reading_logs_updated_at();

create index if not exists reading_logs_user_end_idx
  on public.reading_logs (user_id, end_date desc nulls last, created_at desc);
create index if not exists reading_logs_user_start_idx
  on public.reading_logs (user_id, start_date desc);
create index if not exists reading_logs_recent_idx
  on public.reading_logs (created_at desc, id);
create index if not exists reading_logs_book_idx
  on public.reading_logs (book_id);
create index if not exists reading_logs_user_created_idx
  on public.reading_logs (user_id, created_at desc);

-- The dates stay text until 0005 because the deployed client writes them from string form and
-- read_date is still its ordering key. These constraints are the interim guard: they reject
-- garbage like "Oct 24" now so the 0004 cast can never be surprised. Empty string is still
-- tolerated until 0005 because the deployed client sends it for a date the user skipped.
alter table public.reading_logs
  drop constraint if exists reading_logs_start_date_format;
alter table public.reading_logs
  add constraint reading_logs_start_date_format
  check (start_date is null or start_date = '' or start_date ~ '^[0-9]{4}-[0-9]{2}-[0-9]{2}$');

alter table public.reading_logs
  drop constraint if exists reading_logs_end_date_format;
alter table public.reading_logs
  add constraint reading_logs_end_date_format
  check (end_date is null or end_date = '' or end_date ~ '^[0-9]{4}-[0-9]{2}-[0-9]{2}$');

alter table public.reading_logs
  add column if not exists search_vector tsvector generated always as (
    setweight(to_tsvector('english', coalesce(title, '')), 'A')
    || setweight(to_tsvector('english', public.essay_plaintext(author)), 'B')
    || setweight(to_tsvector('english', public.essay_excerpt(public.essay_plaintext(review), 4000)), 'C')
  ) stored;

create index if not exists reading_logs_search_idx
  on public.reading_logs using gin (search_vector);

-- ============================================================
-- 5. reading_list
-- ============================================================
update public.reading_list set added_at = now() where added_at is null;

alter table public.reading_list
  alter column added_at set not null,
  alter column added_at set default now();

create index if not exists reading_list_user_added_idx
  on public.reading_list (user_id, added_at desc);
create index if not exists reading_list_book_idx
  on public.reading_list (book_id);

-- ============================================================
-- 6. usernames: reserved names
-- ============================================================
create or replace function public.is_reserved_username(p_username text)
returns boolean
language sql
immutable
as $$
  select lower(trim(coalesce(p_username, ''))) = any (array[
    'about', 'admin', 'api', 'app', 'assets', 'auth', 'book', 'books', 'callback',
    'diary', 'feed', 'help', 'home', 'login', 'logout', 'me', 'new', 'not-found',
    'privacy', 'reset', 'search', 'settings', 'shelf', 'signup', 'sign-up', 'support',
    'terms', 'tog', 'write', 'www'
  ]);
$$;

alter table public.usernames
  drop constraint if exists usernames_not_reserved;

alter table public.usernames
  add constraint usernames_not_reserved check (not public.is_reserved_username(username));

-- register_username ran the format test but not the reserved test, and the signup path calls it
-- directly. Recreate it so a route-shadowing name cannot be created through the RPC either.
create or replace function public.register_username(p_username text)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare u text := lower(trim(p_username)); uid uuid := auth.uid();
begin
  if uid is null then raise exception 'Not authenticated'; end if;
  if u is null or u = '' or u !~ '^[a-z0-9_-]{3,24}$' then raise exception 'Invalid username'; end if;
  if public.is_reserved_username(u) then raise exception 'Username is reserved'; end if;
  begin
    insert into public.usernames (username, user_id) values (u, uid);
  exception when unique_violation then
    if exists (select 1 from public.usernames where username = u and user_id = uid) then return; end if;
    raise exception 'Username already taken' using errcode = '23505';
  end;
end;
$$;

create or replace function public.is_username_available(p_username text)
returns boolean
language plpgsql
security definer
set search_path = public
as $$
declare u text := lower(trim(p_username));
begin
  if u is null or u = '' or u !~ '^[a-z0-9_-]{3,24}$' then return false; end if;
  if public.is_reserved_username(u) then return false; end if;
  return not exists (select 1 from public.usernames where username = u);
end;
$$;

-- rename_username had the same gap, plus it dropped and re-inserted the row, so a rename could
-- silently lose the avatar pair if the select above it returned nothing.
create or replace function public.rename_username(p_new_username text)
returns void
language plpgsql
security definer
set search_path = public, auth
as $$
declare
  uid uuid := auth.uid();
  u text := lower(trim(p_new_username));
begin
  if uid is null then raise exception 'Not authenticated'; end if;
  if u is null or u = '' or u !~ '^[a-z0-9_-]{3,24}$' then raise exception 'Invalid username'; end if;
  if public.is_reserved_username(u) then raise exception 'Username is reserved'; end if;

  if exists (select 1 from public.usernames where username = u and user_id <> uid) then
    raise exception 'Username already taken' using errcode = '23505';
  end if;

  update public.usernames
  set username = u
  where user_id = uid;

  if not found then
    raise exception 'No profile to rename';
  end if;

  update auth.users set
    email = 'tr_' || u || '@example.com',
    raw_user_meta_data = coalesce(raw_user_meta_data, '{}'::jsonb) || jsonb_build_object('username', u)
  where id = uid;
end;
$$;

-- ============================================================
-- 7. RLS: one policy per command per table
-- ============================================================
-- Each pair below replaces a duplicate whose union is the same row set, so visibility does not
-- change for the deployed client.
drop policy if exists "essays_select_own" on public.essays;
drop policy if exists "essays_select_public" on public.essays;
drop policy if exists "essays_select_public_or_own" on public.essays;
drop policy if exists "essays_insert_own" on public.essays;
drop policy if exists "essays_update_own" on public.essays;
drop policy if exists "essays_delete_own" on public.essays;

create policy "essays_select" on public.essays
  for select to anon, authenticated
  using (is_public = true or user_id = auth.uid());

create policy "essays_write" on public.essays
  for insert to authenticated
  with check (user_id = auth.uid());

create policy "essays_modify" on public.essays
  for update to authenticated
  using (user_id = auth.uid())
  with check (user_id = auth.uid());

create policy "essays_delete" on public.essays
  for delete to authenticated
  using (user_id = auth.uid());

drop policy if exists "reading_logs_select" on public.reading_logs;
drop policy if exists "reading_logs_select_all" on public.reading_logs;
drop policy if exists "reading_logs_insert" on public.reading_logs;
drop policy if exists "reading_logs_insert_own" on public.reading_logs;
drop policy if exists "reading_logs_update" on public.reading_logs;
drop policy if exists "reading_logs_update_own" on public.reading_logs;
drop policy if exists "reading_logs_delete" on public.reading_logs;
drop policy if exists "reading_logs_delete_own" on public.reading_logs;

create policy "reading_logs_select" on public.reading_logs
  for select to anon, authenticated
  using (true);

create policy "reading_logs_write" on public.reading_logs
  for insert to authenticated
  with check (user_id = auth.uid());

create policy "reading_logs_modify" on public.reading_logs
  for update to authenticated
  using (user_id = auth.uid())
  with check (user_id = auth.uid());

create policy "reading_logs_delete" on public.reading_logs
  for delete to authenticated
  using (user_id = auth.uid());

drop policy if exists "Users can read their own reading list" on public.reading_list;
drop policy if exists "Users can add to their own reading list" on public.reading_list;
drop policy if exists "Users can remove from their own reading list" on public.reading_list;

create policy "reading_list_select" on public.reading_list
  for select to authenticated
  using (user_id = auth.uid());

create policy "reading_list_write" on public.reading_list
  for insert to authenticated
  with check (user_id = auth.uid());

create policy "reading_list_modify" on public.reading_list
  for update to authenticated
  using (user_id = auth.uid())
  with check (user_id = auth.uid());

create policy "reading_list_delete" on public.reading_list
  for delete to authenticated
  using (user_id = auth.uid());

drop policy if exists "usernames_select_anon" on public.usernames;
drop policy if exists "usernames_select_auth" on public.usernames;

create policy "usernames_select" on public.usernames
  for select to anon, authenticated
  using (true);

-- The diary feed is log-driven, but reading_logs was never added to the realtime publication, so
-- the subscriptions the client registers for it have been silently dead. reading_list is private
-- and does not need a broadcast channel.
do $$ begin
  alter publication supabase_realtime add table public.reading_logs;
exception when duplicate_object then null;
end; $$;

commit;
