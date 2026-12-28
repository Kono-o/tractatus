-- 0020_year — ADDITIVE. A year in numbers, the time spent on it, and a link to show it to others.
--
--   * `time_spent` holds seconds by day, and `essay_reads` seconds by essay. Nothing says at what hour,
--     and nobody but the reader gets to see either. An author is told how many read them, never who.
--   * Books are read away from here, so the time for them is an estimate from their pages.
--   * A year is private until its reader makes a link to it, and again once they take that back.
--   * In the first days of January a reader gets one notification that the year before is there to look at.
--
-- Does not depend on 0012 and may be applied before it.

begin;

create or replace function pg_temp.amend(p_fn regprocedure, p_from text, p_to text)
returns void language plpgsql as $$
declare
  v_def text := pg_get_functiondef(p_fn);
begin
  if (length(v_def) - length(replace(v_def, p_from, ''))) <> length(p_from) then
    raise exception '% does not have exactly one "%"', p_fn, p_from;
  end if;
  execute replace(v_def, p_from, p_to);
end;
$$;

-- ============================================================
-- 1. Time
-- ============================================================
create table public.time_spent (
  user_id uuid not null references auth.users (id) on delete cascade,
  -- By the reader's own calendar.
  day date not null,
  kind text not null check (kind in ('reading', 'writing')),
  seconds integer not null check (seconds between 0 and 86400),
  primary key (user_id, day, kind)
);

create table public.essay_reads (
  user_id uuid not null references auth.users (id) on delete cascade,
  essay_id uuid not null references public.essays (id) on delete cascade,
  year integer not null,
  seconds integer not null default 0,
  finished boolean not null default false,
  read_at timestamptz not null default now(),
  primary key (user_id, essay_id, year)
);
create index essay_reads_essay_idx on public.essay_reads (essay_id);

-- Whoever is in here does not want theirs counted.
create table public.time_off (user_id uuid primary key references auth.users (id) on delete cascade);

create table public.shared_years (
  user_id uuid not null references auth.users (id) on delete cascade,
  year integer not null,
  -- Days begin where the reader is, also for whoever opens the link.
  zone text not null default 'UTC',
  created_at timestamptz not null default now(),
  primary key (user_id, year)
);

alter table public.time_spent enable row level security;
alter table public.essay_reads enable row level security;
alter table public.time_off enable row level security;
alter table public.shared_years enable row level security;
revoke all on table public.time_spent, public.essay_reads, public.time_off, public.shared_years from anon, authenticated;

-- p_entries: [{day, kind, seconds, essay?, finished?}], what a device has counted since it last said so.
-- What makes no sense is left out rather than refused, or one bad entry would come back for ever.
create function public.note_time(p_entries jsonb)
returns jsonb language plpgsql volatile security definer set search_path = public as $$
declare
  v_uid uuid := auth.uid();
  v_entry jsonb;
  v_day date;
  v_seconds integer;
  v_essay uuid;
begin
  if v_uid is null then return public.refuse('unauthenticated', 'Your session expired. Sign in again.'); end if;
  if exists (select 1 from public.time_off where user_id = v_uid) then return jsonb_build_object('ok', true, 'counted', false); end if;
  if jsonb_typeof(p_entries) is distinct from 'array' or jsonb_array_length(p_entries) > 200 then
    return public.refuse('validation', 'Send a list of up to 200.');
  end if;
  if not public.consume_bucket('time', v_uid::text, 240, 3600) then
    return public.refuse('rate_limited', 'That is a lot at once. Try again later.');
  end if;

  for v_entry in select value from jsonb_array_elements(p_entries) loop
    continue when jsonb_typeof(v_entry) <> 'object' or not coalesce(v_entry ->> 'day' ~ '^\d{4}-\d\d-\d\d$', false)
      or not coalesce(v_entry ->> 'kind' in ('reading', 'writing'), false) or not coalesce(v_entry ->> 'seconds' ~ '^\d{1,5}$', false);
    begin
      v_day := (v_entry ->> 'day')::date;
    exception when others then continue;
    end;
    -- A phone that was offline has some days to catch up on. Tomorrow has begun in the east.
    continue when v_day > current_date + 1 or v_day < current_date - 30;
    v_seconds := least((v_entry ->> 'seconds')::integer, 14400);

    v_essay := null;
    if v_entry ->> 'kind' = 'reading' then
      -- Going over one's own is writing, and that is counted where it is done.
      select id into v_essay from public.essays
      where id::text = v_entry ->> 'essay' and is_public and user_id <> v_uid;
      continue when v_essay is null;
      insert into public.essay_reads as r (user_id, essay_id, year, seconds, finished)
      values (v_uid, v_essay, extract(year from v_day)::integer, v_seconds, coalesce(v_entry -> 'finished' = 'true'::jsonb, false))
      on conflict (user_id, essay_id, year) do update
        set seconds = least(r.seconds + excluded.seconds, 1000000), finished = r.finished or excluded.finished, read_at = now();
    end if;
    continue when v_seconds = 0;
    insert into public.time_spent as t (user_id, day, kind, seconds) values (v_uid, v_day, v_entry ->> 'kind', v_seconds)
    on conflict (user_id, day, kind) do update set seconds = least(t.seconds + excluded.seconds, 86400);
  end loop;
  return jsonb_build_object('ok', true, 'counted', true);
end;
$$;

-- With p_forget, what was counted so far goes as well.
create function public.set_time_counting(p_on boolean, p_forget boolean default false)
returns jsonb language plpgsql volatile security definer set search_path = public as $$
declare
  v_uid uuid := auth.uid();
begin
  if v_uid is null then return public.refuse('unauthenticated', 'Your session expired. Sign in again.'); end if;
  if p_on then delete from public.time_off where user_id = v_uid;
  else insert into public.time_off (user_id) values (v_uid) on conflict do nothing;
  end if;
  if p_forget then
    delete from public.time_spent where user_id = v_uid;
    delete from public.essay_reads where user_id = v_uid;
  end if;
  return jsonb_build_object('ok', true, 'countsTime', coalesce(p_on, false));
end;
$$;

select pg_temp.amend('public.my_social()', '''hasRecoveryCode'',', '''countsTime'', not exists (select 1 from public.time_off where user_id = auth.uid()),
    ''hasRecoveryCode'',');

-- ============================================================
-- 2. A year
-- ============================================================
create function public.known_zone(p_zone text)
returns text language plpgsql stable set search_path = public as $$
begin
  perform now() at time zone coalesce(p_zone, 'UTC');
  return coalesce(p_zone, 'UTC');
exception when others then
  return 'UTC';
end;
$$;

create function public.year_book(l public.reading_logs)
returns jsonb language sql immutable set search_path = public as $$
  select jsonb_build_object('bookId', l.book_id, 'title', l.title, 'bookAuthor', l.author, 'coverUrl', l.cover_url,
    'rating', l.rating, 'liked', coalesce(l.liked, false), 'pageCount', l.page_count, 'endDate', l.end_date);
$$;

create function public.year_person(p_user uuid)
returns jsonb language sql stable set search_path = public as $$
  select jsonb_build_object('userId', user_id, 'username', username, 'avatarUrl', avatar_url, 'avatarSeed', avatar_seed)
  from public.usernames where user_id = p_user;
$$;

-- Everything there is to say about one reader's year, or with no year about all of them. p_own adds what
-- only they are told. Not to be called from outside: the two functions after it are.
create function public.year_of(p_user uuid, p_year integer, p_zone text, p_own boolean)
returns jsonb language sql stable set search_path = public as $$
  with span as (
    select coalesce(make_date(p_year, 1, 1), date '0001-01-01') as a, coalesce(make_date(p_year, 12, 31), date '9999-12-31') as b
  ),
  done as (
    select l.*, l.end_date::date as day from public.reading_logs l, span
    where l.user_id = p_user and l.end_date is not null and l.end_date::date between span.a and span.b
  ),
  written as (
    select e.*, public.like_count('essay', e.id) as likes, public.comment_count('essay', e.id) as talk from public.essays e, span
    where e.user_id = p_user and e.is_public and (e.published_at at time zone p_zone)::date between span.a and span.b
  ),
  -- What was opened here, and before anybody counted, what they liked or had something to say about.
  met as (
    select r.essay_id, sum(r.seconds) as seconds, bool_or(r.finished) as finished from public.essay_reads r
    where r.user_id = p_user and (p_year is null or r.year = p_year) group by 1
  ),
  known as (
    select k.essay_id from public.likes k, span where k.user_id = p_user and k.essay_id is not null and (k.created_at at time zone p_zone)::date between span.a and span.b
    union
    select c.essay_id from public.comments c, span where c.user_id = p_user and c.essay_id is not null and c.deleted_at is null and (c.created_at at time zone p_zone)::date between span.a and span.b
  ),
  read as (
    select e.id, e.user_id, e.tags, e.word_count, m.seconds
    from public.essays e left join met m on m.essay_id = e.id
    where e.is_public and e.user_id <> p_user and not public.blocked_between(p_user, e.user_id)
      -- Opened and closed again is not read.
      and (m.finished or m.seconds >= 20 or e.id in (select essay_id from known))
  ),
  counted as (
    select t.* from public.time_spent t, span where t.user_id = p_user and t.day between span.a and span.b
  ),
  -- When they did something. Entries brought in from elsewhere have a day and no hour, and do not count.
  moments as (
    select distinct m.at at time zone p_zone as at from (
      select created_at as at from public.reading_logs where user_id = p_user and created_at <> date_trunc('day', created_at, 'UTC')
      union all select created_at from public.essays where user_id = p_user
      union all select v.saved_at from public.essay_versions v join public.essays e on e.id = v.essay_id where e.user_id = p_user
      union all select created_at from public.comments where user_id = p_user and deleted_at is null
      union all select created_at from public.likes where user_id = p_user
      union all select created_at from public.bookmarks where user_id = p_user
      union all select created_at from public.lists where user_id = p_user
      union all select created_at from public.follows where follower_id = p_user
      union all select created_at from public.chat_messages where user_id = p_user and kind = 'text' and deleted_at is null
    ) m, span
    where (m.at at time zone p_zone)::date between span.a and span.b
  ),
  days as (
    select day, sum(n)::integer as n from (
      select at::date as day, count(*) as n from moments group by 1
      union all select day, count(*) from done group by 1
      union all select day, count(distinct kind) from counted where seconds >= 60 group by 1
    ) d group by 1
  ),
  runs as (
    select min(day) as a, max(day) as b, count(*)::integer as n from (select day, day - (row_number() over (order by day))::integer as run from days) d group by run
  ),
  authors as (
    select l.author, count(*)::integer as n, max(l.end_date) as last,
      (array_agg(public.year_book(l) order by coalesce(l.rating, 0) desc, l.end_date desc, l.id))[1:4] as books
    from public.reading_logs l where l.id in (select id from done) and coalesce(btrim(l.author), '') <> '' group by l.author
  ),
  back as (
    select k.user_id from public.likes k, span where (k.created_at at time zone p_zone)::date between span.a and span.b and k.user_id <> p_user
      and (k.essay_id in (select id from public.essays where user_id = p_user) or k.log_id in (select id from public.reading_logs where user_id = p_user))
    union all
    select c.user_id from public.comments c, span where (c.created_at at time zone p_zone)::date between span.a and span.b and c.user_id <> p_user and c.deleted_at is null
      and (c.essay_id in (select id from public.essays where user_id = p_user) or c.log_id in (select id from public.reading_logs where user_id = p_user))
  )
  select jsonb_build_object(
    'year', p_year,
    'reader', public.year_person(p_user),
    'years', (select coalesce(jsonb_agg(y order by y desc), '[]'::jsonb) from (
      select extract(year from end_date::date)::integer as y from public.reading_logs where user_id = p_user and end_date is not null
      union select extract(year from published_at at time zone p_zone)::integer from public.essays where user_id = p_user and is_public and published_at is not null
      union select extract(year from day)::integer from public.time_spent where user_id = p_user) ys where y is not null),
    'books', jsonb_build_object(
      'finished', (select count(*) from done),
      'pages', (select coalesce(sum(page_count), 0) from done),
      'reviews', (select count(*) from done where coalesce(btrim(review), '') <> ''),
      'liked', (select count(*) from done where liked),
      'rereads', (select count(*) from done where reread),
      'authors', (select count(*) from authors),
      'averageRating', (select round(avg(rating)::numeric, 2) from done),
      'ratings', (select jsonb_agg((select count(*) from done where rating = s * 0.5) order by s) from generate_series(1, 10) s),
      'months', (select jsonb_agg((select count(*) from done where extract(month from day) = m) order by m) from generate_series(1, 12) m),
      'goal', (select (goals ->> p_year::text)::integer from public.usernames where user_id = p_user),
      'before', case when p_year is not null then (select count(*) from public.reading_logs where user_id = p_user and end_date is not null and extract(year from end_date::date) = p_year - 1) end,
      'topAuthors', (select coalesce(jsonb_agg(jsonb_build_object('author', author, 'books', n, 'covers', to_jsonb(books)) order by n desc, last desc, author), '[]'::jsonb)
        from (select * from authors order by n desc, last desc, author limit 5) a),
      'best', (select coalesce(jsonb_agg(public.year_book(d.l) order by d.place), '[]'::jsonb) from (
        select l, row_number() over (order by l.rating desc nulls last, coalesce(l.liked, false) desc, length(coalesce(l.review, '')) > 0 desc, l.end_date desc, l.id) as place
        from public.reading_logs l where l.id in (select id from done where rating is not null or liked) ) d where place <= 5),
      'all', (select coalesce(jsonb_agg(public.year_book(d.l) order by d.place), '[]'::jsonb) from (
        select l, row_number() over (order by l.end_date desc, l.created_at desc, l.id) as place from public.reading_logs l where l.id in (select id from done)) d where place <= 60),
      'first', (select public.year_book(l) from public.reading_logs l where l.id = (select id from done order by day, created_at, id limit 1)),
      'longest', (select public.year_book(l) from public.reading_logs l where l.id = (select id from done where page_count > 0 order by page_count desc, day, id limit 1)),
      'shortest', (select public.year_book(l) from public.reading_logs l where l.id = (select id from done where page_count > 0 order by page_count, day, id limit 1)),
      'quickest', (select public.year_book(l) || jsonb_build_object('days', l.end_date::date - l.start_date::date + 1) from public.reading_logs l where l.id = (
        select id from done where start_date is not null and day > start_date::date and page_count >= 60 order by (day - start_date::date + 1)::numeric / page_count, id limit 1))),
    'essays', jsonb_build_object(
      'published', (select count(*) from written),
      'words', (select coalesce(sum(word_count), 0) from written),
      'likes', (select coalesce(sum(likes), 0) from written),
      'comments', (select coalesce(sum(talk), 0) from written),
      -- How many, and never who.
      'readers', (select count(distinct r.user_id) from public.essay_reads r join public.essays e on e.id = r.essay_id
        where e.user_id = p_user and (p_year is null or r.year = p_year) and (r.seconds >= 20 or r.finished)),
      'readFor', (select coalesce(round(sum(r.seconds) / 60.0), 0) from public.essay_reads r join public.essays e on e.id = r.essay_id
        where e.user_id = p_user and (p_year is null or r.year = p_year)),
      'tags', (select coalesce(jsonb_agg(tag order by n desc, tag), '[]'::jsonb) from (select tag, count(*) as n from written, unnest(tags) tag group by tag order by n desc, tag limit 5) t),
      'longest', (select jsonb_build_object('id', id, 'title', title, 'slug', slug, 'wordCount', word_count) from written order by word_count desc, published_at limit 1),
      'loved', (select jsonb_build_object('id', id, 'title', title, 'slug', slug, 'wordCount', word_count, 'likeCount', likes, 'commentCount', talk, 'cover', cover)
        from written where likes + talk > 0 order by likes * 2 + talk desc, published_at desc limit 1)),
    'reading', jsonb_build_object(
      'essays', (select count(*) from read),
      'words', (select coalesce(sum(word_count), 0) from read),
      'writers', (select count(distinct user_id) from read),
      'writer', (select public.year_person(user_id) || jsonb_build_object('essays', n) from (select user_id, count(*) as n, coalesce(sum(seconds), 0) as s from read group by 1 order by n desc, s desc, user_id limit 1) w),
      'tags', (select coalesce(jsonb_agg(tag order by n desc, tag), '[]'::jsonb) from (select tag, count(*) as n from read, unnest(tags) tag group by tag order by n desc, tag limit 5) t)),
    -- In minutes. A page takes about 1.4 of them, and a book that does not say has 250 pages.
    'time', jsonb_build_object(
      'books', (select coalesce(round(sum(coalesce(page_count, 250)) * 1.4), 0) from done),
      -- From before it was counted there is only how long they are.
      'essays', (select coalesce(round(sum(seconds) / 60.0), 0) from counted where kind = 'reading')
        + (select coalesce(round(sum(word_count) / 220.0), 0) from read where seconds is null),
      'writing', (select coalesce(round(sum(seconds) / 60.0), 0) from counted where kind = 'writing'),
      'since', (select min(day) from public.time_spent where user_id = p_user)),
    'days', jsonb_build_object(
      'active', (select count(*) from days),
      'streak', (select jsonb_build_object('days', n, 'from', a, 'to', b) from runs order by n desc, b desc limit 1),
      'busiest', (select jsonb_build_object('day', day, 'things', n) from days order by n desc, day desc limit 1),
      'calendar', case when p_year is not null then (select coalesce(jsonb_object_agg(day::text, n), '{}'::jsonb) from days) end,
      'hours', (select jsonb_agg((select count(*) from moments where extract(hour from at) = h) order by h) from generate_series(0, 23) h),
      'weekdays', (select jsonb_agg((select coalesce(sum(n), 0) from days where extract(isodow from day) = w) order by w) from generate_series(1, 7) w)),
    'people', jsonb_build_object(
      'likesGiven', (select count(*) from public.likes k, span where k.user_id = p_user and (k.created_at at time zone p_zone)::date between span.a and span.b),
      'comments', (select count(*) from public.comments c, span where c.user_id = p_user and c.deleted_at is null and (c.created_at at time zone p_zone)::date between span.a and span.b),
      'heard', (select count(*) from back),
      'followers', (select count(*) from public.follows f, span where f.followee_id = p_user and (f.created_at at time zone p_zone)::date between span.a and span.b),
      'following', (select count(*) from public.follows f, span where f.follower_id = p_user and (f.created_at at time zone p_zone)::date between span.a and span.b))
      || case when p_own then jsonb_build_object(
        'messages', (select count(*) from public.chat_messages m, span where m.user_id = p_user and m.kind = 'text' and m.deleted_at is null and (m.created_at at time zone p_zone)::date between span.a and span.b),
        -- Whoever likes something is known to the one who made it and to nobody else.
        'closest', (select public.year_person(b.user_id) || jsonb_build_object('times', b.n) from (
          select user_id, count(*) as n from back where not public.blocked_between(p_user, user_id) group by 1 order by n desc, user_id limit 1) b
          where exists (select 1 from public.usernames u where u.user_id = b.user_id)))
      else '{}'::jsonb end);
$$;

create function public.my_year(p_year integer default null, p_zone text default 'UTC')
returns jsonb language sql stable security definer set search_path = public as $$
  select case when auth.uid() is null or p_year not between 1900 and 2200 then null else
    public.year_of(auth.uid(), p_year, public.known_zone(p_zone), true)
      || jsonb_build_object('shared', exists (select 1 from public.shared_years where user_id = auth.uid() and year = p_year)) end;
$$;

-- Null when there is no such reader, or when they have not made a link to it.
create function public.shared_year(p_username text, p_year integer)
returns jsonb language sql stable security definer set search_path = public as $$
  select public.year_of(s.user_id, s.year, s.zone, false) || jsonb_build_object('shared', true)
  from public.shared_years s where s.user_id = public.username_to_uuid(p_username) and s.year = p_year;
$$;

-- Whoever the reader follows and has put that year out, the latest first.
create function public.years_around(p_year integer)
returns jsonb language sql stable security definer set search_path = public as $$
  select coalesce(jsonb_agg(public.year_person(user_id) order by created_at desc, user_id), '[]'::jsonb) from (
    select s.user_id, s.created_at from public.shared_years s join public.follows f on f.followee_id = s.user_id and f.follower_id = auth.uid()
    where s.year = p_year and not public.blocked_between(s.user_id, auth.uid())
    order by s.created_at desc, s.user_id limit 30) recent;
$$;

create function public.share_year(p_year integer, p_on boolean, p_zone text default 'UTC')
returns jsonb language plpgsql volatile security definer set search_path = public as $$
declare
  v_uid uuid := auth.uid();
begin
  if v_uid is null then return public.refuse('unauthenticated', 'Your session expired. Sign in again.'); end if;
  if p_year is null or p_year < 1900 or p_year > extract(year from current_date + 1) then
    return public.refuse('validation', 'That year cannot be shared.', 'year');
  end if;
  if p_on then
    insert into public.shared_years (user_id, year, zone) values (v_uid, p_year, public.known_zone(p_zone))
    on conflict (user_id, year) do update set zone = excluded.zone;
  else
    delete from public.shared_years where user_id = v_uid and year = p_year;
  end if;
  return jsonb_build_object('ok', true, 'shared', coalesce(p_on, false));
end;
$$;

-- ============================================================
-- 3. Where it also shows
-- ============================================================
select pg_temp.amend('public.api_call(text, jsonb)', '''my_stats''];', '''my_stats'', ''my_year''];');
select pg_temp.amend('public.api_call(text, jsonb)', '''save_profile''];', '''save_profile'', ''share_year''];');
select pg_temp.amend('public.is_reserved_username(text)', '''staff'', ''status'',', '''staff'', ''stats'', ''status'',');
select pg_temp.amend('public.is_reserved_username(text)', '''write'', ''www''', '''write'', ''www'', ''year''');

alter function public.export_own_data() rename to export_own_data_written;
create function public.export_own_data()
returns jsonb language sql security definer set search_path = public as $$
  select public.export_own_data_written() || jsonb_build_object(
    'time', (select coalesce(jsonb_agg(jsonb_build_object('day', day, 'kind', kind, 'seconds', seconds) order by day, kind), '[]'::jsonb) from public.time_spent where user_id = auth.uid()),
    'read', (select coalesce(jsonb_agg(jsonb_build_object('title', e.title, 'author', u.username, 'slug', e.slug, 'year', r.year, 'seconds', r.seconds, 'finished', r.finished) order by r.read_at), '[]'::jsonb)
      from public.essay_reads r join public.essays e on e.id = r.essay_id and e.is_public join public.usernames u on u.user_id = e.user_id where r.user_id = auth.uid()));
$$;

-- News from nobody but the year itself, so the reader stands in for who did it. An app that does not know
-- the kind leaves it out.
alter table public.notifications drop constraint notifications_kind_check;
alter table public.notifications add constraint notifications_kind_check check (kind in ('follow', 'like', 'comment', 'reply', 'publish', 'mention', 'cite', 'year'));
alter table public.notifications add column year integer;
alter table public.notifications add constraint notifications_year_check check ((kind = 'year') = (year is not null));
create unique index notifications_year_key on public.notifications (user_id, year) where kind = 'year';
select pg_temp.amend('public.list_notifications(integer, text, boolean)', 'coalesce(e.title, l.title) as title', 'coalesce(e.title, l.title, n.year::text) as title');
select pg_temp.amend('public.list_notifications(integer, text, boolean)', 'not in (''mention'', ''cite'')', 'not in (''mention'', ''cite'', ''year'')');

-- Asked by a device whose calendar says that it is January. Says it once, and only if there is something to see.
create function public.year_is_here(p_year integer)
returns jsonb language plpgsql volatile security definer set search_path = public as $$
declare
  v_uid uuid := auth.uid();
  v_new boolean := false;
begin
  if v_uid is null then return public.refuse('unauthenticated', 'Your session expired. Sign in again.'); end if;
  -- It is January already in the east, and still for a while in the west.
  if p_year is distinct from extract(year from now() + interval '14 hours')::integer - 1 or now() > make_date(p_year + 1, 1, 9) then
    return jsonb_build_object('ok', true, 'told', false);
  end if;
  if exists (select 1 from public.reading_logs where user_id = v_uid and extract(year from end_date::date) = p_year)
    or exists (select 1 from public.essays where user_id = v_uid and is_public and extract(year from published_at) = p_year)
    or exists (select 1 from public.essay_reads where user_id = v_uid and year = p_year)
    or exists (select 1 from public.time_spent where user_id = v_uid and day between make_date(p_year, 1, 1) and make_date(p_year, 12, 31)) then
    insert into public.notifications (user_id, actor_id, kind, year) values (v_uid, v_uid, 'year', p_year) on conflict do nothing;
    v_new := found;
  end if;
  return jsonb_build_object('ok', true, 'told', v_new);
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
    select p.oid::regprocedure as sig, p.proname as name from pg_proc p where p.pronamespace = 'public'::regnamespace and p.prokind = 'f'
  loop
    if fn.name in ('known_zone', 'year_book', 'year_person', 'year_of', 'export_own_data_written') then
      execute format('revoke all on function %s from public, anon, authenticated', fn.sig);
    elsif fn.name in ('note_time', 'set_time_counting', 'my_year', 'years_around', 'share_year', 'year_is_here', 'export_own_data') then
      execute format('revoke all on function %s from public, anon', fn.sig);
      execute format('grant execute on function %s to authenticated', fn.sig);
    elsif fn.name = 'shared_year' then
      execute format('revoke all on function %s from public', fn.sig);
      execute format('grant execute on function %s to anon, authenticated', fn.sig);
    end if;
  end loop;
end;
$$;

commit;
