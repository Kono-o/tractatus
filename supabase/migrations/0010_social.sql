-- 0010_social — ADDITIVE. Readers can find, follow and answer each other, and get back into an
-- account whose password they lost.
--
-- None of the new tables is reachable through the table API: RLS is on with no policies and the
-- grants are revoked. Every read and write goes through a function here that decides what the
-- caller may see. "log" means a reading log, "essay" a public essay.

begin;

-- ============================================================
-- 1. Tables
-- ============================================================
alter table public.usernames
  add column if not exists bio text not null default '',
  add column if not exists link text,
  add column if not exists favorites jsonb not null default '[]'::jsonb;

alter table public.usernames
  add constraint usernames_bio_length check (length(bio) <= 300),
  add constraint usernames_link_format check (link is null or (length(link) <= 200 and link ~ '^https://[^[:space:]/@]+(/[^[:space:]]*)?$'));

create table public.follows (
  follower_id uuid not null references auth.users (id) on delete cascade,
  followee_id uuid not null references auth.users (id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (follower_id, followee_id),
  check (follower_id <> followee_id)
);
create index follows_followee_idx on public.follows (followee_id, created_at desc);

create table public.blocks (
  blocker_id uuid not null references auth.users (id) on delete cascade,
  blocked_id uuid not null references auth.users (id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (blocker_id, blocked_id),
  check (blocker_id <> blocked_id)
);
create index blocks_blocked_idx on public.blocks (blocked_id);

create table public.likes (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  essay_id uuid references public.essays (id) on delete cascade,
  log_id uuid references public.reading_logs (id) on delete cascade,
  created_at timestamptz not null default now(),
  check (num_nonnulls(essay_id, log_id) = 1)
);
create unique index likes_essay_key on public.likes (essay_id, user_id) where essay_id is not null;
create unique index likes_log_key on public.likes (log_id, user_id) where log_id is not null;
create index likes_user_idx on public.likes (user_id);

create table public.comments (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  essay_id uuid references public.essays (id) on delete cascade,
  log_id uuid references public.reading_logs (id) on delete cascade,
  -- When a whole account goes, answers to it by other people stay and stand on their own.
  parent_id uuid references public.comments (id) on delete set null,
  body text not null check (length(body) between 1 and 2000),
  -- Set instead of deleting the row when somebody has replied, so their words keep a place.
  deleted_at timestamptz,
  created_at timestamptz not null default now(),
  check (num_nonnulls(essay_id, log_id) = 1)
);
create index comments_essay_idx on public.comments (essay_id, created_at) where essay_id is not null;
create index comments_log_idx on public.comments (log_id, created_at) where log_id is not null;
create index comments_parent_idx on public.comments (parent_id) where parent_id is not null;
create index comments_user_idx on public.comments (user_id);

create table public.notifications (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  actor_id uuid not null references auth.users (id) on delete cascade,
  kind text not null check (kind in ('follow', 'like', 'comment', 'reply', 'publish')),
  essay_id uuid references public.essays (id) on delete cascade,
  log_id uuid references public.reading_logs (id) on delete cascade,
  comment_id uuid references public.comments (id) on delete cascade,
  created_at timestamptz not null default now(),
  read_at timestamptz
);
create index notifications_user_idx on public.notifications (user_id, created_at desc, id desc);
create index notifications_unread_idx on public.notifications (user_id) where read_at is null;
create index notifications_actor_idx on public.notifications (actor_id);
create index notifications_essay_idx on public.notifications (essay_id) where essay_id is not null;
create index notifications_log_idx on public.notifications (log_id) where log_id is not null;
create index notifications_comment_idx on public.notifications (comment_id) where comment_id is not null;
-- Liking, unliking and liking again is one piece of news.
create unique index notifications_once_key on public.notifications
  (user_id, actor_id, kind, coalesce(essay_id, log_id, '00000000-0000-0000-0000-000000000000'::uuid))
  where kind in ('follow', 'like', 'publish');

-- Reviewed by a person, in the dashboard: select * from public.open_reports;
create table public.reports (
  id uuid primary key default gen_random_uuid(),
  reporter_id uuid references auth.users (id) on delete set null,
  target_kind text not null check (target_kind in ('profile', 'essay', 'log', 'comment')),
  target_id uuid not null,
  reason text not null check (reason in ('spam', 'harassment', 'hate', 'sexual', 'illegal', 'copyright', 'other')),
  note text not null default '' check (length(note) <= 1000),
  -- What was reported may be edited or deleted before anyone looks.
  snapshot text not null default '',
  author_id uuid,
  created_at timestamptz not null default now(),
  resolved_at timestamptz,
  unique (reporter_id, target_kind, target_id)
);

create table public.recovery_codes (
  user_id uuid primary key references auth.users (id) on delete cascade,
  code_hash bytea not null,
  created_at timestamptz not null default now()
);

do $$
declare
  t text;
begin
  foreach t in array array['follows', 'blocks', 'likes', 'comments', 'notifications', 'reports', 'recovery_codes'] loop
    execute format('alter table public.%I enable row level security', t);
    execute format('revoke all on table public.%I from anon, authenticated', t);
  end loop;
end;
$$;

create view public.open_reports with (security_invoker = true) as
  select r.created_at, r.target_kind, r.reason, r.note, r.snapshot,
         a.username as author, p.username as reporter, r.target_id, r.id
  from public.reports r
  left join public.usernames a on a.user_id = r.author_id
  left join public.usernames p on p.user_id = r.reporter_id
  where r.resolved_at is null
  order by r.created_at;
revoke all on public.open_reports from anon, authenticated;

-- ============================================================
-- 2. Internals (no API role may call these)
-- ============================================================
create or replace function public.refuse(p_error text, p_message text, p_field text default null)
returns jsonb language sql immutable set search_path = public as $$
  select jsonb_strip_nulls(jsonb_build_object('ok', false, 'error', p_error, 'message', p_message, 'field', p_field));
$$;

create or replace function public.person_json(p_id uuid)
returns jsonb language sql stable security definer set search_path = public as $$
  select jsonb_build_object('userId', user_id, 'username', username, 'avatarSeed', avatar_seed, 'avatarUrl', avatar_url)
  from public.usernames where user_id = p_id;
$$;

create or replace function public.blocked_between(a uuid, b uuid)
returns boolean language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.blocks
    where (blocker_id = a and blocked_id = b) or (blocker_id = b and blocked_id = a));
$$;

-- Whose essay or log this is, or null when the public cannot see it.
create or replace function public.target_owner(p_kind text, p_id uuid)
returns uuid language sql stable security definer set search_path = public as $$
  select user_id from public.essays where p_kind = 'essay' and id = p_id and is_public
  union all
  select user_id from public.reading_logs where p_kind = 'log' and id = p_id;
$$;

create or replace function public.notify(
  p_user uuid, p_actor uuid, p_kind text,
  p_essay uuid default null, p_log uuid default null, p_comment uuid default null
)
returns void language sql security definer set search_path = public as $$
  insert into public.notifications (user_id, actor_id, kind, essay_id, log_id, comment_id)
  select p_user, p_actor, p_kind, p_essay, p_log, p_comment
  where p_user is distinct from p_actor and not public.blocked_between(p_user, p_actor)
  on conflict do nothing;
$$;

-- Followers hear about an essay the first time it is published, not each time it is toggled.
create or replace function public.notify_followers()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  if new.is_public and (tg_op = 'INSERT' or not old.is_public) then
    insert into public.notifications (user_id, actor_id, kind, essay_id)
    select f.follower_id, new.user_id, 'publish', new.id
    from public.follows f where f.followee_id = new.user_id
    on conflict do nothing;
  end if;
  return null;
end;
$$;
create trigger essays_notify_followers after insert or update of is_public on public.essays
  for each row execute function public.notify_followers();

-- ============================================================
-- 3. Counts and cards
-- ============================================================
create or replace function public.like_count(p_kind text, p_id uuid)
returns integer language sql stable security definer set search_path = public as $$
  select case when p_kind = 'essay' then (select count(*) from public.likes where essay_id = p_id)
              else (select count(*) from public.likes where log_id = p_id) end::integer;
$$;

create or replace function public.comment_count(p_kind text, p_id uuid)
returns integer language sql stable security definer set search_path = public as $$
  select case when p_kind = 'essay' then (select count(*) from public.comments where essay_id = p_id and deleted_at is null)
              else (select count(*) from public.comments where log_id = p_id and deleted_at is null) end::integer;
$$;

-- One implementation behind the public feed and the following feed. Counts are taken after the
-- page is cut, so they cost one lookup per row shown.
create or replace function public.feed_core(p_limit integer, p_cursor text, p_kind text, p_reader uuid)
returns jsonb
language plpgsql
stable
security definer
set search_path = public
as $$
declare
  v_limit integer := public.clamp_limit(p_limit, 30, 60);
  v_kind text := lower(btrim(coalesce(p_kind, 'all')));
  v_ts timestamptz;
  v_id uuid;
  v_items jsonb;
  v_tail_id uuid;
  v_tail_ts timestamptz;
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
  page as (
    select * from recent order by sor desc, id desc limit v_limit
  ),
  filled as (
    select p.sor, p.id, jsonb_build_object(
        'kind', 'essay', 'id', e.id, 'slug', e.slug, 'title', e.title, 'excerpt', e.excerpt,
        'lead', public.essay_lead(e.content), 'wordCount', e.word_count, 'publishedAt', p.sor,
        'updatedAt', e.updated_at, 'isPublic', true, 'rev', e.rev,
        'author', public.person_json(e.user_id),
        'likeCount', public.like_count('essay', e.id), 'commentCount', public.comment_count('essay', e.id)) as data
    from page p join public.essays e on p.kind = 'essay' and e.id = p.id
    union all
    select p.sor, p.id, jsonb_build_object(
        'kind', 'log', 'id', l.id, 'bookId', public.normalize_book_id(l.book_id), 'title', l.title,
        'bookAuthor', l.author, 'coverUrl', l.cover_url, 'rating', l.rating, 'liked', l.liked,
        'reread', l.reread, 'review', left(coalesce(l.review, ''), 600),
        'startDate', l.start_date, 'endDate', l.end_date, 'createdAt', l.created_at,
        'author', public.person_json(l.user_id),
        'likeCount', public.like_count('log', l.id), 'commentCount', public.comment_count('log', l.id))
    from page p join public.reading_logs l on p.kind = 'log' and l.id = p.id
  )
  -- An account without a name yet has nowhere to link to. Its rows still move the cursor.
  select
    coalesce(jsonb_agg(data order by sor desc, id desc) filter (where data -> 'author' <> 'null'::jsonb), '[]'::jsonb),
    (array_agg(id order by sor, id))[1],
    (array_agg(sor order by sor, id))[1],
    count(*)
  into v_items, v_tail_id, v_tail_ts, v_limit
  from filled;

  return jsonb_build_object(
    'items', v_items,
    'nextCursor', public.encode_cursor(v_tail_ts, v_tail_id),
    'hasMore', v_limit = public.clamp_limit(p_limit, 30, 60)
  );
end;
$$;

create or replace function public.feed_page(p_limit integer default 30, p_cursor text default null, p_kind text default 'all')
returns jsonb language sql stable security definer set search_path = public as $$
  select public.feed_core(p_limit, p_cursor, p_kind, null);
$$;

create or replace function public.following_feed(p_limit integer default 30, p_cursor text default null, p_kind text default 'all')
returns jsonb language plpgsql stable security definer set search_path = public as $$
begin
  if auth.uid() is null then raise exception 'Not authenticated'; end if;
  return public.feed_core(p_limit, p_cursor, p_kind, auth.uid());
end;
$$;

-- The two author lists, unchanged except for the counts.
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
        'publishedAt', published_at, 'createdAt', created_at, 'updatedAt', updated_at,
        'likeCount', public.like_count('essay', id), 'commentCount', public.comment_count('essay', id)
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
        'createdAt', created_at, 'updatedAt', updated_at,
        'likeCount', public.like_count('log', id), 'commentCount', public.comment_count('log', id)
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

-- ============================================================
-- 4. Follow, block, like
-- ============================================================
create or replace function public.set_follow(p_username text, p_on boolean)
returns jsonb language plpgsql security definer set search_path = public as $$
declare
  v_uid uuid := auth.uid();
  v_them uuid := public.username_to_uuid(p_username);
begin
  if v_uid is null then return public.refuse('unauthenticated', 'Your session expired. Sign in again.'); end if;
  if v_them is null then return public.refuse('not_found', 'That reader is no longer here.'); end if;
  if v_them = v_uid then return public.refuse('validation', 'You cannot follow yourself.'); end if;
  if not public.consume_bucket('follow', v_uid::text, 120, 3600) then
    return public.refuse('rate_limited', 'That is a lot of following. Take a break and try again later.');
  end if;

  if coalesce(p_on, false) then
    if public.blocked_between(v_uid, v_them) then return public.refuse('validation', 'You cannot follow this reader.'); end if;
    insert into public.follows (follower_id, followee_id) values (v_uid, v_them) on conflict do nothing;
    if found then perform public.notify(v_them, v_uid, 'follow'); end if;
  else
    delete from public.follows where follower_id = v_uid and followee_id = v_them;
    delete from public.notifications where user_id = v_them and actor_id = v_uid and kind = 'follow' and read_at is null;
  end if;
  return jsonb_build_object('ok', true, 'userId', v_them, 'following', coalesce(p_on, false),
    'followerCount', (select count(*) from public.follows where followee_id = v_them));
end;
$$;

-- A block works in both directions: neither can follow, like, comment on or be told about the other.
create or replace function public.set_block(p_username text, p_on boolean)
returns jsonb language plpgsql security definer set search_path = public as $$
declare
  v_uid uuid := auth.uid();
  v_them uuid := public.username_to_uuid(p_username);
begin
  if v_uid is null then return public.refuse('unauthenticated', 'Your session expired. Sign in again.'); end if;
  if v_them is null then return public.refuse('not_found', 'That reader is no longer here.'); end if;
  if v_them = v_uid then return public.refuse('validation', 'You cannot block yourself.'); end if;
  if not public.consume_bucket('block', v_uid::text, 60, 3600) then
    return public.refuse('rate_limited', 'Too many changes. Try again later.');
  end if;

  if coalesce(p_on, false) then
    insert into public.blocks (blocker_id, blocked_id) values (v_uid, v_them) on conflict do nothing;
    delete from public.follows
      where (follower_id = v_uid and followee_id = v_them) or (follower_id = v_them and followee_id = v_uid);
    delete from public.notifications
      where (user_id = v_uid and actor_id = v_them) or (user_id = v_them and actor_id = v_uid);
  else
    delete from public.blocks where blocker_id = v_uid and blocked_id = v_them;
  end if;
  return jsonb_build_object('ok', true, 'userId', v_them, 'blocked', coalesce(p_on, false));
end;
$$;

create or replace function public.my_blocks()
returns jsonb language sql stable security definer set search_path = public as $$
  select coalesce(jsonb_agg(public.person_json(b.blocked_id) order by b.created_at desc), '[]'::jsonb)
  from public.blocks b join public.usernames u on u.user_id = b.blocked_id
  where b.blocker_id = auth.uid();
$$;

create or replace function public.set_like(p_kind text, p_id uuid, p_on boolean)
returns jsonb language plpgsql security definer set search_path = public as $$
declare
  v_uid uuid := auth.uid();
  v_owner uuid := public.target_owner(p_kind, p_id);
  v_essay uuid := case when p_kind = 'essay' then p_id end;
  v_log uuid := case when p_kind = 'log' then p_id end;
begin
  if v_uid is null then return public.refuse('unauthenticated', 'Your session expired. Sign in again.'); end if;
  if v_owner is null then return public.refuse('not_found', 'This is no longer here.'); end if;
  if not public.consume_bucket('like', v_uid::text, 300, 3600) then
    return public.refuse('rate_limited', 'Too many likes at once. Try again later.');
  end if;

  if coalesce(p_on, false) then
    if public.blocked_between(v_uid, v_owner) then return public.refuse('validation', 'You cannot like this.'); end if;
    insert into public.likes (user_id, essay_id, log_id) values (v_uid, v_essay, v_log) on conflict do nothing;
    if found then perform public.notify(v_owner, v_uid, 'like', v_essay, v_log); end if;
  else
    delete from public.likes where user_id = v_uid and (essay_id = v_essay or log_id = v_log);
    delete from public.notifications where user_id = v_owner and actor_id = v_uid and kind = 'like'
      and (essay_id = v_essay or log_id = v_log) and read_at is null;
  end if;
  return jsonb_build_object('ok', true, 'liked', coalesce(p_on, false), 'likeCount', public.like_count(p_kind, p_id));
end;
$$;

-- ============================================================
-- 5. Comments
-- ============================================================
create or replace function public.comment_json(c public.comments)
returns jsonb language sql stable security definer set search_path = public as $$
  select jsonb_build_object('id', c.id, 'parentId', c.parent_id, 'createdAt', c.created_at,
    'body', case when c.deleted_at is null then c.body end,
    'author', case when c.deleted_at is null then public.person_json(c.user_id) end);
$$;

-- Everything under one piece of writing: the numbers, the viewer's own like, and the thread.
create or replace function public.discussion(p_kind text, p_id uuid)
returns jsonb language plpgsql stable security definer set search_path = public as $$
declare
  v_uid uuid := auth.uid();
  v_owner uuid := public.target_owner(p_kind, p_id);
  v_comments jsonb;
begin
  if v_owner is null then return null; end if;

  select coalesce(jsonb_agg(public.comment_json(c) order by c.created_at, c.id), '[]'::jsonb) into v_comments
  from (
    select * from public.comments
    where (essay_id = case when p_kind = 'essay' then p_id end or log_id = case when p_kind = 'log' then p_id end)
      and not exists (select 1 from public.blocks b where b.blocker_id = v_uid and b.blocked_id = comments.user_id)
    order by created_at desc, id desc limit 500
  ) c;

  return jsonb_build_object(
    'likeCount', public.like_count(p_kind, p_id),
    'commentCount', public.comment_count(p_kind, p_id),
    'liked', exists (select 1 from public.likes
      where user_id = v_uid and (essay_id = case when p_kind = 'essay' then p_id end or log_id = case when p_kind = 'log' then p_id end)),
    'canComment', v_uid is null or not public.blocked_between(v_uid, v_owner),
    'comments', v_comments);
end;
$$;

create or replace function public.add_comment(p_kind text, p_id uuid, p_body text, p_parent_id uuid default null)
returns jsonb language plpgsql security definer set search_path = public as $$
declare
  v_uid uuid := auth.uid();
  v_owner uuid := public.target_owner(p_kind, p_id);
  v_essay uuid := case when p_kind = 'essay' then p_id end;
  v_log uuid := case when p_kind = 'log' then p_id end;
  v_body text := btrim(regexp_replace(replace(coalesce(p_body, ''), E'\r', ''), '\n{3,}', E'\n\n', 'g'), E' \n\t');
  v_parent public.comments;
  v_row public.comments;
begin
  if v_uid is null then return public.refuse('unauthenticated', 'Your session expired. Sign in again.'); end if;
  if not exists (select 1 from public.usernames where user_id = v_uid) then
    return public.refuse('validation', 'Choose a username first.');
  end if;
  if v_owner is null then return public.refuse('not_found', 'This is no longer here.'); end if;
  if v_body !~ '\S' then return public.refuse('validation', 'Write something first.', 'body'); end if;
  if length(v_body) > 2000 then return public.refuse('validation', 'Comments can be up to 2,000 characters.', 'body'); end if;
  if public.blocked_between(v_uid, v_owner) then return public.refuse('validation', 'You cannot comment here.'); end if;

  if p_parent_id is not null then
    select * into v_parent from public.comments
    where id = p_parent_id and deleted_at is null and (essay_id = v_essay or log_id = v_log);
    if not found then return public.refuse('not_found', 'The comment you were answering was deleted.'); end if;
    if public.blocked_between(v_uid, v_parent.user_id) then return public.refuse('validation', 'You cannot reply to this reader.'); end if;
  end if;
  if not public.consume_bucket('comment', v_uid::text, 20, 600) then
    return public.refuse('rate_limited', 'You are commenting very fast. Wait a few minutes.');
  end if;

  -- One level of nesting: an answer to an answer joins the same thread.
  insert into public.comments (user_id, essay_id, log_id, parent_id, body)
  values (v_uid, v_essay, v_log, coalesce(v_parent.parent_id, v_parent.id), v_body)
  returning * into v_row;

  if v_parent.id is not null then perform public.notify(v_parent.user_id, v_uid, 'reply', v_essay, v_log, v_row.id); end if;
  -- The author hears once, even when the comment they wrote is the one being answered.
  if v_parent.user_id is distinct from v_owner then
    perform public.notify(v_owner, v_uid, 'comment', v_essay, v_log, v_row.id);
  end if;
  return jsonb_build_object('ok', true, 'comment', public.comment_json(v_row));
end;
$$;

-- The commenter can take their words back; the author can clear their own page.
create or replace function public.delete_comment(p_id uuid)
returns jsonb language plpgsql security definer set search_path = public as $$
declare
  v_uid uuid := auth.uid();
  v_row public.comments;
  v_kept boolean := false;
begin
  if v_uid is null then return public.refuse('unauthenticated', 'Your session expired. Sign in again.'); end if;
  select * into v_row from public.comments where id = p_id and deleted_at is null for update;
  if not found or (v_row.user_id <> v_uid and v_uid is distinct from coalesce(
      (select user_id from public.essays where id = v_row.essay_id),
      (select user_id from public.reading_logs where id = v_row.log_id))) then
    return public.refuse('not_found', 'That comment is already gone.');
  end if;

  if exists (select 1 from public.comments where parent_id = p_id) then
    update public.comments set deleted_at = now(), body = '-' where id = p_id;
    delete from public.notifications where comment_id = p_id;
    v_kept := true;
  else
    delete from public.comments where id = p_id;
    -- The last answer to a removed comment takes the placeholder with it.
    delete from public.comments p where p.id = v_row.parent_id and p.deleted_at is not null
      and not exists (select 1 from public.comments c where c.parent_id = p.id);
  end if;
  return jsonb_build_object('ok', true, 'id', p_id, 'kept', v_kept);
end;
$$;

-- ============================================================
-- 6. Notifications
-- ============================================================
create or replace function public.list_notifications(p_limit integer default 30, p_cursor text default null)
returns jsonb language plpgsql stable security definer set search_path = public as $$
declare
  v_limit integer := public.clamp_limit(p_limit, 30, 60);
  v_ts timestamptz;
  v_id uuid;
  v_items jsonb;
  v_tail_id uuid;
  v_tail_ts timestamptz;
  v_count integer;
begin
  if auth.uid() is null then raise exception 'Not authenticated'; end if;
  select ts, id into v_ts, v_id from public.decode_cursor(p_cursor);

  with page as (
    select n.*, public.person_json(n.actor_id) as actor,
           coalesce(e.title, l.title) as title, e.slug, public.normalize_book_id(l.book_id) as book_id,
           public.person_json(coalesce(e.user_id, l.user_id)) ->> 'username' as owner,
           left(c.body, 200) as body
    from public.notifications n
    left join public.essays e on e.id = n.essay_id
    left join public.reading_logs l on l.id = n.log_id
    left join public.comments c on c.id = n.comment_id
    where n.user_id = auth.uid()
      -- An unpublished essay is news about nothing.
      and (n.essay_id is null or e.is_public)
      and exists (select 1 from public.usernames u where u.user_id = n.actor_id)
      and (v_ts is null or (n.created_at, n.id) < (v_ts, v_id))
    order by n.created_at desc, n.id desc limit v_limit
  )
  select coalesce(jsonb_agg(jsonb_build_object(
      'id', id, 'kind', kind, 'actor', actor, 'title', title, 'slug', slug, 'bookId', book_id,
      'owner', owner, 'body', body, 'createdAt', created_at, 'read', read_at is not null
    ) order by created_at desc, id desc), '[]'::jsonb),
    (array_agg(id order by created_at, id))[1], (array_agg(created_at order by created_at, id))[1], count(*)
  into v_items, v_tail_id, v_tail_ts, v_count
  from page;

  return jsonb_build_object('items', v_items, 'nextCursor', public.encode_cursor(v_tail_ts, v_tail_id), 'hasMore', v_count = v_limit);
end;
$$;

-- Up to the newest one the reader was shown, so something arriving meanwhile stays unread.
create or replace function public.mark_notifications_read(p_until timestamptz default now())
returns jsonb language plpgsql security definer set search_path = public as $$
begin
  update public.notifications set read_at = now()
  where user_id = auth.uid() and read_at is null and date_trunc('milliseconds', created_at) <= p_until;
  return jsonb_build_object('ok', true);
end;
$$;

-- What the app needs to know about the reader's relations as soon as they arrive.
create or replace function public.my_social()
returns jsonb language sql stable security definer set search_path = public as $$
  select jsonb_build_object(
    'following', coalesce((select jsonb_agg(followee_id) from public.follows where follower_id = auth.uid()), '[]'::jsonb),
    'blocked', coalesce((select jsonb_agg(blocked_id) from public.blocks where blocker_id = auth.uid()), '[]'::jsonb),
    'unread', (select count(*) from public.notifications n left join public.essays e on e.id = n.essay_id
               where n.user_id = auth.uid() and n.read_at is null and (n.essay_id is null or e.is_public)),
    'hasRecoveryCode', exists (select 1 from public.recovery_codes where user_id = auth.uid()));
$$;

-- ============================================================
-- 7. Profiles
-- ============================================================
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
      'averageRating', round(avg(rating)::numeric, 1))
    into v_logs
  from public.reading_logs where user_id = v_row.user_id;

  return public.person_json(v_row.user_id) || v_logs || jsonb_build_object(
    'bio', v_row.bio, 'link', v_row.link, 'favorites', v_row.favorites, 'joinedAt', v_row.created_at,
    'essayCount', (select count(*) from public.essays where user_id = v_row.user_id and is_public),
    'shelfCount', public.shelf_size(v_row.user_id),
    'followerCount', (select count(*) from public.follows where followee_id = v_row.user_id),
    'followingCount', (select count(*) from public.follows where follower_id = v_row.user_id));
end;
$$;

create or replace function public.follow_list(p_username text, p_kind text, p_limit integer default 50, p_cursor text default null)
returns jsonb language plpgsql stable security definer set search_path = public as $$
declare
  v_limit integer := public.clamp_limit(p_limit, 50, 100);
  v_them uuid := public.username_to_uuid(p_username);
  v_ts timestamptz;
  v_id uuid;
  v_result jsonb;
begin
  select ts, id into v_ts, v_id from public.decode_cursor(p_cursor);
  with page as (
    select f.created_at, u.user_id, left(u.bio, 140) as bio
    from public.follows f
    join public.usernames u on u.user_id = case when p_kind = 'following' then f.followee_id else f.follower_id end
    where v_them = case when p_kind = 'following' then f.follower_id else f.followee_id end
      and (v_ts is null or (f.created_at, u.user_id) < (v_ts, v_id))
    order by f.created_at desc, u.user_id desc limit v_limit
  )
  select jsonb_build_object(
    'items', coalesce(jsonb_agg(public.person_json(user_id) || jsonb_build_object('id', user_id, 'bio', bio) order by created_at desc, user_id desc), '[]'::jsonb),
    'nextCursor', public.encode_cursor((array_agg(created_at order by created_at, user_id))[1], (array_agg(user_id order by created_at, user_id))[1]),
    'hasMore', count(*) = v_limit)
  into v_result from page;
  return v_result;
end;
$$;

-- p_favorites is an array of up to four {bookId, title, bookAuthor, coverUrl}.
create or replace function public.save_profile(p_bio text, p_link text, p_favorites jsonb)
returns jsonb language plpgsql security definer set search_path = public as $$
declare
  v_uid uuid := auth.uid();
  v_bio text := btrim(regexp_replace(replace(coalesce(p_bio, ''), E'\r', ''), '\n{3,}', E'\n\n', 'g'), E' \n\t');
  v_link text := nullif(btrim(coalesce(p_link, '')), '');
  v_favorites jsonb := '[]'::jsonb;
  b jsonb;
begin
  if v_uid is null then return public.refuse('unauthenticated', 'Your session expired. Sign in again.'); end if;
  if not public.consume_bucket('profile', v_uid::text, 60, 3600) then
    return public.refuse('rate_limited', 'Too many changes this hour. Try again later.');
  end if;
  if length(v_bio) > 300 then return public.refuse('validation', 'Keep it to 300 characters.', 'bio'); end if;
  if v_link is not null then
    if v_link !~* '^[a-z][a-z0-9+.-]*:' then v_link := 'https://' || v_link; end if;
    v_link := regexp_replace(v_link, '^http:', 'https:', 'i');
    if length(v_link) > 200 or v_link !~ '^https://[^[:space:]/@]+\.[^[:space:]/@]+(/[^[:space:]]*)?$' then
      return public.refuse('validation', 'That is not a web address.', 'link');
    end if;
  end if;
  if jsonb_typeof(coalesce(p_favorites, '[]')) <> 'array' or jsonb_array_length(coalesce(p_favorites, '[]')) > 4 then
    return public.refuse('validation', 'Choose up to four books.', 'favorites');
  end if;

  for b in select value from jsonb_array_elements(coalesce(p_favorites, '[]')) loop
    if public.normalize_book_id(b ->> 'bookId') is null
       or coalesce(length(btrim(b ->> 'title')), 0) not between 1 and 500
       or coalesce(length(b ->> 'bookAuthor'), 0) > 300
       or (b ->> 'coverUrl' is not null and b ->> 'coverUrl' !~ '^https://covers\.openlibrary\.org/[A-Za-z0-9/_.-]{1,200}$') then
      return public.refuse('validation', 'One of those books could not be read. Choose it again.', 'favorites');
    end if;
    -- Rebuilt key by key: the column holds nothing the client was not asked for.
    v_favorites := v_favorites || jsonb_build_object('bookId', public.normalize_book_id(b ->> 'bookId'),
      'title', btrim(b ->> 'title'), 'bookAuthor', b ->> 'bookAuthor', 'coverUrl', b ->> 'coverUrl');
  end loop;

  update public.usernames set bio = v_bio, link = v_link, favorites = v_favorites where user_id = v_uid;
  if not found then return public.refuse('not_found', 'No profile to update.'); end if;
  return jsonb_build_object('ok', true, 'bio', v_bio, 'link', v_link, 'favorites', v_favorites);
end;
$$;

-- ============================================================
-- 8. Books, in aggregate
-- ============================================================
create or replace function public.book_stats(p_book_id text)
returns jsonb language sql stable security definer set search_path = public as $$
  with logs as (
    select rating, end_date from public.reading_logs
    where public.normalize_book_id(book_id) = public.normalize_book_id(p_book_id)
  )
  select jsonb_build_object(
    'average', (select round(avg(rating)::numeric, 1) from logs),
    'ratings', (select count(rating) from logs),
    -- Ten bars, half a star to five.
    'distribution', (select jsonb_agg((select count(*) from logs where rating = s * 0.5) order by s) from generate_series(1, 10) s),
    'reading', (select count(*) from logs where end_date is null),
    'onShelves', (select count(*) from public.reading_list where public.normalize_book_id(book_id) = public.normalize_book_id(p_book_id)));
$$;

-- What readers here have picked up lately. One reader is one vote.
create or replace function public.popular_books(p_limit integer default 12)
returns jsonb language sql stable security definer set search_path = public as $$
  with logs as (
    select public.normalize_book_id(book_id) as key, l.* from public.reading_logs l
    where created_at > now() - interval '120 days'
  ),
  ranked as (
    select key, count(distinct user_id) as readers, round(avg(rating)::numeric, 1) as average, max(created_at) as latest,
           (array_agg(title order by created_at desc))[1] as title,
           (array_agg(author order by created_at desc))[1] as author,
           (array_agg(cover_url order by (cover_url is null), created_at desc))[1] as cover
    from logs where key is not null
    group by key
    order by readers desc, latest desc
    limit public.clamp_limit(p_limit, 12, 30)
  )
  select coalesce(jsonb_agg(jsonb_build_object('bookId', key, 'title', title, 'bookAuthor', author, 'coverUrl', cover,
    'readers', readers, 'average', average) order by readers desc, latest desc), '[]'::jsonb)
  from ranked;
$$;

-- ============================================================
-- 9. Reports and export
-- ============================================================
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

create or replace function public.export_own_data()
returns jsonb language plpgsql security definer set search_path = public as $$
declare
  v_uid uuid := auth.uid();
begin
  if v_uid is null then raise exception 'Not authenticated'; end if;
  if not public.consume_bucket('export', v_uid::text, 10, 3600) then
    raise exception 'Too many exports this hour';
  end if;
  return jsonb_build_object(
    'exportedAt', now(),
    'profile', public.public_profile((select username from public.usernames where user_id = v_uid)),
    'essays', (select coalesce(jsonb_agg(jsonb_build_object('title', title, 'slug', slug, 'content', content, 'isPublic', is_public,
        'publishedAt', published_at, 'createdAt', created_at, 'updatedAt', updated_at) order by created_at), '[]') from public.essays where user_id = v_uid),
    'diary', (select coalesce(jsonb_agg(public.log_json(l) order by l.created_at), '[]') from public.reading_logs l where user_id = v_uid),
    'shelf', (select coalesce(jsonb_agg(jsonb_build_object('bookId', public.normalize_book_id(book_id), 'title', title, 'bookAuthor', author,
        'firstPublishYear', first_publish_year, 'addedAt', added_at) order by added_at), '[]') from public.reading_list where user_id = v_uid),
    'comments', (select coalesce(jsonb_agg(jsonb_build_object('body', c.body, 'on', coalesce(e.title, l.title), 'createdAt', c.created_at) order by c.created_at), '[]')
        from public.comments c left join public.essays e on e.id = c.essay_id left join public.reading_logs l on l.id = c.log_id
        where c.user_id = v_uid and c.deleted_at is null),
    'likes', (select coalesce(jsonb_agg(jsonb_build_object('on', coalesce(e.title, l.title), 'createdAt', k.created_at) order by k.created_at), '[]')
        from public.likes k left join public.essays e on e.id = k.essay_id left join public.reading_logs l on l.id = k.log_id where k.user_id = v_uid),
    'following', (select coalesce(jsonb_agg(u.username order by f.created_at), '[]') from public.follows f join public.usernames u on u.user_id = f.followee_id where f.follower_id = v_uid),
    'followers', (select coalesce(jsonb_agg(u.username order by f.created_at), '[]') from public.follows f join public.usernames u on u.user_id = f.follower_id where f.followee_id = v_uid));
end;
$$;

-- ============================================================
-- 10. Recovery codes
-- ============================================================
-- Accounts have no email, so a forgotten password used to mean a lost account. A recovery code is
-- 124 random bits shown once; only its hash is stored. With that much entropy a fast hash is
-- enough and guessing is hopeless, so there is no lockout an attacker could aim at somebody.
create or replace function public.recovery_hash(p_code text)
returns bytea language sql immutable set search_path = public as $$
  select sha256(convert_to(upper(regexp_replace(coalesce(p_code, ''), '[^0-9A-Za-z]', '', 'g')), 'UTF8'));
$$;

create or replace function public.create_recovery_code()
returns jsonb language plpgsql volatile security definer set search_path = public as $$
declare
  v_uid uuid := auth.uid();
  v_code text;
begin
  if v_uid is null then return public.refuse('unauthenticated', 'Your session expired. Sign in again.'); end if;
  if not public.consume_bucket('recovery', v_uid::text, 10, 3600) then
    return public.refuse('rate_limited', 'Too many new codes this hour. Try again later.');
  end if;
  -- Two UUIDs hashed together, 31 hex digits of the result, plus one that says what it is.
  v_code := 'T' || upper(left(encode(sha256(convert_to(gen_random_uuid()::text || gen_random_uuid()::text, 'UTF8')), 'hex'), 31));
  insert into public.recovery_codes (user_id, code_hash) values (v_uid, public.recovery_hash(v_code))
  on conflict (user_id) do update set code_hash = excluded.code_hash, created_at = now();
  return jsonb_build_object('ok', true, 'code', btrim(regexp_replace(v_code, '(.{4})', '\1-', 'g'), '-'));
end;
$$;

create or replace function public.reset_password_with_code(p_username text, p_code text, p_password text)
returns jsonb language plpgsql volatile security definer set search_path = public, extensions as $$
declare
  v_uid uuid;
begin
  if length(coalesce(p_password, '')) < 6 or octet_length(p_password) > 72 then
    return public.refuse('validation', 'Use 6 to 72 characters.', 'password');
  end if;
  -- Deleting the row is what proves the code: it works once, even if two requests race.
  delete from public.recovery_codes r using public.usernames u
  where u.username = lower(ltrim(btrim(coalesce(p_username, '')), '@')) and r.user_id = u.user_id
    and r.code_hash = public.recovery_hash(p_code)
  returning r.user_id into v_uid;
  if v_uid is null then
    return public.refuse('not_found', 'That username and code do not match.');
  end if;

  update auth.users set encrypted_password = crypt(p_password, gen_salt('bf', 10)), updated_at = now() where id = v_uid;
  -- Whoever else was signed in is not any more.
  delete from auth.sessions where user_id = v_uid;
  return jsonb_build_object('ok', true);
end;
$$;

-- ============================================================
-- 11. Privileges
-- ============================================================
do $$
declare
  fn record;
begin
  for fn in
    select p.oid::regprocedure as sig, p.proname as name from pg_proc p
    where p.pronamespace = 'public'::regnamespace and p.prokind = 'f'
  loop
    if fn.name in ('refuse', 'person_json', 'blocked_between', 'target_owner', 'notify', 'notify_followers', 'feed_core',
                   'comment_json', 'recovery_hash') then
      execute format('revoke all on function %s from public, anon, authenticated', fn.sig);
    elsif fn.name in ('following_feed', 'set_follow', 'set_block', 'my_blocks', 'set_like', 'add_comment', 'delete_comment',
                      'list_notifications', 'mark_notifications_read', 'my_social', 'save_profile', 'report_content',
                      'export_own_data', 'create_recovery_code') then
      execute format('revoke all on function %s from public, anon', fn.sig);
      execute format('grant execute on function %s to authenticated', fn.sig);
    elsif fn.name in ('like_count', 'comment_count', 'feed_page', 'list_essays', 'list_logs', 'discussion', 'public_profile',
                      'follow_list', 'book_stats', 'popular_books', 'reset_password_with_code') then
      execute format('revoke all on function %s from public', fn.sig);
      execute format('grant execute on function %s to anon, authenticated', fn.sig);
    end if;
  end loop;
end;
$$;

commit;
