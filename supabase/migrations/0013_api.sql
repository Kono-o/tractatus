-- 0013_api — ADDITIVE. Keys, so that a reader's own programs can do what the reader can.
--
-- Does not depend on 0012 and may be applied before it.
--
-- A key is checked here and the call then runs as its owner, under the same role, the same row
-- level security and the same functions the app uses. There is no second set of rules, and the web
-- server in front of this holds no secret.

begin;

-- ============================================================
-- 1. Keys
-- ============================================================
create table public.api_keys (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  name text not null check (length(name) between 1 and 60),
  -- The key itself is shown once and never stored. It is 192 random bits, so a plain hash is enough.
  hash bytea not null unique,
  hint text not null,
  can_write boolean not null default false,
  created_at timestamptz not null default now(),
  last_used_at timestamptz,
  expires_at timestamptz
);
create index api_keys_user_idx on public.api_keys (user_id, created_at desc);
alter table public.api_keys enable row level security;
revoke all on table public.api_keys from anon, authenticated;

create or replace function public.api_key_json(k public.api_keys)
returns jsonb language sql stable set search_path = public as $$
  select jsonb_build_object('id', k.id, 'name', k.name, 'hint', k.hint, 'canWrite', k.can_write,
    'createdAt', k.created_at, 'lastUsedAt', k.last_used_at, 'expiresAt', k.expires_at);
$$;

create or replace function public.create_api_key(p_name text, p_write boolean default false, p_days integer default null)
returns jsonb language plpgsql security definer set search_path = public as $$
declare
  v_uid uuid := auth.uid();
  v_name text := btrim(regexp_replace(coalesce(p_name, ''), '\s+', ' ', 'g'));
  v_key text := 'trt_' || encode(extensions.gen_random_bytes(24), 'hex');
  v_row public.api_keys;
begin
  if v_uid is null then return public.refuse('unauthenticated', 'Your session expired. Sign in again.'); end if;
  if not public.consume_bucket('api_key', v_uid::text, 20, 3600) then
    return public.refuse('rate_limited', 'That is a lot of keys for one hour. Try again later.');
  end if;
  if length(v_name) not between 1 and 60 then
    return public.refuse('validation', 'Name the key after what will use it, in up to 60 characters.', 'name');
  end if;
  if p_days is not null and p_days not between 1 and 3650 then
    return public.refuse('validation', 'A key lasts between a day and ten years.', 'days');
  end if;
  perform pg_advisory_xact_lock(hashtextextended('api_key:' || v_uid::text, 0));
  if (select count(*) from public.api_keys where user_id = v_uid) >= 20 then
    return public.refuse('limit', 'You have 20 keys, which is as many as fit. Delete one first.');
  end if;
  insert into public.api_keys (user_id, name, hash, hint, can_write, expires_at)
  values (v_uid, v_name, sha256(convert_to(v_key, 'UTF8')), right(v_key, 4), coalesce(p_write, false), now() + make_interval(days => p_days))
  returning * into v_row;
  return jsonb_build_object('ok', true, 'key', v_key) || public.api_key_json(v_row);
end;
$$;

create or replace function public.list_api_keys()
returns jsonb language sql stable security definer set search_path = public as $$
  select coalesce(jsonb_agg(public.api_key_json(k) order by k.created_at desc), '[]'::jsonb)
  from public.api_keys k where k.user_id = auth.uid();
$$;

create or replace function public.delete_api_key(p_id uuid)
returns jsonb language plpgsql security definer set search_path = public as $$
begin
  if auth.uid() is null then return public.refuse('unauthenticated', 'Your session expired. Sign in again.'); end if;
  delete from public.api_keys where id = p_id and user_id = auth.uid();
  if not found then return public.refuse('not_found', 'That key is already gone.'); end if;
  return jsonb_build_object('ok', true, 'id', p_id);
end;
$$;

-- ============================================================
-- 2. Reads the app does in the browser and a program should not have to
-- ============================================================
-- p_book is a book id, or the id of the entry itself.
create or replace function public.my_diary(
  p_book text default null, p_status text default null, p_year integer default null, p_min_rating numeric default null, p_max_rating numeric default null,
  p_liked boolean default null, p_reviewed boolean default null, p_query text default null, p_since timestamptz default null,
  p_sort text default 'finished', p_ascending boolean default false, p_limit integer default 100, p_offset integer default 0
)
returns jsonb language sql stable security definer set search_path = public as $$
  with matching as (
    select l.id,
      case p_sort
        when 'rating' then l.rating
        when 'started' then (l.start_date::date - date '2000-01-01')::numeric
        when 'added' then extract(epoch from l.created_at)
        when 'updated' then extract(epoch from l.updated_at)
        when 'title' then null
        -- What is still being read is the most recent of all.
        else (coalesce(l.end_date::date, date '9999-01-01') - date '2000-01-01')::numeric
      end as n,
      case when p_sort = 'title' then lower(l.title) end as t
    from public.reading_logs l
    where l.user_id = auth.uid()
      and (p_book is null or l.id::text = lower(p_book) or public.normalize_book_id(l.book_id) = public.normalize_book_id(p_book))
      and (p_status is null or (p_status = 'reading') = (l.end_date is null))
      and (p_year is null or extract(year from l.end_date::date) = p_year)
      and (p_min_rating is null or l.rating >= p_min_rating)
      and (p_max_rating is null or l.rating <= p_max_rating)
      and (p_liked is null or coalesce(l.liked, false) = p_liked)
      and (p_reviewed is null or (coalesce(btrim(l.review), '') <> '') = p_reviewed)
      and (p_since is null or l.updated_at > p_since)
      and (coalesce(btrim(p_query), '') = '' or concat_ws(' ', l.title, l.author, l.review) ilike public.like_pattern(left(btrim(p_query), 200)))
  ),
  ranked as (
    select id, row_number() over (order by
      case when p_ascending then n end asc nulls last, case when p_ascending then t end asc nulls last,
      case when not p_ascending then n end desc nulls last, case when not p_ascending then t end desc nulls last, id) as place
    from matching
  )
  select jsonb_build_object(
    'total', (select count(*) from matching),
    'items', coalesce(jsonb_agg(public.log_json(l) || jsonb_build_object(
      'likeCount', public.like_count('log', l.id), 'commentCount', public.comment_count('log', l.id)) order by r.place), '[]'::jsonb))
  from (select * from ranked order by place limit public.clamp_limit(p_limit, 100, 1000) offset greatest(0, coalesce(p_offset, 0))) r
  join public.reading_logs l on l.id = r.id;
$$;

-- p_essay is an id or a slug.
create or replace function public.my_essays(
  p_essay text default null, p_status text default null, p_tag text default null, p_query text default null, p_since timestamptz default null,
  p_content boolean default false, p_sort text default 'updated', p_ascending boolean default false,
  p_limit integer default 50, p_offset integer default 0
)
returns jsonb language sql stable security definer set search_path = public as $$
  with matching as (
    select e.id,
      case p_sort
        when 'words' then e.word_count::numeric
        when 'created' then extract(epoch from e.created_at)
        when 'published' then extract(epoch from e.published_at)
        when 'title' then null
        else extract(epoch from e.updated_at)
      end as n,
      case when p_sort = 'title' then lower(e.title) end as t
    from public.essays e
    where e.user_id = auth.uid()
      and (p_essay is null or e.id::text = lower(p_essay) or e.slug = lower(p_essay))
      and (p_status is null or (p_status = 'published') = e.is_public)
      and (p_tag is null or e.tags @> array[public.normalize_tag(p_tag)])
      and (p_since is null or e.updated_at > p_since)
      and (coalesce(btrim(p_query), '') = '' or concat_ws(' ', e.title, e.content) ilike public.like_pattern(left(btrim(p_query), 200)))
  ),
  ranked as (
    select id, row_number() over (order by
      case when p_ascending then n end asc nulls last, case when p_ascending then t end asc nulls last,
      case when not p_ascending then n end desc nulls last, case when not p_ascending then t end desc nulls last, id) as place
    from matching
  )
  select jsonb_build_object(
    'total', (select count(*) from matching),
    'items', coalesce(jsonb_agg(jsonb_build_object(
      'id', e.id, 'slug', e.slug, 'title', e.title, 'excerpt', e.excerpt, 'summary', e.summary, 'tags', to_jsonb(e.tags),
      'wordCount', e.word_count, 'isPublic', e.is_public, 'rev', e.rev, 'publishedAt', e.published_at,
      'createdAt', e.created_at, 'updatedAt', e.updated_at,
      'likeCount', public.like_count('essay', e.id), 'commentCount', public.comment_count('essay', e.id))
      || case when p_content then jsonb_build_object('content', e.content) else '{}'::jsonb end order by r.place), '[]'::jsonb))
  from (select * from ranked order by place limit public.clamp_limit(p_limit, 50, 200) offset greatest(0, coalesce(p_offset, 0))) r
  join public.essays e on e.id = r.id;
$$;

-- Without a year, everything ever.
create or replace function public.my_stats(p_year integer default null)
returns jsonb language sql stable security definer set search_path = public as $$
  with done as (
    select l.*, l.end_date::date as day from public.reading_logs l
    where l.user_id = auth.uid() and l.end_date is not null and (p_year is null or extract(year from l.end_date::date) = p_year)
  ),
  written as (
    select e.word_count from public.essays e
    where e.user_id = auth.uid() and e.is_public and (p_year is null or extract(year from e.published_at) = p_year)
  )
  select jsonb_build_object(
    'year', p_year,
    'finished', (select count(*) from done),
    'reading', (select count(*) from public.reading_logs where user_id = auth.uid() and end_date is null),
    'pages', (select coalesce(sum(page_count), 0) from done),
    'reviews', (select count(*) from done where coalesce(btrim(review), '') <> ''),
    'liked', (select count(*) from done where liked),
    'rereads', (select count(*) from done where reread),
    'averageRating', (select round(avg(rating)::numeric, 2) from done),
    'ratings', (select jsonb_object_agg((s * 0.5)::numeric(2, 1)::text, (select count(*) from done where rating = s * 0.5)) from generate_series(1, 10) s),
    'months', (select jsonb_agg((select count(*) from done where extract(month from day) = m) order by m) from generate_series(1, 12) m),
    'years', (select coalesce(jsonb_object_agg(y, n), '{}'::jsonb) from (
      select extract(year from day)::integer::text as y, count(*) as n from done group by 1) by_year),
    'topAuthors', (select coalesce(jsonb_agg(jsonb_build_object('author', author, 'books', n) order by n desc, author), '[]'::jsonb) from (
      select author, count(*) as n from done where author is not null group by author order by n desc, author limit 10) by_author),
    'goal', (select (goals ->> p_year::text)::integer from public.usernames where user_id = auth.uid()),
    'essays', (select count(*) from written),
    'wordsPublished', (select coalesce(sum(word_count), 0) from written));
$$;

-- ============================================================
-- 3. The way in
-- ============================================================
create or replace function public.api_open(p_key text, p_write boolean)
returns jsonb language plpgsql security definer set search_path = public as $$
declare
  v_key public.api_keys;
  v_name text;
begin
  select * into v_key from public.api_keys where hash = sha256(convert_to(coalesce(p_key, ''), 'UTF8'));
  if not found then return public.refuse('unauthenticated', 'That key does not exist. It may have been deleted, or cut short when it was copied.'); end if;
  if v_key.expires_at <= now() then return public.refuse('unauthenticated', 'That key has expired. Make a new one in Settings.'); end if;
  if p_write and not v_key.can_write then return public.refuse('forbidden', 'That key can only read. Make one that can also write in Settings.'); end if;
  if not public.consume_bucket('api', v_key.id::text, 300, 60) then
    return public.refuse('rate_limited', 'A key gets 300 requests a minute. Wait a moment and go on.');
  end if;
  if v_key.last_used_at is null or v_key.last_used_at < now() - interval '1 minute' then
    update public.api_keys set last_used_at = now() where id = v_key.id;
  end if;
  select username into v_name from public.usernames where user_id = v_key.user_id;
  return jsonb_build_object('ok', true, 'userId', v_key.user_id, 'username', v_name, 'canWrite', v_key.can_write);
end;
$$;

-- p_calls: [{fn, args}], answered in order and in one transaction. In `args`, a p_username of "@me"
-- is the key's owner.
--
-- SECURITY INVOKER on purpose. It becomes `authenticated` the way a signed-in request is, which a
-- definer function may not do, and from there on the database cannot tell the difference.
create or replace function public.api_call(p_key text, p_calls jsonb)
returns jsonb language plpgsql volatile security invoker set search_path = public as $$
declare
  c_reads constant text[] := array[
    'feed_page', 'tag_feed', 'popular_tags', 'popular_books', 'book_page', 'book_stats', 'list_essays', 'list_logs', 'get_essay', 'get_log',
    'public_profile', 'search_essays', 'search_logs', 'search_readers', 'follow_list', 'list_lists', 'get_list', 'recent_lists', 'discussion',
    'following_feed', 'my_bookmarks', 'list_versions', 'get_version', 'my_social', 'my_blocks', 'list_notifications', 'export_own_data',
    'my_profile', 'get_own_shelf', 'my_diary', 'my_essays', 'my_stats'];
  -- Not here, so that a key which leaks cannot take the account with it: the password, the recovery
  -- code, the name, the keys, and deleting everything.
  c_writes constant text[] := array[
    'save_essay', 'set_essay_visibility', 'save_essay_details', 'delete_essay', 'save_list', 'set_in_list', 'delete_list',
    'save_reading_log', 'set_reading_progress', 'delete_reading_log', 'set_reading_goal', 'add_to_shelf', 'remove_from_shelf',
    'import_library', 'set_bookmark', 'set_follow', 'set_block', 'set_like', 'add_comment', 'delete_comment', 'mark_notifications_read', 'save_profile'];
  v_who jsonb;
  v_call jsonb;
  v_fn text;
  v_args jsonb;
  v_list text;
  v_one jsonb;
  v_results jsonb := '[]'::jsonb;
begin
  if jsonb_typeof(p_calls) is distinct from 'array' or jsonb_array_length(p_calls) not between 1 and 20 then
    raise exception 'between 1 and 20 calls' using errcode = '22023';
  end if;
  if exists (select 1 from jsonb_array_elements(p_calls) c where not coalesce(c ->> 'fn' = any (c_reads || c_writes), false)) then
    raise exception 'no such call' using errcode = '42883';
  end if;

  v_who := public.api_open(p_key, exists (select 1 from jsonb_array_elements(p_calls) c where c ->> 'fn' = any (c_writes)));
  if not (v_who ->> 'ok')::boolean then return v_who; end if;

  perform set_config('request.jwt.claim.sub', v_who ->> 'userId', true),
          set_config('request.jwt.claims', jsonb_build_object('sub', v_who ->> 'userId', 'role', 'authenticated')::text, true);
  set local role authenticated;

  for v_call in select value from jsonb_array_elements(p_calls) loop
    v_fn := v_call ->> 'fn';
    v_args := coalesce(v_call -> 'args', '{}'::jsonb);
    if v_args ->> 'p_username' = '@me' then v_args := v_args || jsonb_build_object('p_username', v_who ->> 'username'); end if;
    -- Names and types come from the catalogue; only values come from the caller, and those are bound.
    select string_agg(format('%I => ', a.name) || case
        when a.type = 'jsonb'::regtype then format('nullif($1 -> %L, ''null'')', a.name)
        when a.type = 'text[]'::regtype then format('(select coalesce(array_agg(x), ''{}'') from jsonb_array_elements_text($1 -> %L) x)', a.name)
        else format('($1 ->> %L)::%s', a.name, a.type::regtype) end, ', ')
      into v_list
    from (select oid, proargnames, proargtypes from pg_catalog.pg_proc
          where pronamespace = 'public'::regnamespace and proname = v_fn order by oid desc limit 1) p,
      unnest(p.proargnames, p.proargtypes::oid[]) as a (name, type)
    where v_args ? a.name;
    execute format('select to_jsonb(public.%I(%s))', v_fn, coalesce(v_list, '')) into v_one using v_args;
    v_results := v_results || jsonb_build_array(v_one);
  end loop;
  return jsonb_build_object('ok', true, 'username', v_who ->> 'username', 'canWrite', v_who -> 'canWrite', 'results', v_results);
end;
$$;

-- ============================================================
-- 4. Privileges
-- ============================================================
do $$
declare
  fn record;
begin
  for fn in
    select p.oid::regprocedure as sig, p.proname as name from pg_proc p
    where p.pronamespace = 'public'::regnamespace and p.prokind = 'f'
      and p.proname in ('api_key_json', 'create_api_key', 'list_api_keys', 'delete_api_key', 'my_diary', 'my_essays', 'my_stats', 'api_open', 'api_call')
  loop
    execute format('revoke all on function %s from public, anon, authenticated', fn.sig);
    if fn.name in ('api_open', 'api_call') then
      execute format('grant execute on function %s to anon, authenticated', fn.sig);
    elsif fn.name <> 'api_key_json' then
      execute format('grant execute on function %s to authenticated', fn.sig);
    end if;
  end loop;
end;
$$;

commit;
