-- 0003_read_rpc — the read surface, plus the server-side counters every 0004 mutation needs.
--
-- Before this, reads were assembled in the browser: `select('*')` for the feed (so every card
-- pulled full essay bodies), an author join done as one extra query per list item, and search done
-- with interpolated PostgREST `.or()` filters. `.or()` splits on commas and the search term was
-- passed through unescaped, so a query containing a comma silently changed shape.
--
-- These functions are SECURITY INVOKER: RLS decides visibility, so someone else's draft cannot be
-- read through them any more than through the table.
--
-- They all return jsonb. A `returns table(...)` RPC is baked into the PostgREST schema cache, which
-- turns a migration and a deploy into two steps that can be performed out of order; jsonb has no
-- cached signature.
--
-- Every book id is normalised on the way out. Production stores "/works/OL192586W" and 0005 rewrites
-- it to "OL192586W", so normalising here means the same client build works on both sides of the
-- cutover. That costs the book_id index on these few paths; at this table size that is free, and it
-- removes an ordering constraint between the migration and the deploy.

begin;

-- ============================================================
-- 1. Fixed-window rate limiting
-- ============================================================
-- The previous limiter was a Map in the browser: per tab, cleared by a refresh, and a signal to
-- nobody. A bucket row is keyed by (bucket, subject) and windowed on the server.
create table if not exists public.rate_buckets (
  bucket text not null,
  bucket_key text not null,
  window_start timestamptz not null default now(),
  hits integer not null default 0,
  constraint rate_buckets_hits_positive check (hits >= 0),
  primary key (bucket, bucket_key)
);

alter table public.rate_buckets enable row level security;

comment on table public.rate_buckets is
  'Server-side fixed-window counters. RLS with no policies: only SECURITY DEFINER functions reach '
  'it, so no client can read, reset, or burn a bucket.';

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
  -- A bucket that has aged out restarts at 1 instead of sliding. A sliding window needs two rows
  -- to be correct; these limits are all written as fixed windows anyway.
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

  -- Only live windows need to exist. Sweeping here avoids depending on a scheduled job that may
  -- not be configured on the project.
  delete from rate_buckets
  where window_start < now() - make_interval(secs => greatest(p_window_seconds * 4, 3600));

  return v_hits <= p_max;
end;
$$;

-- Deliberately not granted to anon/authenticated: a callable limiter is a button that lets a user
-- lock themselves out of their own writes. Only SECURITY DEFINER functions run it, as the owner.
revoke all on function public.consume_bucket(text, text, integer, integer) from public;
revoke all on function public.consume_bucket(text, text, integer, integer) from anon, authenticated;

-- ============================================================
-- 2. Shared vocabulary
-- ============================================================
create or replace function public.clamp_limit(p_limit integer, p_default integer, p_max integer)
returns integer
language sql
immutable
as $$
  select least(greatest(coalesce(p_limit, p_default), 1), p_max);
$$;

-- Cursor codec: "<timestamptz>|<uuid>". Opaque to the client, and unlike an offset it cannot skip
-- or repeat a row when something new is published while the reader is still scrolling.
create or replace function public.encode_cursor(p_ts timestamptz, p_id uuid)
returns text
language sql
stable
as $$
  select case
    when p_ts is null or p_id is null then null
    else to_char(p_ts at time zone 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS.MS"Z"') || '|' || p_id::text
  end;
$$;

create or replace function public.decode_cursor(p_cursor text)
returns table (ts timestamptz, id uuid)
language sql
stable
as $$
  select nullif(split_part(coalesce(p_cursor, ''), '|', 1), '')::timestamptz,
         nullif(split_part(coalesce(p_cursor, ''), '|', 2), '')::uuid;
$$;

-- The diary groups by calendar day, not by instant. A day has no timezone, so its cursor carries a
-- bare date: routing it through a timestamptz would make the page boundary move with the session
-- timezone and silently drop or repeat every row on that day.
create or replace function public.encode_date_cursor(p_day date, p_id uuid)
returns text
language sql
immutable
as $$
  select case
    when p_day is null or p_id is null then null
    else to_char(p_day, 'YYYY-MM-DD') || '|' || p_id::text
  end;
$$;

create or replace function public.decode_date_cursor(p_cursor text)
returns table (day date, id uuid)
language sql
stable
as $$
  select nullif(split_part(coalesce(p_cursor, ''), '|', 1), '')::date,
         nullif(split_part(coalesce(p_cursor, ''), '|', 2), '')::uuid;
$$;

-- Accents fold through an explicit map instead of unaccent: that extension is not guaranteed to sit
-- in the API search_path, and a slug that silently degrades because a dependency is missing is
-- worse than one that is merely ASCII.
create or replace function public.slugify(p_title text)
returns text
language sql
immutable
as $$
  select left(
    coalesce(
      nullif(
        btrim(
          regexp_replace(
            regexp_replace(
              translate(
                lower(btrim(coalesce(p_title, ''))),
                'àáâãäåèéêëìíîïòóôõöùúûüñçœæ',
                'aaaaaaeeeeiiiiooooouuuunceae'),
            '[^a-z0-9[:space:]-]', ' ', 'g'),
          '\s+', '-', 'g'),
        '-'),
      ''),
    'untitled'),
  110);
$$;

create or replace function public.essay_slug_for(p_user_id uuid, p_base text, p_ignore_id uuid)
returns text
language plpgsql
security invoker
set search_path = public
as $$
declare
  v_base text := left(coalesce(nullif(p_base, ''), 'untitled'), 112);
  v_candidate text;
  v_n integer := 0;
begin
  -- Slugs are unique per author, not globally: the route is /@username/slug, so two people may each
  -- publish "on-writing" and keep their own URL.
  loop
    v_candidate := case when v_n = 0 then v_base else v_base || '-' || (v_n + 1)::text end;
    exit when not exists (
      select 1 from public.essays
      where user_id = p_user_id and slug = v_candidate and id is distinct from p_ignore_id
    );
    v_n := v_n + 1;
    if v_n > 200 then
      raise exception 'Could not derive a unique slug for this title';
    end if;
  end loop;
  return v_candidate;
end;
$$;

revoke all on function public.essay_slug_for(uuid, text, uuid) from public;

create or replace function public.username_to_uuid(p_username text)
returns uuid
language sql
security invoker
set search_path = public
as $$
  select user_id from public.usernames
  where username = lower(trim(coalesce(p_username, '')))
  limit 1;
$$;

revoke all on function public.username_to_uuid(text) from public;
grant execute on function public.username_to_uuid(text) to anon, authenticated;

-- ============================================================
-- 3. The front page feed
-- ============================================================
create or replace function public.get_feed(p_limit integer default 30, p_cursor text default null)
returns jsonb
language plpgsql
stable
security invoker
set search_path = public
as $$
declare
  v_limit integer;
  v_ts timestamptz;
  v_id uuid;
  v_items jsonb;
  v_tail_id uuid;
  v_tail_ts timestamptz;
begin
  v_limit := public.clamp_limit(p_limit, 30, 60);
  select ts, id into v_ts, v_id from public.decode_cursor(p_cursor);

  with merged as (
    select
      coalesce(e.published_at, e.created_at) as sor,
      e.id,
      jsonb_build_object(
        'kind', 'essay',
        'id', e.id,
        'slug', e.slug,
        'title', e.title,
        'excerpt', e.excerpt,
        'wordCount', e.word_count,
        'publishedAt', coalesce(e.published_at, e.created_at),
        'updatedAt', e.updated_at,
        'isPublic', e.is_public,
        'author', jsonb_build_object(
          'username', u.username, 'userId', u.user_id,
          'avatarSeed', u.avatar_seed, 'avatarUrl', u.avatar_url)
      ) as data
    from public.essays e
    join public.usernames u on u.user_id = e.user_id
    where e.is_public = true
      and (v_ts is null or (coalesce(e.published_at, e.created_at), e.id) < (v_ts, v_id))

    union all

    select
      l.created_at as sor,
      l.id,
      jsonb_build_object(
        'kind', 'log',
        'id', l.id,
        'bookId', public.normalize_book_id(l.book_id),
        'title', l.title,
        'bookAuthor', l.author,
        'coverUrl', l.cover_url,
        'rating', l.rating,
        'liked', l.liked,
        'reread', l.reread,
        'review', left(coalesce(l.review, ''), 600),
        'startDate', l.start_date,
        'endDate', l.end_date,
        'createdAt', l.created_at,
        'author', jsonb_build_object(
          'username', u.username, 'userId', u.user_id,
          'avatarSeed', u.avatar_seed, 'avatarUrl', u.avatar_url)
      ) as data
    from public.reading_logs l
    join public.usernames u on u.user_id = l.user_id
    where v_ts is null or (l.created_at, l.id) < (v_ts, v_id)
  ),
  page as (
    select sor, id, data from merged
    order by sor desc, id desc
    limit v_limit
  )
  select
    coalesce(jsonb_agg(data order by sor desc, id desc), '[]'::jsonb),
    -- the oldest row on this page is where the next page starts
    (array_agg(id order by sor asc, id asc))[1],
    (array_agg(sor order by sor asc, id asc))[1]
  into v_items, v_tail_id, v_tail_ts
  from page;

  return jsonb_build_object(
    'items', v_items,
    'nextCursor', public.encode_cursor(v_tail_ts, v_tail_id),
    'hasMore', jsonb_array_length(coalesce(v_items, '[]'::jsonb)) = v_limit
  );
end;
$$;

revoke all on function public.get_feed(integer, text) from public;
grant execute on function public.get_feed(integer, text) to anon, authenticated;

-- ============================================================
-- 4. Essays
-- ============================================================
create or replace function public.list_essays(
  p_username text,
  p_limit integer default 50,
  p_cursor text default null,
  p_include_drafts boolean default false
)
returns jsonb
language plpgsql
stable
security invoker
set search_path = public
as $$
declare
  v_limit integer;
  v_uid uuid;
  v_drafts boolean := false;
  v_ts timestamptz;
  v_id uuid;
  v_items jsonb;
  v_tail_id uuid;
  v_tail_ts timestamptz;
begin
  v_limit := public.clamp_limit(p_limit, 50, 100);
  v_uid := public.username_to_uuid(p_username);

  -- A requested username is not a permission, so an "include drafts" flag aimed at somebody else
  -- is downgraded here rather than trusted.
  if v_uid is not null and v_uid is not distinct from auth.uid() then
    v_drafts := coalesce(p_include_drafts, false);
  end if;

  if v_uid is null then
    return jsonb_build_object('items', '[]'::jsonb, 'nextCursor', null, 'hasMore', false);
  end if;

  select ts, id into v_ts, v_id from public.decode_cursor(p_cursor);

  with page as (
    select e.*, coalesce(e.published_at, e.updated_at) as sor
    from public.essays e
    where e.user_id = v_uid
      and (e.is_public = true or v_drafts)
      and (v_ts is null or (coalesce(e.published_at, e.updated_at), e.id) < (v_ts, v_id))
    order by sor desc, e.id desc
    limit v_limit
  )
  select
    coalesce(
      jsonb_agg(jsonb_build_object(
        'id', id, 'slug', slug, 'title', title, 'excerpt', excerpt,
        'wordCount', word_count, 'isPublic', is_public, 'rev', rev,
        'publishedAt', published_at, 'createdAt', created_at, 'updatedAt', updated_at
      ) order by sor desc, id desc),
      '[]'::jsonb),
    (array_agg(id order by sor asc, id asc))[1],
    (array_agg(sor order by sor asc, id asc))[1]
  into v_items, v_tail_id, v_tail_ts
  from page;

  return jsonb_build_object(
    'items', v_items,
    'nextCursor', public.encode_cursor(v_tail_ts, v_tail_id),
    'hasMore', jsonb_array_length(coalesce(v_items, '[]'::jsonb)) = v_limit
  );
end;
$$;

revoke all on function public.list_essays(text, integer, text, boolean) from public;
grant execute on function public.list_essays(text, integer, text, boolean) to anon, authenticated;

-- The one read allowed to return a body.
create or replace function public.get_essay(p_username text, p_slug text)
returns jsonb
language plpgsql
stable
security invoker
set search_path = public
as $$
declare
  v_uid uuid;
  v jsonb;
begin
  v_uid := public.username_to_uuid(p_username);
  if v_uid is null then return null; end if;

  select jsonb_build_object(
      'id', e.id, 'slug', e.slug, 'title', e.title, 'content', e.content,
      'excerpt', e.excerpt, 'wordCount', e.word_count, 'isPublic', e.is_public,
      'rev', e.rev, 'publishedAt', e.published_at, 'createdAt', e.created_at,
      'updatedAt', e.updated_at,
      'author', jsonb_build_object(
        'username', u.username, 'userId', u.user_id,
        'avatarSeed', u.avatar_seed, 'avatarUrl', u.avatar_url)
    )
  into v
  from public.essays e
  join public.usernames u on u.user_id = e.user_id
  where e.user_id = v_uid
    and e.slug = lower(trim(coalesce(p_slug, '')))
    and (e.is_public = true or e.user_id = auth.uid());

  return v;
end;
$$;

revoke all on function public.get_essay(text, text) from public;
grant execute on function public.get_essay(text, text) to anon, authenticated;

-- A draft has no public URL, so the editor cannot resolve one through a username. This is the only
-- path to an essay by id, and RLS on essays keeps it to the owner.
create or replace function public.get_own_essay(p_id uuid)
returns jsonb
language plpgsql
stable
security invoker
set search_path = public
as $$
declare
  v jsonb;
begin
  select jsonb_build_object(
      'id', e.id, 'slug', e.slug, 'title', e.title, 'content', e.content,
      'isPublic', e.is_public, 'rev', e.rev, 'wordCount', e.word_count,
      'publishedAt', e.published_at, 'createdAt', e.created_at, 'updatedAt', e.updated_at
    )
  into v
  from public.essays e
  where e.id = p_id and e.user_id = auth.uid();

  return v;
end;
$$;

revoke all on function public.get_own_essay(uuid) from public;
grant execute on function public.get_own_essay(uuid) to authenticated;

-- ============================================================
-- 5. Diary
-- ============================================================
create or replace function public.list_logs(
  p_username text,
  p_limit integer default 60,
  p_cursor text default null
)
returns jsonb
language plpgsql
stable
security invoker
set search_path = public
as $$
declare
  v_limit integer;
  v_uid uuid;
  v_day date;
  v_id uuid;
  v_tail_date date;
  v_items jsonb;
  v_tail_id uuid;
begin
  v_limit := public.clamp_limit(p_limit, 60, 200);
  v_uid := public.username_to_uuid(p_username);
  if v_uid is null then
    return jsonb_build_object('items', '[]'::jsonb, 'nextCursor', null, 'hasMore', false);
  end if;

  select day, id into v_day, v_id from public.decode_date_cursor(p_cursor);

  -- The diary groups by completion month, so the sort key is the end date. An unfinished book has
  -- none and falls back to its own row rather than to the top of the timeline.
  -- The keyset is (day, id) and the sort is the same pair, so a page boundary can neither skip a
  -- row nor repeat one when several books share a completion date.
  with base as (
    select
      l.id, l.book_id, l.title, l.author, l.cover_url, l.rating, l.liked, l.reread,
      l.review, l.start_date, l.end_date, l.created_at, l.updated_at,
      coalesce(nullif(l.end_date::text, '')::date, l.created_at::date) as day
    from public.reading_logs l
    where l.user_id = v_uid
  ),
  page as (
    select * from base
    where (v_day is null or (day, id) < (v_day, v_id))
    order by day desc, id desc
    limit v_limit
  )
  select
    coalesce(
      jsonb_agg(jsonb_build_object(
        'id', id, 'bookId', public.normalize_book_id(book_id), 'title', title,
        'bookAuthor', author, 'coverUrl', cover_url, 'rating', rating, 'liked', liked,
        'reread', reread, 'review', review, 'startDate', start_date, 'endDate', end_date,
        'createdAt', created_at, 'updatedAt', updated_at
      ) order by day desc, id desc),
      '[]'::jsonb),
    (array_agg(id order by day asc, id asc))[1],
    (array_agg(day order by day asc, id asc))[1]
  into v_items, v_tail_id, v_tail_date
  from page;

  return jsonb_build_object(
    'items', v_items,
    'nextCursor', public.encode_date_cursor(v_tail_date, v_tail_id),
    'hasMore', jsonb_array_length(coalesce(v_items, '[]'::jsonb)) = v_limit
  );
end;
$$;

revoke all on function public.list_logs(text, integer, text) from public;
grant execute on function public.list_logs(text, integer, text) to anon, authenticated;

-- ============================================================
-- 6. Search
-- ============================================================
-- websearch_to_tsquery accepts arbitrary user input without throwing and has no operator that can
-- be injected, which is what the old ilike `.or()` path needed escaping for. The LIMIT belongs in
-- the inner page: applied after jsonb_agg it would limit the single aggregate row, not the results.
create or replace function public.search_essays(p_query text, p_limit integer default 30)
returns jsonb
language plpgsql
stable
security invoker
set search_path = public
as $$
declare
  v_limit integer;
  v_q text;
  v_like text;
  v_tsq tsquery;
  v_items jsonb;
begin
  v_limit := public.clamp_limit(p_limit, 30, 60);
  v_q := btrim(coalesce(p_query, ''));
  if v_q = '' then return '[]'::jsonb; end if;

  -- Resolved once into a variable rather than joined in: a set-returning FROM item would need a
  -- LATERAL to see the plpgsql parameter, and the parse-time error it produces is not obvious.
  v_tsq := websearch_to_tsquery('english', v_q);
  -- LIKE wildcards in the raw term are escaped, because this is the branch where user text becomes
  -- a pattern. The old code did the same thing by interpolating into a PostgREST filter string,
  -- where a comma also re-split the whole expression.
  v_like := replace(replace(replace(v_q, '\', '\\'), '%', '\%'), '_', '\_');

  -- English stemming drops stopwords, so "the" or "a brief history" can parse to an empty query
  -- and return nothing at all. When there is no lexeme to match, fall back to a substring scan
  -- bound as a parameter — which is exactly the case the old .or() ilike path was reaching for,
  -- done without concatenating user text into a filter string.
  if numnode(v_tsq) = 0 then
    with page as (
      select e.id, e.slug, e.title, e.excerpt, e.word_count,
             coalesce(e.published_at, e.created_at) as published_at,
             u.username, u.user_id, u.avatar_seed, u.avatar_url
      from public.essays e
      join public.usernames u on u.user_id = e.user_id
      where e.is_public
        and (e.title ilike '%' || v_like || '%' escape '\'
             or e.excerpt ilike '%' || v_like || '%' escape '\')
      order by published_at desc, e.id desc
      limit v_limit
    )
    select coalesce(jsonb_agg(jsonb_build_object(
        'id', id, 'slug', slug, 'title', title, 'excerpt', excerpt,
        'wordCount', word_count, 'publishedAt', published_at, 'rank', 0,
        'author', jsonb_build_object(
          'username', username, 'userId', user_id,
          'avatarSeed', avatar_seed, 'avatarUrl', avatar_url)
      ) order by published_at desc), '[]'::jsonb)
    into v_items
    from page;

    return v_items;
  end if;

  with page as (
    select
      e.id, e.slug, e.title, e.excerpt, e.word_count,
      coalesce(e.published_at, e.created_at) as published_at,
      ts_rank(e.search_vector, v_tsq) as rank,
      u.username, u.user_id, u.avatar_seed, u.avatar_url
    from public.essays e
    join public.usernames u on u.user_id = e.user_id
    where e.is_public and e.search_vector @@ v_tsq
    order by rank desc, published_at desc, e.id desc
    limit v_limit
  )
  select coalesce(jsonb_agg(jsonb_build_object(
      'id', id, 'slug', slug, 'title', title, 'excerpt', excerpt,
      'wordCount', word_count, 'publishedAt', published_at, 'rank', rank,
      'author', jsonb_build_object(
        'username', username, 'userId', user_id,
        'avatarSeed', avatar_seed, 'avatarUrl', avatar_url)
    ) order by rank desc, published_at desc), '[]'::jsonb)
  into v_items
  from page;

  return v_items;
end;
$$;

revoke all on function public.search_essays(text, integer) from public;
grant execute on function public.search_essays(text, integer) to anon, authenticated;

create or replace function public.search_logs(p_query text, p_limit integer default 30)
returns jsonb
language plpgsql
stable
security invoker
set search_path = public
as $$
declare
  v_limit integer;
  v_q text;
  v_like text;
  v_tsq tsquery;
  v_items jsonb;
begin
  v_limit := public.clamp_limit(p_limit, 30, 60);
  v_q := btrim(coalesce(p_query, ''));
  if v_q = '' then return '[]'::jsonb; end if;

  v_tsq := websearch_to_tsquery('english', v_q);
  v_like := replace(replace(replace(v_q, '\', '\\'), '%', '\%'), '_', '\_');

  if numnode(v_tsq) = 0 then
    with page as (
      select l.id, l.book_id, l.title, l.author as book_author, l.cover_url, l.rating, l.reread,
             left(coalesce(l.review, ''), 400) as review, l.end_date, l.created_at,
             u.username, u.user_id, u.avatar_seed, u.avatar_url
      from public.reading_logs l
      join public.usernames u on u.user_id = l.user_id
      where l.title ilike '%' || v_like || '%' escape '\'
         or coalesce(l.author, '') ilike '%' || v_like || '%' escape '\'
         or coalesce(l.review, '') ilike '%' || v_like || '%' escape '\'
      order by l.created_at desc, l.id desc
      limit v_limit
    )
    select coalesce(jsonb_agg(jsonb_build_object(
        'id', id, 'bookId', public.normalize_book_id(book_id), 'title', title,
        'bookAuthor', book_author, 'coverUrl', cover_url, 'rating', rating,
        'reread', reread, 'review', review, 'endDate', end_date, 'createdAt', created_at,
        'rank', 0,
        'author', jsonb_build_object(
          'username', username, 'userId', user_id,
          'avatarSeed', avatar_seed, 'avatarUrl', avatar_url)
      ) order by created_at desc), '[]'::jsonb)
    into v_items
    from page;

    return v_items;
  end if;

  with page as (
    select
      l.id, l.book_id, l.title, l.author as book_author, l.cover_url, l.rating, l.reread,
      left(coalesce(l.review, ''), 400) as review, l.end_date, l.created_at,
      ts_rank(l.search_vector, v_tsq) as rank,
      u.username, u.user_id, u.avatar_seed, u.avatar_url
    from public.reading_logs l
    join public.usernames u on u.user_id = l.user_id
    where l.search_vector @@ v_tsq
    order by rank desc, l.created_at desc, l.id desc
    limit v_limit
  )
  select coalesce(jsonb_agg(jsonb_build_object(
      'id', id, 'bookId', public.normalize_book_id(book_id), 'title', title,
      'bookAuthor', book_author, 'coverUrl', cover_url, 'rating', rating,
      'reread', reread, 'review', review, 'endDate', end_date, 'createdAt', created_at,
      'rank', rank,
      'author', jsonb_build_object(
        'username', username, 'userId', user_id,
        'avatarSeed', avatar_seed, 'avatarUrl', avatar_url)
    ) order by rank desc, created_at desc), '[]'::jsonb)
  into v_items
  from page;

  return v_items;
end;
$$;

revoke all on function public.search_logs(text, integer) from public;
grant execute on function public.search_logs(text, integer) to anon, authenticated;

-- ============================================================
-- 7. Profiles and the book page
-- ============================================================
create or replace function public.public_profile(p_username text)
returns jsonb
language plpgsql
stable
security invoker
set search_path = public
as $$
declare
  v_row public.usernames;
  v_essays integer := 0;
  v_logs integer := 0;
  v_shelf integer := 0;
begin
  select * into v_row from public.usernames
  where username = lower(trim(coalesce(p_username, '')));

  if not found then return null; end if;

  select count(*) into v_essays from public.essays where user_id = v_row.user_id and is_public = true;
  select count(*) into v_logs from public.reading_logs where user_id = v_row.user_id;
  -- The shelf is private; only its size is public. "412 books" is the number a profile exists to
  -- show, the list itself is not.
  select count(*) into v_shelf from public.reading_list where user_id = v_row.user_id;

  return jsonb_build_object(
    'username', v_row.username, 'userId', v_row.user_id,
    'avatarSeed', v_row.avatar_seed, 'avatarUrl', v_row.avatar_url,
    'joinedAt', v_row.created_at,
    'essayCount', v_essays, 'logCount', v_logs, 'shelfCount', v_shelf
  );
end;
$$;

revoke all on function public.public_profile(text) from public;
grant execute on function public.public_profile(text) to anon, authenticated;

create or replace function public.profile_list(p_username text)
returns jsonb
language plpgsql
stable
security invoker
set search_path = public
as $$
declare
  v_uid uuid;
  v_items jsonb;
begin
  v_uid := public.username_to_uuid(p_username);
  if v_uid is null then return '[]'::jsonb; end if;

  -- Both halves of one profile page in a single call, sorted, without bodies.
  with merged as (
    select
      coalesce(e.published_at, e.created_at) as sor,
      e.id,
      jsonb_build_object(
        'kind', 'essay', 'id', e.id, 'slug', e.slug, 'title', e.title,
        'excerpt', e.excerpt, 'wordCount', e.word_count,
        'publishedAt', coalesce(e.published_at, e.created_at), 'isPublic', e.is_public
      ) as data
    from public.essays e
    where e.user_id = v_uid and e.is_public = true

    union all

    select
      l.created_at,
      l.id,
      jsonb_build_object(
        'kind', 'log', 'id', l.id, 'bookId', public.normalize_book_id(l.book_id),
        'title', l.title, 'bookAuthor', l.author, 'coverUrl', l.cover_url,
        'rating', l.rating, 'review', left(coalesce(l.review, ''), 600),
        'endDate', l.end_date, 'createdAt', l.created_at
      )
    from public.reading_logs l
    where l.user_id = v_uid
  )
  select coalesce(jsonb_agg(data order by sor desc, id desc), '[]'::jsonb)
  into v_items
  from merged;

  return v_items;
end;
$$;

revoke all on function public.profile_list(text) from public;
grant execute on function public.profile_list(text) to anon, authenticated;

-- Everything a /book/<id> page needs in one call: who reviewed it, and what the signed-in reader
-- already did with it.
create or replace function public.book_page(p_book_id text)
returns jsonb
language plpgsql
stable
security invoker
set search_path = public
as $$
declare
  v_key text;
  v_reviews jsonb;
  v_mine jsonb;
  v_shelf jsonb;
begin
  v_key := public.normalize_book_id(p_book_id);
  if v_key is null then
    return jsonb_build_object('bookId', null, 'reviews', '[]'::jsonb,
                              'reviewCount', 0, 'myLog', null, 'onShelf', false);
  end if;

  with page as (
    select l.id, l.rating, l.liked, l.reread,
           left(coalesce(l.review, ''), 1200) as review,
           l.start_date, l.end_date, l.created_at, l.user_id,
           u.username, u.avatar_seed, u.avatar_url
    from public.reading_logs l
    join public.usernames u on u.user_id = l.user_id
    where public.normalize_book_id(l.book_id) = v_key
    order by l.created_at desc, l.id desc
  )
  select coalesce(jsonb_agg(jsonb_build_object(
      'id', id, 'rating', rating, 'liked', liked, 'reread', reread, 'review', review,
      'startDate', start_date, 'endDate', end_date, 'createdAt', created_at,
      'author', jsonb_build_object(
        'username', username, 'userId', user_id,
        'avatarSeed', avatar_seed, 'avatarUrl', avatar_url)
    ) order by created_at desc), '[]'::jsonb)
  into v_reviews
  from page;

  select jsonb_build_object(
      'id', l.id, 'rating', l.rating, 'liked', l.liked, 'reread', l.reread,
      'review', l.review, 'startDate', l.start_date, 'endDate', l.end_date,
      'title', l.title, 'bookAuthor', l.author, 'coverUrl', l.cover_url
    )
  into v_mine
  from public.reading_logs l
  where l.user_id = auth.uid() and public.normalize_book_id(l.book_id) = v_key
  order by l.created_at desc limit 1;

  select jsonb_build_object(
      'id', r.id, 'title', r.title, 'bookAuthor', r.author,
      'coverI', r.cover_i, 'firstPublishYear', r.first_publish_year, 'addedAt', r.added_at
    )
  into v_shelf
  from public.reading_list r
  where r.user_id = auth.uid() and public.normalize_book_id(r.book_id) = v_key
  order by r.added_at desc limit 1;

  return jsonb_build_object(
    'bookId', v_key,
    'reviews', coalesce(v_reviews, '[]'::jsonb),
    'reviewCount', jsonb_array_length(coalesce(v_reviews, '[]'::jsonb)),
    'myLog', v_mine,
    'onShelf', v_shelf is not null,
    'shelfItem', v_shelf
  );
end;
$$;

revoke all on function public.book_page(text) from public;
grant execute on function public.book_page(text) to anon, authenticated;

-- ============================================================
-- 8. Own data
-- ============================================================
-- These two are capped rather than paged: the shelf and the diary are searched and grouped
-- client-side, so a partial list would give a wrong answer to "what do I own". 2000 is far above
-- any real row count here and keeps one pathological account from serialising a megabyte.
create or replace function public.get_own_shelf()
returns jsonb
language plpgsql
stable
security invoker
set search_path = public
as $$
declare
  v_items jsonb;
begin
  with page as (
    select r.id, r.book_id, r.title, r.author, r.cover_i, r.first_publish_year, r.added_at
    from public.reading_list r
    where r.user_id = auth.uid()
    order by r.added_at desc, r.id desc
    limit 2000
  )
  select coalesce(jsonb_agg(jsonb_build_object(
      'id', id, 'bookId', public.normalize_book_id(book_id), 'title', title,
      'bookAuthor', author, 'coverI', cover_i, 'firstPublishYear', first_publish_year,
      'addedAt', added_at
    ) order by added_at desc), '[]'::jsonb)
  into v_items
  from page;

  return coalesce(v_items, '[]'::jsonb);
end;
$$;

revoke all on function public.get_own_shelf() from public;
grant execute on function public.get_own_shelf() to authenticated;

create or replace function public.get_own_logs()
returns jsonb
language plpgsql
stable
security invoker
set search_path = public
as $$
declare
  v_items jsonb;
begin
  with page as (
    select l.id, l.book_id, l.title, l.author, l.cover_url, l.rating, l.liked, l.reread,
           l.review, l.start_date, l.end_date, l.created_at, l.updated_at
    from public.reading_logs l
    where l.user_id = auth.uid()
    order by l.created_at desc, l.id desc
    limit 2000
  )
  select coalesce(jsonb_agg(jsonb_build_object(
      'id', id, 'bookId', public.normalize_book_id(book_id), 'title', title,
      'bookAuthor', author, 'coverUrl', cover_url, 'rating', rating, 'liked', liked,
      'reread', reread, 'review', review, 'startDate', start_date, 'endDate', end_date,
      'createdAt', created_at, 'updatedAt', updated_at
    ) order by created_at desc), '[]'::jsonb)
  into v_items
  from page;

  return coalesce(v_items, '[]'::jsonb);
end;
$$;

revoke all on function public.get_own_logs() from public;
grant execute on function public.get_own_logs() to authenticated;

-- The account panel reported workout history. It had never reported a book.
create or replace function public.get_own_data_usage()
returns jsonb
language plpgsql
stable
security definer
set search_path = public
as $$
declare
  v_uid uuid := auth.uid();
  v_essays integer := 0;
  v_logs integer := 0;
  v_shelf integer := 0;
  v_body_bytes bigint := 0;
begin
  if v_uid is null then
    return jsonb_build_object('essays', 0, 'logs', 0, 'shelf', 0,
                              'estimatedBytes', 0, 'exact', false);
  end if;

  select count(*) into v_essays from public.essays where user_id = v_uid;
  select count(*) into v_logs from public.reading_logs where user_id = v_uid;
  select count(*) into v_shelf from public.reading_list where user_id = v_uid;
  -- Bodies are the only unbounded part of a row, so they are measured rather than assumed.
  select coalesce(sum(octet_length(content)), 0)::bigint into v_body_bytes
  from public.essays where user_id = v_uid;

  return jsonb_build_object(
    'essays', v_essays, 'logs', v_logs, 'shelf', v_shelf,
    'estimatedBytes', v_body_bytes + (v_logs * 900) + (v_shelf * 300),
    'exact', false
  );
end;
$$;

revoke all on function public.get_own_data_usage() from public;
grant execute on function public.get_own_data_usage() to authenticated;

commit;
