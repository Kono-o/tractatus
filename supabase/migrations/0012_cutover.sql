-- 0012_cutover — the destructive half.
--
-- APPLY THIS AFTER the client that stops reading these columns is live. The new client talks to
-- 0003/0004 RPCs only, so it is unaffected by what happens here; the client deployed before it is
-- not, which is why this file is separate.
--
--   * essays.is_published: no policy, index or constraint references it since 0002.
--   * reading_logs.read_date: gone. It was byte-identical to start_date in every production row.
--   * start_date/end_date became real dates in 0004; read_date, the text column that duplicated
--     start_date, goes here.
--   * book_id: "/works/OL192586W" becomes "OL192586W", so it can be a URL segment and a join key
--     without a normalisation call at every site. 0003 already normalises on read, so the new
--     client renders correctly before and after this runs.
--   * Direct table writes are revoked from the API roles. From here on, the only way to change
--     data is through a function that validates it.

-- Formerly numbered 0005. It was never applied anywhere, so it was renumbered to sit after the
-- additive work it has to follow; otherwise `supabase db push` would run it first.

begin;

-- ============================================================
-- 1. essays
-- ============================================================
alter table public.essays
  drop column if exists is_published;

-- The (user_id, slug) unique constraint from the baseline is what enforces slug uniqueness now —
-- the constraint the repository's old setup.sql claimed was global, which it never was in
-- production and is not: the route is /@username/slug.

-- ============================================================
-- 2. read_date
-- ============================================================
-- start_date became a real date in 0004. What is left here is the duplicate column that shadowed
-- it. Re-checked rather than assumed, because rows written between 0002 and now came from a client
-- that still filled read_date.
do $$
begin
  if exists (
    select 1 from public.reading_logs
    where coalesce(nullif(read_date, ''), '') <> ''
      and read_date is distinct from to_char(start_date, 'YYYY-MM-DD')
  ) then
    raise exception 'reading_logs.read_date diverges from start_date; refusing to drop it';
  end if;
end;
$$;

alter table public.reading_logs
  drop column if exists read_date;

-- ============================================================
-- 3. Canonical book ids
-- ============================================================
update public.reading_logs set book_id = public.normalize_book_id(book_id)
where public.normalize_book_id(book_id) is distinct from book_id;

update public.reading_list set book_id = public.normalize_book_id(book_id)
where public.normalize_book_id(book_id) is distinct from book_id;

-- Any row the normaliser could not resolve is now NULL and would fail here with a readable
-- message instead of an opaque NOT NULL violation.
do $$
begin
  if exists (select 1 from public.reading_logs where book_id is null)
     or exists (select 1 from public.reading_list where book_id is null) then
    raise exception 'Some rows hold a book id that is not an Open Library key; fix them before 0012';
  end if;
end;
$$;

alter table public.reading_logs
  alter column book_id set not null;

alter table public.reading_logs
  drop constraint if exists reading_logs_book_id_format;

alter table public.reading_logs
  add constraint reading_logs_book_id_format check (book_id ~ '^OL[0-9]{1,10}[A-Za-z]$');

alter table public.reading_list
  drop constraint if exists reading_list_book_id_format;

alter table public.reading_list
  add constraint reading_list_book_id_format check (book_id ~ '^OL[0-9]{1,10}[A-Za-z]$');

-- One review per book per reader. save_reading_log has always treated this as a rule; the schema
-- never enforced it, so a race could produce two rows for the same work.
create unique index if not exists reading_logs_user_book_key
  on public.reading_logs (user_id, book_id);

-- ============================================================
-- 4. Close the direct-write path
-- ============================================================
-- RLS decided who could write; nothing decided whether what they wrote was valid. With the
-- mutation RPCs live, the tables do not need to be writable by the API roles at all.
revoke insert, update, delete on public.essays from anon, authenticated;
revoke insert, update, delete on public.reading_logs from anon, authenticated;
revoke insert, update, delete on public.reading_list from anon, authenticated;

-- usernames is written only through register/rename/avatar RPCs, all SECURITY DEFINER.
revoke insert, update, delete on public.usernames from anon, authenticated;

-- Select stays: the read RPCs are SECURITY INVOKER and read these tables as the caller.
grant select on public.essays, public.reading_logs, public.reading_list, public.usernames to anon, authenticated;
comment on table public.rate_buckets is
  'Server-side fixed-window counters. RLS with no policies and no readable rows: only SECURITY '
  'DEFINER functions touch it, and they are the only writers left.';

-- ============================================================
-- 5. Retire functions only the old client called
-- ============================================================
drop function if exists public.get_feed(integer, text);
drop function if exists public.profile_list(text);
drop function if exists public.get_avatar_seed();
drop function if exists public.get_avatar_url();

commit;
