-- 0009_hardening — ADDITIVE. Safe to apply while the previous client is still deployed.
--
--   * essay_plaintext understands the markdown the editor actually writes, so excerpts, word counts
--     and search stop containing "**", "](https://" and ":::".
--   * slugify can no longer emit "foo---bar", which violated essays_slug_format and turned a title
--     containing " - " into a raw constraint error.
--   * save_essay locks the row it compares, lets a draft's slug follow its title until it is first
--     published, and is idempotent for creates whose response was lost.
--   * save_reading_log refuses to overwrite an existing review it was not told about.
--   * Rate-limit windows longer than an hour survive the sweeper.
--   * Search matches prefixes, and readers are searchable.
--   * API roles lose EXECUTE on everything they have no business calling.

begin;

-- ============================================================
-- 1. Text helpers
-- ============================================================
-- Postgres decides greediness for a whole expression from its first quantified atom, which is why
-- the fenced-code pattern opens with the otherwise pointless {1,1}?.
create or replace function public.essay_plaintext(p_content text)
returns text
language plpgsql
immutable
set search_path = public
as $$
declare
  t text := replace(coalesce(p_content, ''), E'\r', '');
begin
  if t = '' then return ''; end if;

  -- Blocks nobody reads as prose.
  t := regexp_replace(t, '(^|\n){1,1}? {0,3}(```|~~~)[^\n]*?\n.*?(\n {0,3}\2[^\n]*?(?=\n|$)|$)', E'\\1\n', 'g');
  t := regexp_replace(t, '\$\$.*?\$\$', ' ', 'g');
  t := regexp_replace(t, '<!--.*?-->', ' ', 'g');

  -- Line-level markers.
  t := regexp_replace(t, '(?n)^\s*:::.*$', '', 'g');
  t := regexp_replace(t, '(?n)^\s*([-*_=]\s*){3,}$', '', 'g');
  t := regexp_replace(t, '(?n)^\s*\[\^[^\]\n]+\]:\s*', '', 'g');
  t := regexp_replace(t, '(?n)^\s*(>\s*)+', '', 'g');
  t := regexp_replace(t, '(?n)^\s*#{1,6}\s+', '', 'g');
  t := regexp_replace(t, '(?n)^\s*([-*+]|[0-9]{1,9}[.)])\s+(\[[ xX]\]\s+)?', '', 'g');

  -- Inline syntax: keep the words, drop the notation.
  t := regexp_replace(t, '\[\^[^\]\n]+\]', '', 'g');
  t := regexp_replace(t, '!\[[^\]]*\]\([^)]*\)', ' ', 'g');
  t := regexp_replace(t, '\[([^\]]*)\]\([^)]*\)', '\1', 'g');
  t := regexp_replace(t, '<(https?://[^<>\s]+)>', '\1', 'g');
  t := regexp_replace(t, '<br\s*/?>', ' ', 'gi');
  t := regexp_replace(t, '</?[a-zA-Z][^<>]*>', '', 'g');
  t := regexp_replace(t, '(?<!\\)`+', '', 'g');
  t := regexp_replace(t, '(?<!\\)\*+', '', 'g');
  t := regexp_replace(t, '(?<!\\)~~', '', 'g');
  t := regexp_replace(t, '(?<![\\=])==([^=\n]+)==', '\1', 'g');
  t := regexp_replace(t, '(?<!\\)\^([^\s^]+)\^', '\1', 'g');
  t := regexp_replace(t, '(?<!\\)~([^\s~]+)~', '\1', 'g');
  t := regexp_replace(t, '(^|[^[:alnum:]_\\])_{1,3}([^\s_]|[^\s_][^_\n]*[^\s_])_{1,3}(?![[:alnum:]_])', '\1\2', 'g');
  t := regexp_replace(t, '(?<!\\)\$([^\s$]|[^\s$][^$\n]*[^\s$])\$(?![0-9])', '\1', 'g');
  t := regexp_replace(t, '\\([][\\`*_{}()#+.!>~^=|$<&:-])', '\1', 'g');

  t := replace(replace(replace(replace(replace(t,
    '&nbsp;', ' '), '&lt;', '<'), '&gt;', '>'), '&quot;', '"'), '&#39;', '''');
  t := replace(t, '&amp;', '&');

  return btrim(regexp_replace(t, '\s+', ' ', 'g'));
end;
$$;

comment on function public.essay_plaintext(text) is
  'Markdown to display text: drops code blocks, math blocks and notation, keeps link and emphasis '
  'text. IMMUTABLE because generated search columns are built on it.';

create or replace function public.slugify(p_title text)
returns text
language sql
immutable
set search_path = public
as $$
  select coalesce(
    nullif(
      btrim(
        left(
          btrim(
            regexp_replace(
              regexp_replace(
                -- NFKD splits "é" into "e" plus a combining mark; the marks are then dropped.
                regexp_replace(
                  normalize(lower(replace(replace(replace(coalesce(p_title, ''), 'ß', 'ss'), 'æ', 'ae'), 'œ', 'oe')), nfkd),
                  U&'[\0300-\036F]', '', 'g'),
                U&'[''\2018\2019"\201C\201D]', '', 'g'),
              '[^a-z0-9]+', '-', 'g'),
            '-'),
          100),
        '-'),
      ''),
    'untitled');
$$;

create or replace function public.derive_essay_fields()
returns trigger
language plpgsql
set search_path = public
as $$
declare
  body text;
begin
  body := public.essay_plaintext(new.content);
  new.word_count := public.essay_word_count(body);
  -- Long enough for the lead story on a wide screen; cards clamp it with CSS.
  new.excerpt := public.essay_excerpt(body, 480);
  if tg_op = 'UPDATE' then
    new.rev := old.rev + 1;
  end if;
  return new;
end;
$$;

-- Recompute excerpts, counts and the generated search vectors. The timestamp triggers are off so
-- this does not make every essay look edited today.
alter table public.essays disable trigger essays_set_updated_at;
update public.essays set content = content;
alter table public.essays enable trigger essays_set_updated_at;

alter table public.reading_logs disable trigger reading_logs_set_updated_at;
update public.reading_logs set title = title;
alter table public.reading_logs enable trigger reading_logs_set_updated_at;

-- Casting inside an exception block is the only way to reject "2026-02-31" without raising.
create or replace function public.try_date(p_value text)
returns date
language plpgsql
immutable
set search_path = public
as $$
begin
  if p_value is null or p_value !~ '^[0-9]{4}-[0-9]{2}-[0-9]{2}$' then return null; end if;
  return make_date(substr(p_value, 1, 4)::int, substr(p_value, 6, 2)::int, substr(p_value, 9, 2)::int);
exception when others then
  return null;
end;
$$;

-- Milliseconds lost the last three digits of a timestamptz, so rows sharing a millisecond with the
-- page boundary were skipped.
create or replace function public.encode_cursor(p_ts timestamptz, p_id uuid)
returns text
language sql
stable
set search_path = public
as $$
  select case
    when p_ts is null or p_id is null then null
    else to_char(p_ts at time zone 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS.US"Z"') || '|' || p_id::text
  end;
$$;

-- ============================================================
-- 2. Rate limiting
-- ============================================================
create or replace function public.consume_bucket(
  p_bucket text,
  p_key text,
  p_max integer,
  p_window_seconds integer
)
returns boolean
language plpgsql
security definer
set search_path = public
as $$
declare
  v_hits integer;
begin
  insert into rate_buckets as rb (bucket, bucket_key, window_start, hits)
  values (p_bucket, p_key, now(), 1)
  on conflict (bucket, bucket_key) do update
    set window_start = case
          when rb.window_start <= now() - make_interval(secs => p_window_seconds)
          then now() else rb.window_start end,
        hits = case
          when rb.window_start <= now() - make_interval(secs => p_window_seconds)
          then 1 else rb.hits + 1 end
  returning rb.hits into v_hits;

  -- Sweep this bucket only. The sweep used to cover every bucket with the caller's own window, so
  -- an autosave (60s) erased the once-a-day account-deletion counter after an hour.
  delete from rate_buckets
  where bucket = p_bucket
    and bucket_key <> p_key
    and window_start < now() - make_interval(secs => p_window_seconds);

  return v_hits <= p_max;
end;
$$;

-- ============================================================
-- 3. save_essay
-- ============================================================
-- No deployed client calls it yet, so the signature can still change.
drop function if exists public.save_essay(uuid, text, text, text, boolean, integer);

create or replace function public.save_essay(
  p_id uuid,
  p_title text,
  p_content text,
  p_is_public boolean default null,
  p_expected_rev integer default null,
  p_client_id uuid default null
)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_uid uuid := auth.uid();
  v_title text := btrim(regexp_replace(coalesce(p_title, ''), '\s+', ' ', 'g'));
  v_content text := coalesce(p_content, '');
  v_public boolean;
  v_slug text;
  v_existing public.essays;
  v_row public.essays;
begin
  if v_uid is null then
    return jsonb_build_object('ok', false, 'error', 'unauthenticated',
      'message', 'Your session expired. Sign in again.');
  end if;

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

  -- One essay save per author at a time: slug allocation reads the author's other slugs, and two
  -- tabs both creating "untitled" would otherwise race into the unique constraint.
  perform pg_advisory_xact_lock(hashtextextended('essay:' || v_uid::text, 0));

  -- A create whose response never arrived is retried with the same client id and lands on the row
  -- it already made instead of making a second one.
  select * into v_existing from public.essays
  where id = coalesce(p_id, p_client_id) and user_id = v_uid
  for update;

  if not found and p_id is not null then
    return jsonb_build_object('ok', false, 'error', 'not_found',
      'message', 'That draft no longer exists. It may have been deleted from another device.');
  end if;

  v_public := coalesce(p_is_public, v_existing.is_public, false);

  if v_public and v_content !~ '\S' then
    return jsonb_build_object('ok', false, 'error', 'validation', 'field', 'content',
      'message', 'Write something before publishing.');
  end if;

  if v_public and v_title = '' then
    return jsonb_build_object('ok', false, 'error', 'validation', 'field', 'title',
      'message', 'Give it a title before publishing.');
  end if;

  if v_existing.id is null then
    begin
      insert into public.essays (id, user_id, title, content, slug, is_public)
      values (
        coalesce(p_client_id, gen_random_uuid()), v_uid, v_title, v_content,
        public.essay_slug_for(v_uid, public.slugify(v_title), null), v_public
      )
      returning * into v_row;
    exception when unique_violation then
      -- The only id that can collide here belongs to somebody else.
      return jsonb_build_object('ok', false, 'error', 'validation', 'field', 'id',
        'message', 'Could not create this draft. Reload and try again.');
    end;
  else
    if p_expected_rev is not null and v_existing.rev <> p_expected_rev then
      return jsonb_build_object(
        'ok', false, 'error', 'conflict', 'serverRev', v_existing.rev,
        'serverUpdatedAt', v_existing.updated_at, 'serverTitle', v_existing.title,
        'serverContent', v_existing.content,
        'message', 'This essay changed since you opened it. Choose which version to keep.');
    end if;

    -- The slug follows the title until the essay is first published. After that it is somebody's
    -- bookmark and never moves.
    v_slug := v_existing.slug;
    if v_existing.published_at is null and v_title is distinct from v_existing.title then
      v_slug := public.essay_slug_for(v_uid, public.slugify(v_title), v_existing.id);
    end if;

    if v_title = v_existing.title and v_content = v_existing.content
       and v_public = v_existing.is_public then
      v_row := v_existing;
    else
      update public.essays set
        title = v_title, content = v_content, slug = v_slug, is_public = v_public
      where id = v_existing.id and user_id = v_uid
      returning * into v_row;
    end if;
  end if;

  return jsonb_build_object(
    'ok', true, 'id', v_row.id, 'slug', v_row.slug, 'title', v_row.title,
    'excerpt', v_row.excerpt, 'wordCount', v_row.word_count, 'rev', v_row.rev,
    'isPublic', v_row.is_public, 'publishedAt', v_row.published_at,
    'createdAt', v_row.created_at, 'updatedAt', v_row.updated_at
  );
end;
$$;

-- Publishing from a list has to obey the same rules as publishing from the editor.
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

  select * into v_row from public.essays where id = p_id and user_id = v_uid for update;

  if not found then
    return jsonb_build_object('ok', false, 'error', 'not_found',
      'message', 'That essay no longer exists.');
  end if;

  if coalesce(p_is_public, false) and (btrim(v_row.title) = '' or v_row.content !~ '\S') then
    return jsonb_build_object('ok', false, 'error', 'validation',
      'field', case when btrim(v_row.title) = '' then 'title' else 'content' end,
      'message', 'An essay needs a title and some text before it can be published.');
  end if;

  update public.essays set is_public = coalesce(p_is_public, false)
  where id = p_id and user_id = v_uid
  returning * into v_row;

  return jsonb_build_object('ok', true, 'id', v_row.id, 'slug', v_row.slug,
    'isPublic', v_row.is_public, 'publishedAt', v_row.published_at, 'rev', v_row.rev);
end;
$$;

-- ============================================================
-- 4. save_reading_log
-- ============================================================
create or replace function public.log_json(l public.reading_logs)
returns jsonb
language sql
stable
set search_path = public
as $$
  select jsonb_build_object(
    'id', l.id, 'bookId', public.normalize_book_id(l.book_id),
    'title', l.title, 'bookAuthor', l.author, 'coverUrl', l.cover_url,
    'rating', l.rating, 'liked', l.liked, 'reread', coalesce(l.reread, false),
    'review', l.review, 'startDate', l.start_date, 'endDate', l.end_date,
    'createdAt', l.created_at, 'updatedAt', l.updated_at);
$$;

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
  v_start_in text := nullif(btrim(coalesce(p_start_date, '')), '');
  v_end_in text := nullif(btrim(coalesce(p_end_date, '')), '');
  v_start date;
  v_end date;
  -- A reader ahead of UTC is allowed to have finished a book "tomorrow".
  v_latest date := current_date + 1;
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

  -- The cover ends up in an <img src> on other people's screens.
  if v_cover is not null and (length(v_cover) > 600 or v_cover !~ '^https://[^[:space:]]+$') then
    v_cover := null;
  end if;

  if p_rating is not null and (p_rating < 0.5 or p_rating > 5 or p_rating <> round(p_rating * 2) / 2) then
    return jsonb_build_object('ok', false, 'error', 'validation', 'field', 'rating',
      'message', 'Ratings go from half a star to five, in half-star steps.');
  end if;

  v_start := public.try_date(v_start_in);
  v_end := public.try_date(v_end_in);

  if (v_start_in is not null and v_start is null) or v_start > v_latest or v_start < date '1900-01-01' then
    return jsonb_build_object('ok', false, 'error', 'validation', 'field', 'startDate',
      'message', 'Start date must be a real date that is not in the future.');
  end if;

  if (v_end_in is not null and v_end is null) or v_end > v_latest or v_end < date '1900-01-01' then
    return jsonb_build_object('ok', false, 'error', 'validation', 'field', 'endDate',
      'message', 'Finish date must be a real date that is not in the future.');
  end if;

  if v_end < v_start then
    return jsonb_build_object('ok', false, 'error', 'validation', 'field', 'endDate',
      'message', 'You cannot finish a book before you started it.');
  end if;

  perform pg_advisory_xact_lock(hashtextextended('log:' || v_uid::text, 0));

  if p_id is not null then
    select * into v_existing from public.reading_logs where id = p_id and user_id = v_uid for update;
    if not found then
      return jsonb_build_object('ok', false, 'error', 'not_found',
        'message', 'That review no longer exists.');
    end if;
  else
    -- One book, one review. This used to update the existing row in place, so opening a blank form
    -- from search and pressing save erased a written review. Now the caller is handed the existing
    -- log and decides.
    select * into v_existing from public.reading_logs
    where user_id = v_uid and public.normalize_book_id(book_id) = v_key
    order by created_at desc limit 1;

    if found then
      return jsonb_build_object('ok', false, 'error', 'exists',
        'message', 'You have already logged this book.',
        'log', public.log_json(v_existing));
    end if;
  end if;

  -- The column is NOT NULL. A reader who only gave a finish date started no later than that.
  v_start := coalesce(v_start, least(coalesce(v_existing.start_date, current_date), coalesce(v_end, current_date)));

  if v_existing.id is null then
    insert into public.reading_logs (
      user_id, book_id, title, author, cover_url, rating, liked, reread, review, start_date, end_date
    ) values (
      v_uid, v_key, v_title, v_author, v_cover, p_rating, p_liked,
      coalesce(p_reread, false), v_review, v_start, v_end
    )
    returning * into v_row;
  else
    -- Which book a log is about is fixed: changing it would make this a different log.
    update public.reading_logs set
      title = v_title, author = v_author, cover_url = coalesce(v_cover, cover_url),
      rating = p_rating, liked = p_liked, reread = coalesce(p_reread, false),
      review = v_review, start_date = v_start, end_date = v_end
    where id = v_existing.id and user_id = v_uid
    returning * into v_row;
  end if;

  return jsonb_build_object('ok', true) || public.log_json(v_row);
end;
$$;

-- ============================================================
-- 5. rename_username
-- ============================================================
-- Password accounts sign in through a synthetic address derived from the username, so a rename has
-- to move it. An account with a real address must keep it: overwriting it would cut that reader off
-- from their own email.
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
  if u is null or u !~ '^[a-z0-9_-]{3,24}$' then raise exception 'Invalid username'; end if;
  if public.is_reserved_username(u) then raise exception 'Username is reserved'; end if;
  if exists (select 1 from public.usernames where username = u and user_id = uid) then return; end if;
  if not public.consume_bucket('rename', uid::text, 10, 86400) then
    raise exception 'Too many renames today';
  end if;

  begin
    update public.usernames set username = u where user_id = uid;
    if not found then
      insert into public.usernames (username, user_id) values (u, uid);
    end if;

    update auth.users set
      email = case when email ~ '^tr_[a-z0-9_-]+@example\.com$' then 'tr_' || u || '@example.com' else email end,
      raw_user_meta_data = coalesce(raw_user_meta_data, '{}'::jsonb) || jsonb_build_object('username', u)
    where id = uid;
  exception when unique_violation then
    raise exception 'Username already taken' using errcode = '23505';
  end;
end;
$$;

-- ============================================================
-- 6. Reads
-- ============================================================
-- reading_list is owner-only under RLS, so counting it as the caller answered 0 for every visitor.
create or replace function public.shelf_size(p_user_id uuid)
returns integer
language sql
stable
security definer
set search_path = public
as $$
  select count(*)::integer from public.reading_list where user_id = p_user_id;
$$;

create or replace function public.public_profile(p_username text)
returns jsonb
language plpgsql
stable
security invoker
set search_path = public
as $$
declare
  v_row public.usernames;
  v_essays integer;
  v_logs integer;
  v_year integer;
  v_average numeric;
begin
  select * into v_row from public.usernames
  where username = lower(trim(coalesce(p_username, '')));

  if not found then return null; end if;

  select count(*) into v_essays from public.essays where user_id = v_row.user_id and is_public;
  select count(*),
         count(*) filter (where end_date >= date_trunc('year', current_date)::date),
         round(avg(rating)::numeric, 1)
    into v_logs, v_year, v_average
  from public.reading_logs where user_id = v_row.user_id;

  return jsonb_build_object(
    'username', v_row.username, 'userId', v_row.user_id,
    'avatarSeed', v_row.avatar_seed, 'avatarUrl', v_row.avatar_url,
    'joinedAt', v_row.created_at,
    'essayCount', v_essays, 'logCount', v_logs,
    'shelfCount', public.shelf_size(v_row.user_id),
    'finishedThisYear', v_year, 'averageRating', v_average
  );
end;
$$;

-- One reader's review of one book: the page behind a shared review link.
create or replace function public.get_log(p_username text, p_book_id text)
returns jsonb
language sql
stable
security invoker
set search_path = public
as $$
  select public.log_json(l) || jsonb_build_object('author', jsonb_build_object(
      'username', u.username, 'userId', u.user_id,
      'avatarSeed', u.avatar_seed, 'avatarUrl', u.avatar_url))
  from public.usernames u
  join public.reading_logs l on l.user_id = u.user_id
  where u.username = lower(trim(coalesce(p_username, '')))
    and public.normalize_book_id(l.book_id) = public.normalize_book_id(p_book_id)
  order by l.created_at desc
  limit 1;
$$;

-- Whole words through stemming, plus the last word as a prefix so results appear while typing.
-- Quoted or negated input is left exactly as websearch parsed it.
create or replace function public.search_tsquery(p_query text)
returns tsquery
language plpgsql
stable
set search_path = public
as $$
declare
  q text := btrim(coalesce(p_query, ''));
  web tsquery := websearch_to_tsquery('english', q);
  words text[];
begin
  if q ~ '["-]' then return web; end if;
  words := array(select w from regexp_split_to_table(lower(q), '[^[:alnum:]]+') w where w <> '');
  if cardinality(words) = 0 then return web; end if;
  words[cardinality(words)] := words[cardinality(words)] || ':*';
  return web || to_tsquery('english', array_to_string(words, ' & '));
end;
$$;

create or replace function public.like_pattern(p_query text)
returns text
language sql
immutable
set search_path = public
as $$
  select '%' || replace(replace(replace(btrim(coalesce(p_query, '')), '\', '\\'), '%', '\%'), '_', '\_') || '%';
$$;

create or replace function public.search_essays(p_query text, p_limit integer default 30)
returns jsonb
language plpgsql
stable
security invoker
set search_path = public
as $$
declare
  v_q text := left(btrim(coalesce(p_query, '')), 200);
  v_tsq tsquery;
  v_like text;
  v_items jsonb;
begin
  if v_q = '' then return '[]'::jsonb; end if;
  v_tsq := public.search_tsquery(v_q);
  v_like := public.like_pattern(v_q);

  with page as (
    select
      e.id, e.slug, e.title, e.excerpt, e.word_count,
      coalesce(e.published_at, e.created_at) as at,
      ts_rank(e.search_vector, v_tsq) + case when e.title ilike v_like then 1 else 0 end as rank,
      u.username, u.user_id, u.avatar_seed, u.avatar_url
    from public.essays e
    join public.usernames u on u.user_id = e.user_id
    where e.is_public
      and (e.search_vector @@ v_tsq or e.title ilike v_like)
    order by rank desc, at desc, e.id desc
    limit public.clamp_limit(p_limit, 30, 60)
  )
  select coalesce(jsonb_agg(jsonb_build_object(
      'id', id, 'slug', slug, 'title', title, 'excerpt', excerpt,
      'wordCount', word_count, 'publishedAt', at, 'rank', rank,
      'author', jsonb_build_object(
        'username', username, 'userId', user_id,
        'avatarSeed', avatar_seed, 'avatarUrl', avatar_url)
    ) order by rank desc, at desc, id desc), '[]'::jsonb)
  into v_items
  from page;

  return v_items;
end;
$$;

create or replace function public.search_logs(p_query text, p_limit integer default 30)
returns jsonb
language plpgsql
stable
security invoker
set search_path = public
as $$
declare
  v_q text := left(btrim(coalesce(p_query, '')), 200);
  v_tsq tsquery;
  v_like text;
  v_items jsonb;
begin
  if v_q = '' then return '[]'::jsonb; end if;
  v_tsq := public.search_tsquery(v_q);
  v_like := public.like_pattern(v_q);

  with page as (
    select
      l.id, l.book_id, l.title, l.author as book_author, l.cover_url, l.rating, l.liked, l.reread,
      left(coalesce(l.review, ''), 400) as review, l.start_date, l.end_date, l.created_at,
      ts_rank(l.search_vector, v_tsq)
        + case when l.title ilike v_like or l.author ilike v_like then 1 else 0 end as rank,
      u.username, u.user_id, u.avatar_seed, u.avatar_url
    from public.reading_logs l
    join public.usernames u on u.user_id = l.user_id
    where l.search_vector @@ v_tsq or l.title ilike v_like or l.author ilike v_like
    order by rank desc, l.created_at desc, l.id desc
    limit public.clamp_limit(p_limit, 30, 60)
  )
  select coalesce(jsonb_agg(jsonb_build_object(
      'id', id, 'bookId', public.normalize_book_id(book_id), 'title', title,
      'bookAuthor', book_author, 'coverUrl', cover_url, 'rating', rating, 'liked', liked,
      'reread', coalesce(reread, false), 'review', review, 'startDate', start_date,
      'endDate', end_date, 'createdAt', created_at, 'rank', rank,
      'author', jsonb_build_object(
        'username', username, 'userId', user_id,
        'avatarSeed', avatar_seed, 'avatarUrl', avatar_url)
    ) order by rank desc, created_at desc, id desc), '[]'::jsonb)
  into v_items
  from page;

  return v_items;
end;
$$;

create or replace function public.search_readers(p_query text, p_limit integer default 20)
returns jsonb
language sql
stable
security invoker
set search_path = public
as $$
  with page as (
    select u.username, u.user_id, u.avatar_seed, u.avatar_url,
           (select count(*) from public.essays e where e.user_id = u.user_id and e.is_public) as essays,
           (select count(*) from public.reading_logs l where l.user_id = u.user_id) as logs,
           position(lower(ltrim(btrim(p_query), '@')) in u.username) as pos
    from public.usernames u
    where ltrim(btrim(coalesce(p_query, '')), '@') <> ''
      and u.username like lower(public.like_pattern(ltrim(btrim(p_query), '@')))
    order by pos, length(u.username), u.username
    limit public.clamp_limit(p_limit, 20, 50)
  )
  select coalesce(jsonb_agg(jsonb_build_object(
      'username', username, 'userId', user_id, 'avatarSeed', avatar_seed, 'avatarUrl', avatar_url,
      'essayCount', essays, 'logCount', logs
    ) order by pos, length(username), username), '[]'::jsonb)
  from page;
$$;

-- ============================================================
-- 7. Privileges
-- ============================================================
-- Supabase's default privileges grant EXECUTE to anon and authenticated directly, so the
-- "revoke ... from public" after each earlier definition removed nothing.
do $$
declare
  fn record;
begin
  for fn in
    select p.oid::regprocedure as sig, p.proname as name
    from pg_proc p
    where p.pronamespace = 'public'::regnamespace
      and p.prokind = 'f'
      -- extension members are not ours to change
      and not exists (select 1 from pg_depend d where d.objid = p.oid and d.deptype = 'e')
  loop
    if fn.name in (
      -- needs a session
      'save_essay', 'set_essay_visibility', 'delete_essay', 'save_reading_log', 'delete_reading_log',
      'add_to_shelf', 'remove_from_shelf', 'save_avatar_url', 'save_avatar_seed',
      'delete_own_account', 'rename_username', 'register_username', 'get_avatar_seed',
      'get_avatar_url', 'get_own_data_usage', 'get_own_essay', 'get_own_logs', 'get_own_shelf',
      'my_profile'
    ) then
      execute format('revoke all on function %s from public, anon', fn.sig);
      execute format('grant execute on function %s to authenticated', fn.sig);
    elsif fn.name in (
      -- triggers and internals: nobody calls these through the API
      'derive_essay_fields', 'set_essays_published_at', 'set_essays_updated_at',
      'set_reading_logs_updated_at', 'handle_auth_user_username', 'consume_bucket', 'essay_slug_for'
    ) then
      execute format('revoke all on function %s from public, anon, authenticated', fn.sig);
    end if;
  end loop;
end;
$$;

grant execute on function public.is_username_available(text) to anon, authenticated;
grant execute on function public.public_profile(text) to anon, authenticated;
grant execute on function public.shelf_size(uuid) to anon, authenticated;
grant execute on function public.get_log(text, text) to anon, authenticated;
grant execute on function public.log_json(public.reading_logs) to anon, authenticated;
grant execute on function public.search_tsquery(text) to anon, authenticated;
grant execute on function public.like_pattern(text) to anon, authenticated;
grant execute on function public.search_essays(text, integer) to anon, authenticated;
grant execute on function public.search_logs(text, integer) to anon, authenticated;
grant execute on function public.search_readers(text, integer) to anon, authenticated;

alter function public.essay_word_count(text) set search_path = public;
alter function public.essay_excerpt(text, integer) set search_path = public;
alter function public.normalize_book_id(text) set search_path = public;
alter function public.set_essays_published_at() set search_path = public;
alter function public.set_essays_updated_at() set search_path = public;
alter function public.set_reading_logs_updated_at() set search_path = public;
alter function public.clamp_limit(integer, integer, integer) set search_path = public;
alter function public.decode_cursor(text) set search_path = public;
alter function public.encode_date_cursor(date, uuid) set search_path = public;
alter function public.decode_date_cursor(text) set search_path = public;

commit;
