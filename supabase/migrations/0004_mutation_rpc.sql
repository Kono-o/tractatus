-- 0004_mutation_rpc — writes, with the validation the server never had.
--
-- Every mutation the application performs today is an unsigned PostgREST request whose rules live
-- in browser code: title length, rating range, slug shape, ownership. Nothing on the server ever
-- checked any of it, and `saveEssay` last-write-wins with no precondition, so two tabs open on one
-- essay silently overwrite each other and the loser's edits are gone. That is the defect the whole
-- overhaul is nominally about.
--
-- These functions are SECURITY DEFINER, so they re-assert ownership on every statement
-- (`where user_id = auth.uid()`) rather than relying on RLS to do it for them, and they validate
-- before touching a table.
--
-- Expected failures come back as {"ok":false,"error":...,"message":...} rather than as raised
-- exceptions. PostgREST flattens a raised exception into a 400 with the SQLSTATE in a field the
-- client would have to pattern-match on; an envelope is one shape the client can switch on, and it
-- keeps a rate limit from looking like a crash.

begin;

-- ============================================================
-- 0. reading_logs dates become real dates
-- ============================================================
-- This belongs here rather than in 0002 because 0004's functions are the first code that writes
-- these columns with an explicit type. A text column cannot accept a date parameter without a
-- cast that assignment context does not provide, so the column moves to `date` in the same
-- transaction as the writer that assumes it.
--
-- The deployed client is unaffected: it sends the same YYYY-MM-DD string and PostgREST casts it,
-- and it receives the same string back. read_date stays until 0005.
do $$
declare
  bad text;
begin
  select min(start_date) into bad
  from public.reading_logs
  where coalesce(start_date, '') <> ''
    and start_date !~ '^[0-9]{4}-[0-9]{2}-[0-9]{2}$';

  if bad is not null then
    raise exception 'reading_logs.start_date holds a non-ISO value (%); resolve it before running 0004', bad;
  end if;

  select min(end_date) into bad
  from public.reading_logs
  where coalesce(end_date, '') <> ''
    and end_date !~ '^[0-9]{4}-[0-9]{2}-[0-9]{2}$';

  if bad is not null then
    raise exception 'reading_logs.end_date holds a non-ISO value (%); resolve it before running 0004', bad;
  end if;

  if exists (
    select 1 from public.reading_logs
    where coalesce(nullif(read_date, ''), '') <> ''
      and coalesce(nullif(start_date, ''), '') <> ''
      and read_date <> start_date
  ) then
    raise exception 'reading_logs.read_date diverges from start_date; refusing to proceed';
  end if;
end;
$$;

update public.reading_logs
  set start_date = nullif(read_date, '')
  where nullif(start_date, '') is null;

update public.reading_logs
  set start_date = to_char(created_at, 'YYYY-MM-DD')
  where nullif(start_date, '') is null;

update public.reading_logs
  set end_date = null
  where coalesce(end_date, '') = '';

-- A CHECK that pattern-matches a text column cannot survive the column becoming a date.
alter table public.reading_logs
  drop constraint if exists reading_logs_start_date_format;

alter table public.reading_logs
  drop constraint if exists reading_logs_end_date_format;

alter table public.reading_logs
  alter column start_date type date using start_date::date,
  alter column end_date type date using end_date::date;

-- A log without a start date is a defect, not a state: save_reading_log fills one on every write
-- and the backfill above filled every existing row.
alter table public.reading_logs
  alter column start_date set not null,
  alter column start_date set default current_date;

alter table public.reading_logs
  drop constraint if exists reading_logs_date_order;

alter table public.reading_logs
  add constraint reading_logs_date_order check (end_date is null or end_date >= start_date);

-- ============================================================
-- 1. Essays
-- ============================================================
create or replace function public.save_essay(
  p_id uuid,
  p_title text,
  p_content text,
  p_slug text,
  p_is_public boolean,
  p_expected_rev integer default null
)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_uid uuid := auth.uid();
  v_title text := btrim(coalesce(p_title, ''));
  v_content text := coalesce(p_content, '');
  v_publish boolean := coalesce(p_is_public, false);
  v_slug text;
  v_existing public.essays;
  v_row public.essays;
begin
  if v_uid is null then
    return jsonb_build_object('ok', false, 'error', 'unauthenticated',
      'message', 'Your session expired. Sign in again.');
  end if;

  -- Autosave calls this on a timer, so the window is short and the ceiling high: a minute of
  -- keystroke-rate saves is not a rate limit the honest user ever sees.
  if not public.consume_bucket('essay_save', v_uid::text, 120, 60) then
    return jsonb_build_object('ok', false, 'error', 'rate_limited',
      'message', 'You are saving very quickly. Wait a moment and try again.');
  end if;

  if length(v_title) > 200 then
    return jsonb_build_object('ok', false, 'error', 'validation', 'field', 'title',
      'message', 'Titles are limited to 200 characters.');
  end if;

  if length(v_content) > 200000 then
    return jsonb_build_object('ok', false, 'error', 'validation', 'field', 'content',
      'message', 'This essay is too long to save (200,000 characters).');
  end if;

  if v_publish and v_content = '' then
    return jsonb_build_object('ok', false, 'error', 'validation', 'field', 'content',
      'message', 'Write something before publishing.');
  end if;

  if p_id is null then
    insert into public.essays (user_id, title, content, slug, is_public)
    values (
      v_uid,
      case when v_title = '' then 'Untitled' else v_title end,
      v_content,
      public.essay_slug_for(v_uid, public.slugify(case when v_title = '' then 'Untitled' else v_title end), null),
      v_publish
    )
    returning * into v_row;
  else
    select * into v_existing from public.essays where id = p_id and user_id = v_uid;

    if not found then
      return jsonb_build_object('ok', false, 'error', 'not_found',
        'message', 'That draft no longer exists. It may have been deleted from another device.');
    end if;

    -- The caller sends back the rev it read. A mismatch means something else wrote this essay in
    -- the meantime — a second tab, another device — and a blind write here would discard it.
    if p_expected_rev is not null and v_existing.rev <> p_expected_rev then
      return jsonb_build_object(
        'ok', false, 'error', 'conflict', 'serverRev', v_existing.rev,
        'serverUpdatedAt', v_existing.updated_at, 'serverTitle', v_existing.title,
        'serverContent', v_existing.content,
        'message', 'This essay changed since you opened it. Choose which version to keep.');
    end if;

    -- The slug is a URL. Re-deriving it from a later title edit would break every link already
    -- pointing at the essay, so it only moves when the caller asks for it explicitly. The test is
    -- on the raw argument, not on slugify(p_slug): slugify answers '' with 'untitled', so a
    -- missing argument would otherwise look like a requested rename.
    if nullif(btrim(coalesce(p_slug, '')), '') is not null then
      v_slug := public.slugify(p_slug);
    else
      v_slug := v_existing.slug;
    end if;

    if v_slug is distinct from v_existing.slug and exists (
      select 1 from public.essays
      where user_id = v_uid and slug = v_slug and id <> v_existing.id
    ) then
      v_slug := public.essay_slug_for(v_uid, v_slug, p_id);
    end if;

    update public.essays set
      title = case when v_title = '' then 'Untitled' else v_title end,
      content = v_content,
      slug = v_slug,
      is_public = v_publish
    where id = p_id and user_id = v_uid
    returning * into v_row;
  end if;

  return jsonb_build_object(
    'ok', true,
    'id', v_row.id,
    'slug', v_row.slug,
    'title', v_row.title,
    'excerpt', v_row.excerpt,
    'wordCount', v_row.word_count,
    'rev', v_row.rev,
    'isPublic', v_row.is_public,
    'publishedAt', v_row.published_at,
    'createdAt', v_row.created_at,
    'updatedAt', v_row.updated_at
  );
end;
$$;

revoke all on function public.save_essay(uuid, text, text, text, boolean, integer) from public;
grant execute on function public.save_essay(uuid, text, text, text, boolean, integer) to authenticated;

create or replace function public.set_essay_visibility(p_id uuid, p_is_public boolean)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_uid uuid := auth.uid();
  v_row public.essays;
begin
  if v_uid is null then
    return jsonb_build_object('ok', false, 'error', 'unauthenticated',
      'message', 'Your session expired. Sign in again.');
  end if;

  if not public.consume_bucket('essay_publish', v_uid::text, 60, 3600) then
    return jsonb_build_object('ok', false, 'error', 'rate_limited',
      'message', 'Too many publish changes this hour. Wait a moment.');
  end if;

  update public.essays
  set is_public = coalesce(p_is_public, false)
  where id = p_id and user_id = v_uid
  returning * into v_row;

  if not found then
    return jsonb_build_object('ok', false, 'error', 'not_found',
      'message', 'That essay no longer exists.');
  end if;

  return jsonb_build_object('ok', true, 'id', v_row.id, 'slug', v_row.slug,
    'isPublic', v_row.is_public, 'publishedAt', v_row.published_at, 'rev', v_row.rev);
end;
$$;

revoke all on function public.set_essay_visibility(uuid, boolean) from public;
grant execute on function public.set_essay_visibility(uuid, boolean) to authenticated;

create or replace function public.delete_essay(p_id uuid)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_uid uuid := auth.uid();
  v_slug text;
begin
  if v_uid is null then
    return jsonb_build_object('ok', false, 'error', 'unauthenticated',
      'message', 'Your session expired. Sign in again.');
  end if;

  -- Deletion is the one action here that has no undo, so it gets an hour-scale budget.
  if not public.consume_bucket('essay_delete', v_uid::text, 20, 3600) then
    return jsonb_build_object('ok', false, 'error', 'rate_limited',
      'message', 'Too many deletions this hour. Wait before deleting more.');
  end if;

  delete from public.essays where id = p_id and user_id = v_uid
  returning slug into v_slug;

  if v_slug is null then
    return jsonb_build_object('ok', false, 'error', 'not_found',
      'message', 'That essay no longer exists.');
  end if;

  return jsonb_build_object('ok', true, 'slug', v_slug);
end;
$$;

revoke all on function public.delete_essay(uuid) from public;
grant execute on function public.delete_essay(uuid) to authenticated;

-- ============================================================
-- 2. Reading logs
-- ============================================================
create or replace function public.save_reading_log(
  p_id uuid,
  p_book_id text,
  p_title text,
  p_author text,
  p_cover_url text,
  p_rating numeric,
  p_liked boolean,
  p_reread boolean,
  p_review text,
  p_start_date text,
  p_end_date text
)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_uid uuid := auth.uid();
  v_key text;
  v_title text := btrim(coalesce(p_title, ''));
  v_author text := nullif(btrim(coalesce(p_author, '')), '');
  v_review text := nullif(btrim(coalesce(p_review, '')), '');
  v_cover text := nullif(btrim(coalesce(p_cover_url, '')), '');
  v_start date;
  v_end date;
  v_row public.reading_logs;
  v_existing public.reading_logs;
begin
  if v_uid is null then
    return jsonb_build_object('ok', false, 'error', 'unauthenticated',
      'message', 'Your session expired. Sign in again.');
  end if;

  if not public.consume_bucket('log_save', v_uid::text, 60, 3600) then
    return jsonb_build_object('ok', false, 'error', 'rate_limited',
      'message', 'You are logging books too quickly. Wait a moment.');
  end if;

  v_key := public.normalize_book_id(p_book_id);
  if v_key is null then
    return jsonb_build_object('ok', false, 'error', 'validation', 'field', 'book',
      'message', 'That book could not be identified. Search for it again.');
  end if;

  if v_title = '' then
    return jsonb_build_object('ok', false, 'error', 'validation', 'field', 'title',
      'message', 'A book needs a title.');
  end if;

  if length(v_title) > 300 or length(coalesce(v_author, '')) > 300 then
    return jsonb_build_object('ok', false, 'error', 'validation', 'field', 'title',
      'message', 'That title or author is too long.');
  end if;

  if length(coalesce(v_review, '')) > 5000 then
    return jsonb_build_object('ok', false, 'error', 'validation', 'field', 'review',
      'message', 'Reviews are limited to 5,000 characters.');
  end if;

  if length(coalesce(v_cover, '')) > 600 then
    return jsonb_build_object('ok', false, 'error', 'validation', 'field', 'cover',
      'message', 'That cover URL is too long.');
  end if;

  -- Half-star granularity: the picker only ever produces it, and accepting anything else would
  -- let a hand-crafted request store a rating no interface can display consistently.
  if p_rating is not null and (p_rating < 0 or p_rating > 5 or p_rating <> round(p_rating * 2) / 2) then
    return jsonb_build_object('ok', false, 'error', 'validation', 'field', 'rating',
      'message', 'Ratings go from 0 to 5 in half-star steps.');
  end if;

  -- Declaring these with a cast would evaluate it before any of this runs, so a malformed value
  -- would leave as a Postgres error instead of a shaped message. Validate the string, then cast.
  if coalesce(nullif(btrim(coalesce(p_start_date, '')), ''), '') <> ''
     and btrim(p_start_date) !~ '^[0-9]{4}-[0-9]{2}-[0-9]{2}$' then
    return jsonb_build_object('ok', false, 'error', 'validation', 'field', 'startDate',
      'message', 'Start date must be a real date.');
  end if;

  if coalesce(nullif(btrim(coalesce(p_end_date, '')), ''), '') <> ''
     and btrim(p_end_date) !~ '^[0-9]{4}-[0-9]{2}-[0-9]{2}$' then
    return jsonb_build_object('ok', false, 'error', 'validation', 'field', 'endDate',
      'message', 'Finish date must be a real date.');
  end if;

  v_start := nullif(btrim(coalesce(p_start_date, '')), '')::date;
  v_end := nullif(btrim(coalesce(p_end_date, '')), '')::date;

  if v_start is not null and v_end is not null and v_end < v_start then
    return jsonb_build_object('ok', false, 'error', 'validation', 'field', 'endDate',
      'message', 'You cannot finish a book before you started it.');
  end if;

  if p_id is null then
    -- One book, one review. A second log for the same work silently becomes a duplicate in the
    -- diary and on the book page, so the row is updated in place instead.
    select * into v_existing
    from public.reading_logs
    where user_id = v_uid and public.normalize_book_id(book_id) = v_key
    order by created_at desc
    limit 1;

    if found then
      update public.reading_logs set
        title = v_title, author = v_author, cover_url = v_cover,
        rating = p_rating, liked = p_liked, reread = coalesce(p_reread, false),
        review = v_review,
        start_date = coalesce(v_start, current_date),
        end_date = v_end
      where id = v_existing.id and user_id = v_uid
      returning * into v_row;
    else
      insert into public.reading_logs (
        user_id, book_id, title, author, cover_url, rating, liked, reread, review,
        start_date, end_date
      ) values (
        v_uid, v_key, v_title, v_author, v_cover, p_rating, p_liked,
        coalesce(p_reread, false), v_review,
        coalesce(v_start, current_date), v_end
      )
      returning * into v_row;
    end if;
  else
    select * into v_existing from public.reading_logs where id = p_id and user_id = v_uid;

    if not found then
      return jsonb_build_object('ok', false, 'error', 'not_found',
        'message', 'That review no longer exists.');
    end if;

    update public.reading_logs set
      book_id = v_key, title = v_title, author = v_author, cover_url = v_cover,
      rating = p_rating, liked = p_liked, reread = coalesce(p_reread, false),
      review = v_review,
      start_date = coalesce(v_start, v_existing.start_date),
      end_date = v_end
    where id = p_id and user_id = v_uid
    returning * into v_row;
  end if;

  return jsonb_build_object(
    'ok', true, 'id', v_row.id,
    'bookId', public.normalize_book_id(v_row.book_id),
    'title', v_row.title, 'bookAuthor', v_row.author, 'coverUrl', v_row.cover_url,
    'rating', v_row.rating, 'liked', v_row.liked, 'reread', v_row.reread,
    'review', v_row.review, 'startDate', v_row.start_date, 'endDate', v_row.end_date,
    'createdAt', v_row.created_at, 'updatedAt', v_row.updated_at
  );
end;
$$;

revoke all on function public.save_reading_log(uuid, text, text, text, text, numeric, boolean, boolean, text, text, text) from public;
grant execute on function public.save_reading_log(uuid, text, text, text, text, numeric, boolean, boolean, text, text, text) to authenticated;

create or replace function public.delete_reading_log(p_id uuid)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_uid uuid := auth.uid();
  v_id uuid;
begin
  if v_uid is null then
    return jsonb_build_object('ok', false, 'error', 'unauthenticated',
      'message', 'Your session expired. Sign in again.');
  end if;

  if not public.consume_bucket('log_delete', v_uid::text, 20, 3600) then
    return jsonb_build_object('ok', false, 'error', 'rate_limited',
      'message', 'Too many deletions this hour. Wait before deleting more.');
  end if;

  delete from public.reading_logs where id = p_id and user_id = v_uid returning id into v_id;

  if v_id is null then
    return jsonb_build_object('ok', false, 'error', 'not_found',
      'message', 'That review no longer exists.');
  end if;

  return jsonb_build_object('ok', true, 'id', v_id);
end;
$$;

revoke all on function public.delete_reading_log(uuid) from public;
grant execute on function public.delete_reading_log(uuid) to authenticated;

-- ============================================================
-- 3. Shelf
-- ============================================================
-- Matching is done through normalize_book_id rather than an equality test on the stored column,
-- because production keeps "/works/OL…" until 0005. Without this, a book already on the shelf
-- would be added a second time in canonical form the moment the new client shipped.
create or replace function public.add_to_shelf(
  p_book_id text,
  p_title text,
  p_author text,
  p_cover_i integer,
  p_first_publish_year integer
)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_uid uuid := auth.uid();
  v_key text;
  v_title text := btrim(coalesce(p_title, ''));
  v_row public.reading_list;
  v_existing public.reading_list;
  v_total integer;
begin
  if v_uid is null then
    return jsonb_build_object('ok', false, 'error', 'unauthenticated',
      'message', 'Your session expired. Sign in again.');
  end if;

  if not public.consume_bucket('shelf_add', v_uid::text, 120, 3600) then
    return jsonb_build_object('ok', false, 'error', 'rate_limited',
      'message', 'You are adding books too quickly. Wait a moment.');
  end if;

  v_key := public.normalize_book_id(p_book_id);
  if v_key is null then
    return jsonb_build_object('ok', false, 'error', 'validation', 'field', 'book',
      'message', 'That book could not be identified. Search for it again.');
  end if;

  if v_title = '' or length(v_title) > 300 then
    return jsonb_build_object('ok', false, 'error', 'validation', 'field', 'title',
      'message', 'A shelf entry needs a title.');
  end if;

  if p_cover_i is not null and p_cover_i < 0 then
    return jsonb_build_object('ok', false, 'error', 'validation', 'field', 'cover',
      'message', 'That cover reference is not valid.');
  end if;

  select * into v_existing
  from public.reading_list
  where user_id = v_uid and public.normalize_book_id(book_id) = v_key
  order by added_at desc
  limit 1;

  if found then
    -- Already shelved: refresh metadata rather than reject, so a re-tap is never an error.
    update public.reading_list set
      title = v_title,
      author = nullif(btrim(coalesce(p_author, '')), ''),
      cover_i = coalesce(p_cover_i, cover_i),
      first_publish_year = coalesce(p_first_publish_year, first_publish_year)
    where id = v_existing.id and user_id = v_uid
    returning * into v_row;
  else
    select count(*) into v_total from public.reading_list where user_id = v_uid;

    if coalesce(v_total, 0) >= 3000 then
      return jsonb_build_object('ok', false, 'error', 'limit',
        'message', 'Your shelf holds 3,000 books. Remove one to add another.');
    end if;

    insert into public.reading_list (user_id, book_id, title, author, cover_i, first_publish_year)
    values (v_uid, v_key, v_title, nullif(btrim(coalesce(p_author, '')), ''), p_cover_i, p_first_publish_year)
    returning * into v_row;
  end if;

  return jsonb_build_object(
    'ok', true, 'id', v_row.id,
    'bookId', public.normalize_book_id(v_row.book_id), 'title', v_row.title,
    'bookAuthor', v_row.author, 'coverI', v_row.cover_i,
    'firstPublishYear', v_row.first_publish_year, 'addedAt', v_row.added_at,
    'wasAlreadyThere', v_existing.id is not null
  );
end;
$$;

revoke all on function public.add_to_shelf(text, text, text, integer, integer) from public;
grant execute on function public.add_to_shelf(text, text, text, integer, integer) to authenticated;

create or replace function public.remove_from_shelf(p_book_id text)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_uid uuid := auth.uid();
  v_key text;
  v_id uuid;
begin
  if v_uid is null then
    return jsonb_build_object('ok', false, 'error', 'unauthenticated',
      'message', 'Your session expired. Sign in again.');
  end if;

  v_key := public.normalize_book_id(p_book_id);
  if v_key is null then
    return jsonb_build_object('ok', false, 'error', 'validation', 'field', 'book',
      'message', 'That book could not be identified.');
  end if;

  delete from public.reading_list
  where user_id = v_uid and public.normalize_book_id(book_id) = v_key
  returning id into v_id;

  if v_id is null then
    return jsonb_build_object('ok', true, 'removed', false);
  end if;

  return jsonb_build_object('ok', true, 'removed', true, 'id', v_id);
end;
$$;

revoke all on function public.remove_from_shelf(text) from public;
grant execute on function public.remove_from_shelf(text) to authenticated;

-- ============================================================
-- 4. Avatar
-- ============================================================
-- These two change return type from void to jsonb, and Postgres refuses to alter a function's
-- return type in place.
drop function if exists public.save_avatar_url(text);
drop function if exists public.save_avatar_seed(text);

-- The URL an avatar points at was written straight from the client, so any string was acceptable:
-- a data: URI, an http: link, or somebody else's account host. The upload route is what mints the
-- real URL, so this accepts an absolute https URL of sane length and nothing else. NULL clears it.
create or replace function public.save_avatar_url(p_url text)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_uid uuid := auth.uid();
  v_url text := nullif(btrim(coalesce(p_url, '')), '');
begin
  if v_uid is null then
    return jsonb_build_object('ok', false, 'error', 'unauthenticated',
      'message', 'Your session expired. Sign in again.');
  end if;

  if not public.consume_bucket('avatar_url', v_uid::text, 20, 3600) then
    return jsonb_build_object('ok', false, 'error', 'rate_limited',
      'message', 'Too many avatar changes this hour. Wait a moment.');
  end if;

  if v_url is not null and (
    length(v_url) > 600
    or v_url !~ '^https://[^[:space:]/]+(/[^[:space:]]*)?$'
    or v_url ~ '@'
  ) then
    return jsonb_build_object('ok', false, 'error', 'validation', 'field', 'avatarUrl',
      'message', 'That avatar address is not valid.');
  end if;

  update public.usernames set avatar_url = v_url where user_id = v_uid;

  if not found then
    return jsonb_build_object('ok', false, 'error', 'not_found',
      'message', 'No profile to update.');
  end if;

  return jsonb_build_object('ok', true, 'avatarUrl', v_url);
end;
$$;

revoke all on function public.save_avatar_url(text) from public;
grant execute on function public.save_avatar_url(text) to authenticated;

create or replace function public.save_avatar_seed(p_seed text)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_uid uuid := auth.uid();
  v_seed text := nullif(btrim(coalesce(p_seed, '')), '');
begin
  if v_uid is null then
    return jsonb_build_object('ok', false, 'error', 'unauthenticated',
      'message', 'Your session expired. Sign in again.');
  end if;

  if not public.consume_bucket('avatar_seed', v_uid::text, 120, 60) then
    return jsonb_build_object('ok', false, 'error', 'rate_limited',
      'message', 'You are changing the identicon too quickly.');
  end if;

  -- The seed is fed to a identicon generator; anything longer than a short token is a signal that
  -- the caller is not the picker.
  if v_seed is not null and v_seed !~ '^[A-Za-z0-9_-]{1,64}$' then
    return jsonb_build_object('ok', false, 'error', 'validation', 'field', 'avatarSeed',
      'message', 'That avatar seed is not valid.');
  end if;

  update public.usernames set avatar_seed = v_seed where user_id = v_uid;

  if not found then
    return jsonb_build_object('ok', false, 'error', 'not_found', 'message', 'No profile to update.');
  end if;

  return jsonb_build_object('ok', true, 'avatarSeed', v_seed);
end;
$$;

revoke all on function public.save_avatar_seed(text) from public;
grant execute on function public.save_avatar_seed(text) to authenticated;

-- ============================================================
-- 5. Account deletion
-- ============================================================
-- The client has carried a handler for this function being missing since the copy was written; it
-- has never existed.
create or replace function public.delete_own_account(p_confirm text)
returns jsonb
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_uid uuid := auth.uid();
  v_username text;
  v_counts jsonb;
begin
  if v_uid is null then
    return jsonb_build_object('ok', false, 'error', 'unauthenticated',
      'message', 'Your session expired. Sign in again.');
  end if;

  if not public.consume_bucket('delete_account', v_uid::text, 3, 86400) then
    return jsonb_build_object('ok', false, 'error', 'rate_limited',
      'message', 'Account deletion is limited to three attempts a day.');
  end if;

  select username into v_username from public.usernames where user_id = v_uid;

  -- Typed confirmation, matched against the row rather than the caller's own claim, so a script
  -- cannot delete an account without knowing which username it belongs to.
  if v_username is null or lower(btrim(coalesce(p_confirm, ''))) <> v_username then
    return jsonb_build_object('ok', false, 'error', 'confirmation',
      'message', 'Type your username to confirm deletion.');
  end if;

  select jsonb_build_object(
    'essays', (select count(*) from public.essays where user_id = v_uid),
    'logs', (select count(*) from public.reading_logs where user_id = v_uid),
    'shelf', (select count(*) from public.reading_list where user_id = v_uid)
  ) into v_counts;

  -- Explicit deletes rather than relying on the auth.users cascade: the cascade is real, but an
  -- account deletion whose completeness depends on a foreign key nobody re-reads is not a
  -- deletion worth trusting.
  delete from public.essays where user_id = v_uid;
  delete from public.reading_logs where user_id = v_uid;
  delete from public.reading_list where user_id = v_uid;
  delete from public.usernames where user_id = v_uid;
  delete from auth.users where id = v_uid;

  return jsonb_build_object('ok', true, 'username', v_username, 'removed', v_counts);
end;
$$;

revoke all on function public.delete_own_account(text) from public;
grant execute on function public.delete_own_account(text) to authenticated;

commit;
