-- 0011_library — ADDITIVE. More to do with a book, and more to do with an essay.
--
--   * Essays: tags, a written summary, saved copies of earlier versions, bookmarks, uploaded images.
--   * Books: spoiler warnings, how far along a reader is, a yearly goal, lists, bulk import.
--
-- As in 0010, the new tables have RLS on, no policies and no grants: functions are the only way in.

begin;

-- ============================================================
-- 1. Tables
-- ============================================================
alter table public.essays
  add column if not exists tags text[] not null default '{}',
  add column if not exists summary text not null default '';
alter table public.essays
  add constraint essays_tags_count check (cardinality(tags) <= 5),
  add constraint essays_summary_length check (length(summary) <= 300);
create index essays_tags_idx on public.essays using gin (tags) where is_public;

alter table public.reading_logs
  add column if not exists spoilers boolean not null default false,
  add column if not exists page integer,
  add column if not exists page_count integer;
alter table public.reading_logs
  add constraint reading_logs_pages check (
    (page is null or page between 0 and 50000) and (page_count is null or page_count between 1 and 50000)
    and (page is null or page_count is null or page <= page_count));

-- {"2026": 24}
alter table public.usernames add column if not exists goals jsonb not null default '{}'::jsonb;

create table public.essay_versions (
  id uuid primary key default gen_random_uuid(),
  essay_id uuid not null references public.essays (id) on delete cascade,
  title text not null,
  content text not null,
  word_count integer not null default 0,
  was_public boolean not null default false,
  -- When this version was last saved, not when it was replaced.
  saved_at timestamptz not null,
  created_at timestamptz not null default clock_timestamp()
);
create index essay_versions_essay_idx on public.essay_versions (essay_id, created_at desc);

create table public.bookmarks (
  user_id uuid not null references auth.users (id) on delete cascade,
  essay_id uuid not null references public.essays (id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (user_id, essay_id)
);
create index bookmarks_user_idx on public.bookmarks (user_id, created_at desc, essay_id desc);
create index bookmarks_essay_idx on public.bookmarks (essay_id);

create table public.lists (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  title text not null check (length(title) between 1 and 120),
  slug text not null check (slug ~ '^[a-z0-9]+(-[a-z0-9]+)*$'),
  description text not null default '' check (length(description) <= 1000),
  ranked boolean not null default false,
  is_public boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (user_id, slug)
);
create index lists_recent_idx on public.lists (updated_at desc) where is_public;

create table public.list_items (
  list_id uuid not null references public.lists (id) on delete cascade,
  book_id text not null check (book_id ~ '^OL[0-9]{1,10}[A-Za-z]$'),
  position integer not null,
  title text not null check (length(title) between 1 and 500),
  author text check (length(author) <= 300),
  cover_url text,
  note text not null default '' check (length(note) <= 500),
  primary key (list_id, book_id)
);
create index list_items_order_idx on public.list_items (list_id, position);

-- What a reader has put in the picture bucket, so there can be a limit and a way to find it again.
create table public.uploads (
  key text primary key,
  user_id uuid not null references auth.users (id) on delete cascade,
  bytes integer not null check (bytes > 0),
  created_at timestamptz not null default now()
);
create index uploads_user_idx on public.uploads (user_id);

do $$
declare
  t text;
begin
  foreach t in array array['essay_versions', 'bookmarks', 'lists', 'list_items', 'uploads'] loop
    execute format('alter table public.%I enable row level security', t);
    execute format('revoke all on table public.%I from anon, authenticated', t);
  end loop;
end;
$$;

-- ============================================================
-- 2. Essays: tags, summary, versions
-- ============================================================
create or replace function public.normalize_tag(p_tag text)
returns text language sql immutable set search_path = public as $$
  select nullif(btrim(left(case when coalesce(p_tag, '') ~ '[[:alnum:]]' and public.slugify(p_tag) <> 'untitled'
    then public.slugify(p_tag) else '' end, 30), '-'), '');
$$;

-- What a card shows: the author's own summary, or else the opening.
create or replace function public.essay_card_text(p_summary text, p_content text)
returns text language sql immutable set search_path = public as $$
  select case when btrim(coalesce(p_summary, '')) <> '' then btrim(p_summary)
              else public.essay_excerpt(public.essay_plaintext(p_content), 480) end;
$$;

create or replace function public.derive_essay_fields()
returns trigger language plpgsql set search_path = public as $$
begin
  new.word_count := public.essay_word_count(public.essay_plaintext(new.content));
  new.excerpt := public.essay_card_text(new.summary, new.content);
  if tg_op = 'UPDATE' then
    new.rev := old.rev + 1;
  end if;
  return new;
end;
$$;

-- Does not touch `rev`: an open editor holds only the title and text, so nothing it has goes stale.
create or replace function public.save_essay_details(p_id uuid, p_tags text[], p_summary text)
returns jsonb language plpgsql security definer set search_path = public as $$
declare
  v_uid uuid := auth.uid();
  v_tags text[];
  v_summary text := btrim(regexp_replace(coalesce(p_summary, ''), '\s+', ' ', 'g'));
  v_row public.essays;
begin
  if v_uid is null then return public.refuse('unauthenticated', 'Your session expired. Sign in again.'); end if;
  if not public.consume_bucket('essay_details', v_uid::text, 60, 60) then
    return public.refuse('rate_limited', 'You are saving very quickly. Wait a moment and try again.');
  end if;
  select coalesce(array_agg(tag order by first), '{}') into v_tags from (
    select public.normalize_tag(t) as tag, min(n) as first
    from unnest(coalesce(p_tags, '{}')) with ordinality as given (t, n)
    where public.normalize_tag(t) is not null group by 1
  ) clean;
  if cardinality(v_tags) > 5 then return public.refuse('validation', 'Choose up to five tags.', 'tags'); end if;
  if length(v_summary) > 300 then return public.refuse('validation', 'Keep the summary to 300 characters.', 'summary'); end if;

  update public.essays set tags = v_tags, summary = v_summary, excerpt = public.essay_card_text(v_summary, content)
  where id = p_id and user_id = v_uid returning * into v_row;
  if not found then return public.refuse('not_found', 'That essay no longer exists.'); end if;
  return jsonb_build_object('ok', true, 'tags', to_jsonb(v_row.tags), 'summary', v_row.summary, 'excerpt', v_row.excerpt);
end;
$$;

-- Keeps what is about to be replaced: every ten minutes of writing, whenever a published text
-- changes, and before any large deletion. The last fifty stay.
create or replace function public.keep_essay_version()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  if (new.content is distinct from old.content or new.title is distinct from old.title) and old.content ~ '\S'
     and (old.is_public
          or length(new.content) < length(old.content) - greatest(200, length(old.content) / 4)
          or not exists (select 1 from public.essay_versions v where v.essay_id = old.id and v.created_at > now() - interval '10 minutes'))
  then
    insert into public.essay_versions (essay_id, title, content, word_count, was_public, saved_at)
    values (old.id, old.title, old.content, old.word_count, old.is_public, old.updated_at);
    delete from public.essay_versions where id in (
      select id from public.essay_versions where essay_id = old.id order by created_at desc offset 50);
  end if;
  return null;
end;
$$;
create trigger essays_keep_version after update of title, content on public.essays
  for each row execute function public.keep_essay_version();

create or replace function public.list_versions(p_essay uuid)
returns jsonb language sql stable security definer set search_path = public as $$
  select coalesce(jsonb_agg(jsonb_build_object('id', v.id, 'title', v.title, 'wordCount', v.word_count,
    'wasPublic', v.was_public, 'savedAt', v.saved_at) order by v.created_at desc), '[]'::jsonb)
  from public.essay_versions v join public.essays e on e.id = v.essay_id
  where e.id = p_essay and e.user_id = auth.uid();
$$;

create or replace function public.get_version(p_id uuid)
returns jsonb language sql stable security definer set search_path = public as $$
  select jsonb_build_object('id', v.id, 'title', v.title, 'content', v.content, 'wordCount', v.word_count,
    'wasPublic', v.was_public, 'savedAt', v.saved_at)
  from public.essay_versions v join public.essays e on e.id = v.essay_id
  where v.id = p_id and e.user_id = auth.uid();
$$;

create or replace function public.get_essay(p_username text, p_slug text)
returns jsonb language sql stable security definer set search_path = public as $$
  select jsonb_build_object(
      'id', e.id, 'slug', e.slug, 'title', e.title, 'content', e.content, 'excerpt', e.excerpt,
      'tags', to_jsonb(e.tags), 'summary', e.summary, 'wordCount', e.word_count, 'isPublic', e.is_public,
      'rev', e.rev, 'publishedAt', e.published_at, 'createdAt', e.created_at, 'updatedAt', e.updated_at,
      'author', public.person_json(e.user_id))
  from public.essays e
  where e.user_id = public.username_to_uuid(p_username)
    and e.slug = lower(trim(coalesce(p_slug, '')))
    and (e.is_public or e.user_id = auth.uid());
$$;

create or replace function public.get_own_essay(p_id uuid)
returns jsonb language sql stable security invoker set search_path = public as $$
  select jsonb_build_object(
      'id', e.id, 'slug', e.slug, 'title', e.title, 'content', e.content, 'tags', to_jsonb(e.tags),
      'summary', e.summary, 'isPublic', e.is_public, 'rev', e.rev, 'wordCount', e.word_count,
      'publishedAt', e.published_at, 'createdAt', e.created_at, 'updatedAt', e.updated_at)
  from public.essays e where e.id = p_id and e.user_id = auth.uid();
$$;

-- ============================================================
-- 3. Cards
-- ============================================================
create or replace function public.log_json(l public.reading_logs)
returns jsonb language sql stable set search_path = public as $$
  select jsonb_build_object(
    'id', l.id, 'bookId', public.normalize_book_id(l.book_id),
    'title', l.title, 'bookAuthor', l.author, 'coverUrl', l.cover_url,
    'rating', l.rating, 'liked', l.liked, 'reread', coalesce(l.reread, false),
    'review', l.review, 'spoilers', l.spoilers, 'page', l.page, 'pageCount', l.page_count,
    'startDate', l.start_date, 'endDate', l.end_date,
    'createdAt', l.created_at, 'updatedAt', l.updated_at);
$$;

create or replace function public.essay_card(e public.essays)
returns jsonb language sql stable security definer set search_path = public as $$
  select jsonb_build_object(
    'kind', 'essay', 'id', e.id, 'slug', e.slug, 'title', e.title, 'excerpt', e.excerpt, 'tags', to_jsonb(e.tags),
    -- A written summary replaces the opening paragraphs.
    'lead', case when e.summary = '' then public.essay_lead(e.content) else '' end,
    'wordCount', e.word_count, 'publishedAt', coalesce(e.published_at, e.created_at),
    'updatedAt', e.updated_at, 'isPublic', e.is_public, 'rev', e.rev,
    'author', public.person_json(e.user_id),
    'likeCount', public.like_count('essay', e.id), 'commentCount', public.comment_count('essay', e.id));
$$;

create or replace function public.log_card(l public.reading_logs, p_review integer default 600)
returns jsonb language sql stable security definer set search_path = public as $$
  select public.log_json(l) || jsonb_build_object(
    'kind', 'log', 'review', left(coalesce(l.review, ''), p_review), 'author', public.person_json(l.user_id),
    'likeCount', public.like_count('log', l.id), 'commentCount', public.comment_count('log', l.id));
$$;

create or replace function public.feed_core(p_limit integer, p_cursor text, p_kind text, p_reader uuid)
returns jsonb language plpgsql stable security definer set search_path = public as $$
declare
  v_limit integer := public.clamp_limit(p_limit, 30, 60);
  v_kind text := lower(btrim(coalesce(p_kind, 'all')));
  v_ts timestamptz;
  v_id uuid;
  v_result jsonb;
begin
  select ts, id into v_ts, v_id from public.decode_cursor(p_cursor);
  with recent as (
    (select 'essay' as kind, coalesce(e.published_at, e.created_at) as sor, e.id
     from public.essays e
     where v_kind <> 'log' and e.is_public
       and (p_reader is null or exists (select 1 from public.follows f where f.follower_id = p_reader and f.followee_id = e.user_id))
       and (v_ts is null or (coalesce(e.published_at, e.created_at), e.id) < (v_ts, v_id))
     order by sor desc, e.id desc limit v_limit)
    union all
    (select 'log', l.created_at, l.id
     from public.reading_logs l
     where v_kind <> 'essay'
       and (p_reader is null or exists (select 1 from public.follows f where f.follower_id = p_reader and f.followee_id = l.user_id))
       and (v_ts is null or (l.created_at, l.id) < (v_ts, v_id))
     order by l.created_at desc, l.id desc limit v_limit)
  ),
  page as (select * from recent order by sor desc, id desc limit v_limit),
  filled as (
    select p.sor, p.id, public.essay_card(e) as data from page p join public.essays e on p.kind = 'essay' and e.id = p.id
    union all
    select p.sor, p.id, public.log_card(l) from page p join public.reading_logs l on p.kind = 'log' and l.id = p.id
  )
  -- An account without a name yet has nowhere to link to. Its rows still move the cursor.
  select jsonb_build_object(
    'items', coalesce(jsonb_agg(data order by sor desc, id desc) filter (where data -> 'author' <> 'null'::jsonb), '[]'::jsonb),
    'nextCursor', public.encode_cursor((array_agg(sor order by sor, id))[1], (array_agg(id order by sor, id))[1]),
    'hasMore', count(*) = v_limit)
  into v_result from filled;
  return v_result;
end;
$$;

create or replace function public.tag_feed(p_tag text, p_limit integer default 20, p_cursor text default null)
returns jsonb language plpgsql stable security definer set search_path = public as $$
declare
  v_limit integer := public.clamp_limit(p_limit, 20, 60);
  v_ts timestamptz;
  v_id uuid;
  v_result jsonb;
begin
  select ts, id into v_ts, v_id from public.decode_cursor(p_cursor);
  with page as (
    select e.id, coalesce(e.published_at, e.created_at) as sor from public.essays e
    where e.is_public and e.tags @> array[public.normalize_tag(p_tag)]
      and (v_ts is null or (coalesce(e.published_at, e.created_at), e.id) < (v_ts, v_id))
    order by sor desc, e.id desc limit v_limit
  )
  select jsonb_build_object(
    'items', coalesce(jsonb_agg(public.essay_card(e) order by p.sor desc, p.id desc), '[]'::jsonb),
    'nextCursor', public.encode_cursor((array_agg(p.sor order by p.sor, p.id))[1], (array_agg(p.id order by p.sor, p.id))[1]),
    'hasMore', count(*) = v_limit)
  into v_result from page p join public.essays e on e.id = p.id;
  return v_result;
end;
$$;

create or replace function public.popular_tags(p_limit integer default 12)
returns jsonb language sql stable security definer set search_path = public as $$
  select coalesce(jsonb_agg(jsonb_build_object('tag', tag, 'essays', n) order by n desc, tag), '[]'::jsonb) from (
    select tag, count(*) as n from public.essays e, unnest(e.tags) as tag where e.is_public
    group by tag order by n desc, tag limit public.clamp_limit(p_limit, 12, 50)) t;
$$;

create or replace function public.list_logs(p_username text, p_limit integer default 60, p_cursor text default null)
returns jsonb language plpgsql stable security definer set search_path = public as $$
declare
  v_limit integer := public.clamp_limit(p_limit, 60, 200);
  v_uid uuid := public.username_to_uuid(p_username);
  v_day date;
  v_id uuid;
  v_result jsonb;
begin
  select day, id into v_day, v_id from public.decode_date_cursor(p_cursor);
  with page as (
    select l.id, coalesce(l.end_date::date, l.created_at::date) as day from public.reading_logs l
    where l.user_id = v_uid and (v_day is null or (coalesce(l.end_date::date, l.created_at::date), l.id) < (v_day, v_id))
    order by day desc, l.id desc limit v_limit
  )
  select jsonb_build_object(
    'items', coalesce(jsonb_agg(public.log_card(l, 5000) order by p.day desc, p.id desc), '[]'::jsonb),
    'nextCursor', public.encode_date_cursor((array_agg(p.day order by p.day, p.id))[1], (array_agg(p.id order by p.day, p.id))[1]),
    'hasMore', count(*) = v_limit)
  into v_result from page p join public.reading_logs l on l.id = p.id;
  return v_result;
end;
$$;

create or replace function public.get_own_logs()
returns jsonb language sql stable security invoker set search_path = public as $$
  select coalesce(jsonb_agg(public.log_json(l) order by l.created_at desc, l.id desc), '[]'::jsonb)
  from (select * from public.reading_logs where user_id = auth.uid() order by created_at desc, id desc limit 5000) l;
$$;

create or replace function public.book_page(p_book_id text)
returns jsonb language plpgsql stable security definer set search_path = public as $$
declare
  v_key text := public.normalize_book_id(p_book_id);
begin
  return jsonb_build_object(
    'bookId', v_key,
    'reviewCount', (select count(*) from public.reading_logs l where public.normalize_book_id(l.book_id) = v_key),
    -- People who wrote something come before people who only left stars.
    'reviews', (select coalesce(jsonb_agg(public.log_card(l, 1200) order by (coalesce(l.review, '') <> '') desc, l.created_at desc, l.id desc)
                                  filter (where exists (select 1 from public.usernames u where u.user_id = l.user_id)), '[]'::jsonb)
      from (select * from public.reading_logs r where public.normalize_book_id(r.book_id) = v_key
            order by (coalesce(r.review, '') <> '') desc, r.created_at desc, r.id desc limit 200) l),
    'myLog', (select public.log_json(l) from public.reading_logs l
      where l.user_id = auth.uid() and public.normalize_book_id(l.book_id) = v_key order by l.created_at desc limit 1),
    'onShelf', exists (select 1 from public.reading_list r where r.user_id = auth.uid() and public.normalize_book_id(r.book_id) = v_key),
    'shelfItem', (select jsonb_build_object('id', r.id, 'bookId', public.normalize_book_id(r.book_id), 'title', r.title, 'bookAuthor', r.author,
        'coverI', r.cover_i, 'firstPublishYear', r.first_publish_year, 'addedAt', r.added_at)
      from public.reading_list r where r.user_id = auth.uid() and public.normalize_book_id(r.book_id) = v_key order by r.added_at desc limit 1));
end;
$$;

create or replace function public.search_logs(p_query text, p_limit integer default 30)
returns jsonb language plpgsql stable security definer set search_path = public as $$
declare
  v_q text := left(btrim(coalesce(p_query, '')), 200);
  v_tsq tsquery;
  v_like text;
begin
  if v_q = '' then return '[]'::jsonb; end if;
  v_tsq := public.search_tsquery(v_q);
  v_like := public.like_pattern(v_q);
  return (
    with page as (
      select l.id, l.created_at,
        ts_rank(l.search_vector, v_tsq) + case when l.title ilike v_like or l.author ilike v_like then 1 else 0 end as rank
      from public.reading_logs l join public.usernames u on u.user_id = l.user_id
      where l.search_vector @@ v_tsq or l.title ilike v_like or l.author ilike v_like
      order by rank desc, l.created_at desc, l.id desc limit public.clamp_limit(p_limit, 30, 60)
    )
    select coalesce(jsonb_agg(public.log_card(l, 400) order by p.rank desc, p.created_at desc, p.id desc), '[]'::jsonb)
    from page p join public.reading_logs l on l.id = p.id);
end;
$$;

-- ============================================================
-- 4. Reading
-- ============================================================
-- The validation stays where it was; this adds what it did not know about.
alter function public.save_reading_log(uuid, text, text, text, text, numeric, boolean, boolean, text, text, text)
  rename to save_reading_log_core;

-- The new arguments are optional, and null leaves a saved value alone.
create or replace function public.save_reading_log(
  p_id uuid, p_book_id text, p_title text, p_author text, p_cover_url text, p_rating numeric, p_liked boolean,
  p_reread boolean, p_review text, p_start_date text, p_end_date text,
  p_spoilers boolean default null, p_page integer default null, p_page_count integer default null
)
returns jsonb language plpgsql security definer set search_path = public as $$
declare
  v_saved jsonb;
  v_row public.reading_logs;
  v_off jsonb;
begin
  if p_page < 0 or p_page > 50000 or p_page_count < 1 or p_page_count > 50000 or p_page > p_page_count then
    return public.refuse('validation', 'That page number is not in the book.', 'page');
  end if;
  v_saved := public.save_reading_log_core(p_id, p_book_id, p_title, p_author, p_cover_url, p_rating, p_liked, p_reread, p_review, p_start_date, p_end_date);
  if not (v_saved ->> 'ok')::boolean then return v_saved; end if;

  update public.reading_logs set
    spoilers = coalesce(p_spoilers, spoilers) and coalesce(review, '') <> '',
    page_count = coalesce(p_page_count, page_count),
    -- A finished book is not on any page.
    page = case when end_date is not null then null else least(coalesce(p_page, page), coalesce(p_page_count, page_count)) end
  where id = (v_saved ->> 'id')::uuid returning * into v_row;

  -- A book that has been picked up is no longer waiting. Only the first time: a reader may put a
  -- finished book back on the shelf to read again.
  if p_id is null then
    delete from public.reading_list r where r.user_id = v_row.user_id
      and public.normalize_book_id(r.book_id) = public.normalize_book_id(v_row.book_id)
    returning jsonb_build_object('bookId', public.normalize_book_id(r.book_id), 'title', r.title, 'bookAuthor', r.author,
      'coverI', r.cover_i, 'firstPublishYear', r.first_publish_year) into v_off;
  end if;
  return jsonb_build_object('ok', true, 'offShelf', v_off) || public.log_json(v_row);
end;
$$;

create or replace function public.set_reading_progress(p_id uuid, p_page integer, p_page_count integer default null)
returns jsonb language plpgsql security definer set search_path = public as $$
declare
  v_uid uuid := auth.uid();
  v_row public.reading_logs;
begin
  if v_uid is null then return public.refuse('unauthenticated', 'Your session expired. Sign in again.'); end if;
  if not public.consume_bucket('progress', v_uid::text, 120, 3600) then
    return public.refuse('rate_limited', 'Too many changes this hour. Try again later.');
  end if;
  select * into v_row from public.reading_logs where id = p_id and user_id = v_uid for update;
  if not found then return public.refuse('not_found', 'That book is no longer in your diary.'); end if;
  if v_row.end_date is not null then return public.refuse('validation', 'You already finished this one.'); end if;
  if p_page is null or p_page < 0 or p_page > 50000 or p_page_count < 1 or p_page_count > 50000
     or p_page > coalesce(p_page_count, v_row.page_count, 50000) then
    return public.refuse('validation', 'That page number is not in the book.', 'page');
  end if;
  update public.reading_logs set page = p_page, page_count = coalesce(p_page_count, page_count)
  where id = p_id returning * into v_row;
  return jsonb_build_object('ok', true) || public.log_json(v_row);
end;
$$;

create or replace function public.set_reading_goal(p_year integer, p_goal integer)
returns jsonb language plpgsql security definer set search_path = public as $$
declare
  v_uid uuid := auth.uid();
  v_goals jsonb;
begin
  if v_uid is null then return public.refuse('unauthenticated', 'Your session expired. Sign in again.'); end if;
  if not public.consume_bucket('profile', v_uid::text, 60, 3600) then
    return public.refuse('rate_limited', 'Too many changes this hour. Try again later.');
  end if;
  -- A reader ahead of UTC reaches the new year first.
  if p_year is null or p_year not between 2000 and extract(year from current_date + 1) then
    return public.refuse('validation', 'Choose this year or an earlier one.', 'year');
  end if;
  if p_goal not between 1 and 1000 then return public.refuse('validation', 'Choose between 1 and 1,000 books.', 'goal'); end if;
  update public.usernames
  set goals = case when p_goal is null then goals - p_year::text else goals || jsonb_build_object(p_year::text, p_goal) end
  where user_id = v_uid returning goals into v_goals;
  return jsonb_build_object('ok', true, 'goals', coalesce(v_goals, '{}'::jsonb));
end;
$$;

-- p_items: up to 100 of {status: read|reading|want, bookId, title, bookAuthor, coverI, year, rating,
-- review, startDate, endDate, addedAt}. A book already in the diary or on the shelf is left alone.
create or replace function public.import_library(p_items jsonb)
returns jsonb language plpgsql security definer set search_path = public as $$
declare
  v_uid uuid := auth.uid();
  b jsonb;
  v_key text;
  v_title text;
  v_author text;
  v_cover integer;
  v_added date;
  v_end date;
  v_start date;
  v_rating numeric;
  v_logs integer := 0;
  v_shelf integer := 0;
  v_skipped integer := 0;
begin
  if v_uid is null then return public.refuse('unauthenticated', 'Your session expired. Sign in again.'); end if;
  if not public.consume_bucket('import', v_uid::text, 100, 3600) then
    return public.refuse('rate_limited', 'That is a lot of books for one hour. The rest can be imported later.');
  end if;
  if jsonb_typeof(p_items) is distinct from 'array' or jsonb_array_length(p_items) > 100 then
    return public.refuse('validation', 'Send up to 100 books at a time.');
  end if;
  perform pg_advisory_xact_lock(hashtextextended('log:' || v_uid::text, 0));

  for b in select value from jsonb_array_elements(p_items) loop
    v_key := public.normalize_book_id(b ->> 'bookId');
    v_title := left(btrim(coalesce(b ->> 'title', '')), 300);
    v_author := left(nullif(btrim(coalesce(b ->> 'bookAuthor', '')), ''), 300);
    v_cover := case when b ->> 'coverI' ~ '^[0-9]{1,9}$' then (b ->> 'coverI')::integer end;
    v_added := least(public.try_date(left(b ->> 'addedAt', 10)), current_date);
    if v_key is null or v_title = '' or exists (
      select 1 from public.reading_logs where user_id = v_uid and public.normalize_book_id(book_id) = v_key
    ) then
      v_skipped := v_skipped + 1;
      continue;
    end if;

    if b ->> 'status' = 'want' then
      insert into public.reading_list (user_id, book_id, title, author, cover_i, first_publish_year, added_at)
      select v_uid, v_key, v_title, v_author, v_cover,
             case when b ->> 'year' ~ '^[0-9]{1,4}$' then (b ->> 'year')::integer end, coalesce(v_added, current_date)
      where not exists (select 1 from public.reading_list where user_id = v_uid and public.normalize_book_id(book_id) = v_key);
      if found then v_shelf := v_shelf + 1; else v_skipped := v_skipped + 1; end if;
      continue;
    end if;

    v_rating := case when b ->> 'rating' ~ '^[0-5](\.5)?$' and (b ->> 'rating')::numeric between 0.5 and 5 then (b ->> 'rating')::numeric end;
    v_end := case when b ->> 'status' = 'read'
      then least(coalesce(public.try_date(b ->> 'endDate'), v_added, current_date), current_date + 1) end;
    v_start := least(coalesce(public.try_date(b ->> 'startDate'), v_end, v_added, current_date), coalesce(v_end, current_date));
    insert into public.reading_logs (user_id, book_id, title, author, cover_url, rating, review, reread, start_date, end_date, created_at)
    values (v_uid, v_key, v_title, v_author,
      case when v_cover is not null then 'https://covers.openlibrary.org/b/id/' || v_cover || '-M.jpg' end,
      v_rating, left(nullif(btrim(coalesce(b ->> 'review', '')), ''), 5000), coalesce(b ->> 'reread', '') = 'true', v_start, v_end,
      -- Dated when it happened, so ten years of reading does not arrive in everybody's feed today.
      least(coalesce(v_end, v_added, current_date)::timestamptz, now()));
    v_logs := v_logs + 1;
  end loop;
  return jsonb_build_object('ok', true, 'logs', v_logs, 'shelf', v_shelf, 'skipped', v_skipped);
end;
$$;

-- ============================================================
-- 5. Lists
-- ============================================================
create or replace function public.list_card(l public.lists)
returns jsonb language sql stable security definer set search_path = public as $$
  select jsonb_build_object(
    'id', l.id, 'slug', l.slug, 'title', l.title, 'description', left(l.description, 200), 'ranked', l.ranked,
    'isPublic', l.is_public, 'updatedAt', l.updated_at, 'author', public.person_json(l.user_id),
    'bookCount', (select count(*) from public.list_items i where i.list_id = l.id),
    'preview', (select coalesce(jsonb_agg(jsonb_build_object('title', title, 'coverUrl', cover_url) order by position), '[]'::jsonb)
      from (select * from public.list_items i where i.list_id = l.id order by position limit 5) i));
$$;

create or replace function public.save_list(
  p_id uuid, p_title text, p_description text, p_ranked boolean, p_public boolean, p_books jsonb
)
returns jsonb language plpgsql security definer set search_path = public as $$
declare
  v_uid uuid := auth.uid();
  v_title text := btrim(regexp_replace(coalesce(p_title, ''), '\s+', ' ', 'g'));
  v_description text := btrim(replace(coalesce(p_description, ''), E'\r', ''), E' \n\t');
  v_books jsonb := coalesce(p_books, '[]'::jsonb);
  v_base text;
  v_slug text;
  v_row public.lists;
  n integer := 1;
begin
  if v_uid is null then return public.refuse('unauthenticated', 'Your session expired. Sign in again.'); end if;
  if not public.consume_bucket('list_save', v_uid::text, 60, 3600) then
    return public.refuse('rate_limited', 'Too many changes this hour. Try again later.');
  end if;
  if length(v_title) not between 1 and 120 then return public.refuse('validation', 'Give it a title of up to 120 characters.', 'title'); end if;
  if length(v_description) > 1000 then return public.refuse('validation', 'Keep the description to 1,000 characters.', 'description'); end if;
  if jsonb_typeof(v_books) <> 'array' or jsonb_array_length(v_books) > 200 then
    return public.refuse('validation', 'A list holds up to 200 books.', 'books');
  end if;
  if exists (select 1 from jsonb_array_elements(v_books) b
             where public.normalize_book_id(b ->> 'bookId') is null or length(btrim(coalesce(b ->> 'title', ''))) not between 1 and 500
                or length(coalesce(b ->> 'bookAuthor', '')) > 300 or length(coalesce(b ->> 'note', '')) > 500
                or (b ->> 'coverUrl' is not null and b ->> 'coverUrl' !~ '^https://covers\.openlibrary\.org/[A-Za-z0-9/_.-]{1,200}$')) then
    return public.refuse('validation', 'One of those books could not be read. Remove it and add it again.', 'books');
  end if;

  perform pg_advisory_xact_lock(hashtextextended('list:' || v_uid::text, 0));
  if p_id is null then
    if (select count(*) from public.lists where user_id = v_uid) >= 100 then
      return public.refuse('limit', 'You have 100 lists, which is as many as fit.');
    end if;
    v_base := btrim(left(public.slugify(v_title), 90), '-');
    v_slug := v_base;
    while exists (select 1 from public.lists where user_id = v_uid and slug = v_slug) loop
      n := n + 1;
      v_slug := v_base || '-' || n;
    end loop;
    insert into public.lists (user_id, title, slug, description, ranked, is_public)
    values (v_uid, v_title, v_slug, v_description, coalesce(p_ranked, false), coalesce(p_public, true)) returning * into v_row;
  else
    -- The address stays: somebody may have shared it.
    update public.lists set title = v_title, description = v_description, ranked = coalesce(p_ranked, ranked),
      is_public = coalesce(p_public, is_public), updated_at = now()
    where id = p_id and user_id = v_uid returning * into v_row;
    if not found then return public.refuse('not_found', 'That list no longer exists.'); end if;
    delete from public.list_items where list_id = v_row.id;
  end if;

  insert into public.list_items (list_id, book_id, position, title, author, cover_url, note)
  select distinct on (key) v_row.id, key, n_, btrim(b ->> 'title'), b ->> 'bookAuthor', b ->> 'coverUrl', btrim(coalesce(b ->> 'note', ''))
  from (select public.normalize_book_id(value ->> 'bookId') as key, value as b, ordinality as n_
        from jsonb_array_elements(v_books) with ordinality) given
  order by key, n_;
  return jsonb_build_object('ok', true) || public.list_card(v_row);
end;
$$;

create or replace function public.set_in_list(p_id uuid, p_book jsonb, p_on boolean)
returns jsonb language plpgsql security definer set search_path = public as $$
declare
  v_uid uuid := auth.uid();
  v_key text := public.normalize_book_id(p_book ->> 'bookId');
  v_cover text := p_book ->> 'coverUrl';
begin
  if v_uid is null then return public.refuse('unauthenticated', 'Your session expired. Sign in again.'); end if;
  if not public.consume_bucket('list_item', v_uid::text, 300, 3600) then
    return public.refuse('rate_limited', 'Too many changes this hour. Try again later.');
  end if;
  perform 1 from public.lists where id = p_id and user_id = v_uid for update;
  if not found then return public.refuse('not_found', 'That list no longer exists.'); end if;
  if v_key is null or length(btrim(coalesce(p_book ->> 'title', ''))) not between 1 and 500 then
    return public.refuse('validation', 'That book could not be identified. Search for it again.');
  end if;
  if coalesce(p_on, true) then
    if (select count(*) from public.list_items where list_id = p_id) >= 200 then return public.refuse('limit', 'A list holds up to 200 books.'); end if;
    if v_cover !~ '^https://covers\.openlibrary\.org/[A-Za-z0-9/_.-]{1,200}$' then v_cover := null; end if;
    insert into public.list_items (list_id, book_id, position, title, author, cover_url)
    values (p_id, v_key, (select coalesce(max(position), 0) + 1 from public.list_items where list_id = p_id),
      btrim(p_book ->> 'title'), left(p_book ->> 'bookAuthor', 300), v_cover)
    on conflict do nothing;
  else
    delete from public.list_items where list_id = p_id and book_id = v_key;
  end if;
  update public.lists set updated_at = now() where id = p_id;
  return jsonb_build_object('ok', true, 'on', coalesce(p_on, true));
end;
$$;

create or replace function public.delete_list(p_id uuid)
returns jsonb language plpgsql security definer set search_path = public as $$
begin
  if auth.uid() is null then return public.refuse('unauthenticated', 'Your session expired. Sign in again.'); end if;
  delete from public.lists where id = p_id and user_id = auth.uid();
  if not found then return public.refuse('not_found', 'That list no longer exists.'); end if;
  return jsonb_build_object('ok', true, 'id', p_id);
end;
$$;

-- With a book, each list also says whether that book is in it.
create or replace function public.list_lists(p_username text, p_book_id text default null)
returns jsonb language sql stable security definer set search_path = public as $$
  select coalesce(jsonb_agg(public.list_card(l) || case when p_book_id is null then '{}'::jsonb else jsonb_build_object('has',
      exists (select 1 from public.list_items i where i.list_id = l.id and i.book_id = public.normalize_book_id(p_book_id))) end
    order by l.updated_at desc), '[]'::jsonb)
  from public.lists l
  where l.user_id = public.username_to_uuid(p_username) and (l.is_public or l.user_id = auth.uid());
$$;

create or replace function public.get_list(p_username text, p_slug text)
returns jsonb language sql stable security definer set search_path = public as $$
  select public.list_card(l) || jsonb_build_object('description', l.description, 'createdAt', l.created_at,
    'books', (select coalesce(jsonb_agg(jsonb_build_object('bookId', book_id, 'title', title, 'bookAuthor', author,
      'coverUrl', cover_url, 'note', note) order by position), '[]'::jsonb) from public.list_items where list_id = l.id))
  from public.lists l
  where l.user_id = public.username_to_uuid(p_username) and l.slug = lower(btrim(coalesce(p_slug, '')))
    and (l.is_public or l.user_id = auth.uid());
$$;

create or replace function public.recent_lists(p_limit integer default 6)
returns jsonb language sql stable security definer set search_path = public as $$
  select coalesce(jsonb_agg(public.list_card(l) order by l.updated_at desc), '[]'::jsonb) from (
    select * from public.lists l where l.is_public
      and (select count(*) from public.list_items i where i.list_id = l.id) >= 3
      and exists (select 1 from public.usernames u where u.user_id = l.user_id)
    order by l.updated_at desc limit public.clamp_limit(p_limit, 6, 30)) l;
$$;

-- ============================================================
-- 6. Bookmarks and uploads
-- ============================================================
create or replace function public.set_bookmark(p_id uuid, p_on boolean)
returns jsonb language plpgsql security definer set search_path = public as $$
declare
  v_uid uuid := auth.uid();
begin
  if v_uid is null then return public.refuse('unauthenticated', 'Your session expired. Sign in again.'); end if;
  if not public.consume_bucket('bookmark', v_uid::text, 300, 3600) then
    return public.refuse('rate_limited', 'Too many changes this hour. Try again later.');
  end if;
  if coalesce(p_on, true) then
    if public.target_owner('essay', p_id) is null then return public.refuse('not_found', 'This essay is no longer here.'); end if;
    insert into public.bookmarks (user_id, essay_id) values (v_uid, p_id) on conflict do nothing;
  else
    delete from public.bookmarks where user_id = v_uid and essay_id = p_id;
  end if;
  return jsonb_build_object('ok', true, 'saved', coalesce(p_on, true));
end;
$$;

create or replace function public.my_bookmarks(p_limit integer default 30, p_cursor text default null)
returns jsonb language plpgsql stable security definer set search_path = public as $$
declare
  v_limit integer := public.clamp_limit(p_limit, 30, 60);
  v_ts timestamptz;
  v_id uuid;
  v_result jsonb;
begin
  select ts, id into v_ts, v_id from public.decode_cursor(p_cursor);
  with page as (
    select b.essay_id as id, b.created_at as sor from public.bookmarks b join public.essays e on e.id = b.essay_id and e.is_public
    where b.user_id = auth.uid() and (v_ts is null or (b.created_at, b.essay_id) < (v_ts, v_id))
    order by b.created_at desc, b.essay_id desc limit v_limit
  )
  select jsonb_build_object(
    'items', coalesce(jsonb_agg(public.essay_card(e) order by p.sor desc, p.id desc), '[]'::jsonb),
    'nextCursor', public.encode_cursor((array_agg(p.sor order by p.sor, p.id))[1], (array_agg(p.id order by p.sor, p.id))[1]),
    'hasMore', count(*) = v_limit)
  into v_result from page p join public.essays e on e.id = p.id;
  return v_result;
end;
$$;

-- Asked before the bytes are stored. The key names its owner, so nobody can claim another's.
create or replace function public.record_upload(p_key text, p_bytes integer)
returns jsonb language plpgsql security definer set search_path = public as $$
declare
  v_uid uuid := auth.uid();
begin
  if v_uid is null then return public.refuse('unauthenticated', 'Your session expired. Sign in again.'); end if;
  if not public.consume_bucket('upload', v_uid::text, 60, 3600) then
    return public.refuse('rate_limited', 'That is a lot of pictures for one hour. Try again later.');
  end if;
  if p_key is null or p_key !~ ('^images/' || v_uid || '/[a-z0-9-]{8,64}\.(jpg|png|webp|gif)$') or p_bytes is null or p_bytes not between 1 and 4194304 then
    return public.refuse('validation', 'That picture cannot be stored.');
  end if;
  if (select coalesce(sum(bytes), 0) from public.uploads where user_id = v_uid) + p_bytes > 200 * 1048576 then
    return public.refuse('limit', 'Your pictures have filled the 200 MB there is room for. Link to this one instead.');
  end if;
  insert into public.uploads (key, user_id, bytes) values (p_key, v_uid, p_bytes);
  return jsonb_build_object('ok', true);
exception when unique_violation then
  return public.refuse('validation', 'That picture is already stored.');
end;
$$;

-- ============================================================
-- 7. The reader's own summary, profile, export, reports
-- ============================================================
create or replace function public.my_social()
returns jsonb language sql stable security definer set search_path = public as $$
  select jsonb_build_object(
    'following', coalesce((select jsonb_agg(followee_id) from public.follows where follower_id = auth.uid()), '[]'::jsonb),
    'blocked', coalesce((select jsonb_agg(blocked_id) from public.blocks where blocker_id = auth.uid()), '[]'::jsonb),
    'saved', coalesce((select jsonb_agg(essay_id) from public.bookmarks where user_id = auth.uid()), '[]'::jsonb),
    'goals', coalesce((select goals from public.usernames where user_id = auth.uid()), '{}'::jsonb),
    'unread', (select count(*) from public.notifications n left join public.essays e on e.id = n.essay_id
               where n.user_id = auth.uid() and n.read_at is null and (n.essay_id is null or e.is_public)),
    'hasRecoveryCode', exists (select 1 from public.recovery_codes where user_id = auth.uid()));
$$;

create or replace function public.public_profile(p_username text)
returns jsonb language plpgsql stable security definer set search_path = public as $$
declare
  v_row public.usernames;
  v_logs jsonb;
begin
  select * into v_row from public.usernames where username = lower(trim(coalesce(p_username, '')));
  if not found then return null; end if;

  select jsonb_build_object(
      'logCount', count(*),
      'finishedThisYear', count(*) filter (where end_date >= date_trunc('year', current_date)::date),
      'averageRating', round(avg(rating)::numeric, 1),
      'ratings', count(rating),
      'distribution', (select jsonb_agg((select count(*) from public.reading_logs l where l.user_id = v_row.user_id and l.rating = s * 0.5) order by s)
                       from generate_series(1, 10) s))
    into v_logs
  from public.reading_logs where user_id = v_row.user_id;

  return public.person_json(v_row.user_id) || v_logs || jsonb_build_object(
    'bio', v_row.bio, 'link', v_row.link, 'favorites', v_row.favorites, 'joinedAt', v_row.created_at,
    'goal', (v_row.goals ->> to_char(current_date, 'YYYY'))::integer,
    'essayCount', (select count(*) from public.essays where user_id = v_row.user_id and is_public),
    'listCount', (select count(*) from public.lists where user_id = v_row.user_id and is_public),
    'shelfCount', public.shelf_size(v_row.user_id),
    'followerCount', (select count(*) from public.follows where followee_id = v_row.user_id),
    'followingCount', (select count(*) from public.follows where follower_id = v_row.user_id));
end;
$$;

alter function public.export_own_data() rename to export_own_data_core;
create or replace function public.export_own_data()
returns jsonb language sql security definer set search_path = public as $$
  select public.export_own_data_core() || jsonb_build_object(
    'essays', (select coalesce(jsonb_agg(jsonb_build_object('title', title, 'slug', slug, 'content', content, 'tags', to_jsonb(tags),
        'summary', summary, 'isPublic', is_public, 'publishedAt', published_at, 'createdAt', created_at, 'updatedAt', updated_at)
        order by created_at), '[]') from public.essays where user_id = auth.uid()),
    'lists', (select coalesce(jsonb_agg(public.get_list((select username from public.usernames where user_id = auth.uid()), l.slug)
        order by l.created_at), '[]') from public.lists l where l.user_id = auth.uid()),
    'saved', (select coalesce(jsonb_agg(jsonb_build_object('title', e.title, 'author', u.username, 'slug', e.slug, 'savedAt', b.created_at)
        order by b.created_at), '[]') from public.bookmarks b join public.essays e on e.id = b.essay_id and e.is_public
        join public.usernames u on u.user_id = e.user_id where b.user_id = auth.uid()),
    'pictures', (select coalesce(jsonb_agg(key order by created_at), '[]') from public.uploads where user_id = auth.uid()),
    'goals', (select goals from public.usernames where user_id = auth.uid()));
$$;

alter table public.reports drop constraint reports_target_kind_check;
alter table public.reports add constraint reports_target_kind_check check (target_kind in ('profile', 'essay', 'log', 'comment', 'list'));

create or replace function public.report_content(p_kind text, p_id uuid, p_reason text, p_note text default '')
returns jsonb language plpgsql security definer set search_path = public as $$
declare
  v_uid uuid := auth.uid();
  v_author uuid;
  v_snapshot text;
begin
  if v_uid is null then return public.refuse('unauthenticated', 'Sign in to report something.'); end if;
  if p_reason is null or p_reason not in ('spam', 'harassment', 'hate', 'sexual', 'illegal', 'copyright', 'other') then
    return public.refuse('validation', 'Choose a reason.', 'reason');
  end if;
  if not public.consume_bucket('report', v_uid::text, 20, 86400) then
    return public.refuse('rate_limited', 'You have sent many reports today. They are being kept; try again tomorrow.');
  end if;

  case p_kind
    when 'essay' then select user_id, left(title || E'\n\n' || content, 4000) into v_author, v_snapshot from public.essays where id = p_id and is_public;
    when 'log' then select user_id, left(title || E'\n\n' || coalesce(review, ''), 4000) into v_author, v_snapshot from public.reading_logs where id = p_id;
    when 'comment' then select user_id, body into v_author, v_snapshot from public.comments where id = p_id and deleted_at is null;
    when 'profile' then select user_id, username || E'\n' || bio || E'\n' || coalesce(link, '') into v_author, v_snapshot from public.usernames where user_id = p_id;
    when 'list' then select user_id, left(title || E'\n\n' || description || E'\n\n' || coalesce(
        (select string_agg(i.title || ': ' || i.note, E'\n' order by i.position) from public.list_items i where i.list_id = p_id and i.note <> ''), ''), 4000)
      into v_author, v_snapshot from public.lists where id = p_id and is_public;
    else null;
  end case;
  if v_author is null then return public.refuse('not_found', 'This is no longer here.'); end if;

  insert into public.reports (reporter_id, target_kind, target_id, reason, note, snapshot, author_id)
  values (v_uid, p_kind, p_id, p_reason, left(btrim(coalesce(p_note, '')), 1000), v_snapshot, v_author)
  on conflict (reporter_id, target_kind, target_id) do update
    set reason = excluded.reason, note = excluded.note, snapshot = excluded.snapshot, resolved_at = null, created_at = now();
  return jsonb_build_object('ok', true);
end;
$$;

-- ============================================================
-- 8. Privileges
-- ============================================================
do $$
declare
  fn record;
begin
  for fn in
    select p.oid::regprocedure as sig, p.proname as name from pg_proc p
    where p.pronamespace = 'public'::regnamespace and p.prokind = 'f'
  loop
    if fn.name in ('keep_essay_version', 'derive_essay_fields', 'essay_card', 'log_card', 'list_card', 'feed_core',
                   'save_reading_log_core', 'export_own_data_core') then
      execute format('revoke all on function %s from public, anon, authenticated', fn.sig);
    elsif fn.name in ('save_essay_details', 'list_versions', 'get_version', 'get_own_essay', 'get_own_logs', 'save_reading_log',
                      'set_reading_progress', 'set_reading_goal', 'import_library', 'save_list', 'set_in_list', 'delete_list',
                      'set_bookmark', 'my_bookmarks', 'record_upload', 'my_social', 'export_own_data', 'report_content') then
      execute format('revoke all on function %s from public, anon', fn.sig);
      execute format('grant execute on function %s to authenticated', fn.sig);
    elsif fn.name in ('normalize_tag', 'essay_card_text', 'get_essay', 'log_json', 'tag_feed', 'popular_tags', 'list_logs', 'book_page', 'search_logs',
                      'list_lists', 'get_list', 'recent_lists', 'public_profile') then
      execute format('revoke all on function %s from public', fn.sig);
      execute format('grant execute on function %s to anon, authenticated', fn.sig);
    end if;
  end loop;
end;
$$;

commit;
