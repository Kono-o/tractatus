-- 0019_messages — ADDITIVE. Readers write to each other, alone and in groups, and point at things while they do.
--
-- A reference names an essay, a review, a list, a comment, a reader or a book, and may quote a passage.
-- What is kept is only which one it is. Its title and picture are looked up when it is read, so an essay
-- that was taken down is gone from every conversation too. A book has no row of its own, so it is kept
-- whole, and so is a link to somewhere else, with what that page said about itself when it was sent.
--
-- Whoever is named with an @ in an essay or a comment hears of it, and so does whoever is quoted.
--
-- Somebody who does not follow you has to ask first: their conversation waits among the requests until
-- you accept it or answer, and they cannot send more than a few messages into it meanwhile.
--
-- Nobody reads these tables directly, so 0018's gate in front of every call covers them.
--
-- Needs 0011 and 0018. Does not depend on 0012 and may be applied before it.

begin;

-- ============================================================
-- 1. References
-- ============================================================
/* Only what is written with letters and digits is compared: quotation marks, dashes and markdown differ
   between the text and the page. A line at a time, since between two paragraphs there may be anything. */
create or replace function public.is_quoted_from(p_text text, p_quote text)
returns boolean language sql immutable set search_path = public as $$
  with texts as (
    select regexp_replace(lower(t), '[^[:alnum:]]+', '', 'g') as t from unnest(array[p_text, public.essay_plaintext(p_text)]) t
  )
  select not exists (
    select 1 from regexp_split_to_table(coalesce(p_quote, ''), '\n+') line
    where not exists (select 1 from texts where strpos(texts.t, regexp_replace(lower(line), '[^[:alnum:]]+', '', 'g')) > 0));
$$;

-- What a client sent, rebuilt key by key. Answers { ok, refs } or a refusal.
create or replace function public.clean_refs(p_refs jsonb)
returns jsonb language plpgsql stable security definer set search_path = public as $$
declare
  v_refs jsonb := '[]'::jsonb;
  v_text text;
  v_quote text;
  v_id uuid;
  r jsonb;
begin
  if p_refs is null or p_refs = 'null'::jsonb then return jsonb_build_object('ok', true, 'refs', v_refs); end if;
  if jsonb_typeof(p_refs) <> 'array' or jsonb_array_length(p_refs) > 4 then
    return public.refuse('validation', 'Attach up to four things.', 'refs');
  end if;
  for r in select value from jsonb_array_elements(p_refs) loop
    if r ->> 'kind' = 'book' then
      if public.normalize_book_id(r ->> 'bookId') is null
         or coalesce(length(btrim(r ->> 'title')), 0) not between 1 and 500
         or coalesce(length(r ->> 'bookAuthor'), 0) > 300
         or (r ->> 'coverUrl' is not null and r ->> 'coverUrl' !~ '^https://covers\.openlibrary\.org/[A-Za-z0-9/_.-]{1,200}$') then
        return public.refuse('validation', 'That book could not be read. Choose it again.', 'refs');
      end if;
      v_refs := v_refs || jsonb_build_object('kind', 'book', 'bookId', public.normalize_book_id(r ->> 'bookId'),
        'title', btrim(r ->> 'title'), 'bookAuthor', r ->> 'bookAuthor', 'coverUrl', r ->> 'coverUrl');
      continue;
    end if;
    if r ->> 'kind' = 'link' then
      if coalesce(r ->> 'url', '') !~* '^https?://[^[:space:]<>"]+$' or length(r ->> 'url') > 1500 or coalesce(length(r ->> 'title'), 0) > 200 or coalesce(length(r ->> 'description'), 0) > 300
         or (r ->> 'image' is not null and r ->> 'image' !~ '^https://[^[:space:]<>"]+$') or length(r ->> 'image') > 1000 then
        return public.refuse('validation', 'That link could not be attached.', 'refs');
      end if;
      v_refs := v_refs || jsonb_build_object('kind', 'link', 'url', r ->> 'url', 'title', btrim(coalesce(r ->> 'title', '')),
        'description', btrim(coalesce(r ->> 'description', '')), 'image', r ->> 'image');
      continue;
    end if;
    if coalesce(r ->> 'id', '') !~* '^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$' then
      return public.refuse('validation', 'That could not be attached.', 'refs');
    end if;
    v_id := (r ->> 'id')::uuid;
    v_text := null;
    case r ->> 'kind'
      when 'essay' then select content into v_text from public.essays where id = v_id and is_public;
      when 'log' then select coalesce(review, '') into v_text from public.reading_logs where id = v_id;
      when 'list' then select '' into v_text from public.lists where id = v_id and is_public;
      when 'reader' then select '' into v_text from public.usernames where user_id = v_id;
      when 'comment' then select c.body into v_text from public.comments c where c.id = v_id and c.deleted_at is null
        and public.target_owner(case when c.essay_id is null then 'log' else 'essay' end, coalesce(c.essay_id, c.log_id)) is not null;
      else null;
    end case;
    if v_text is null then return public.refuse('not_found', 'What you attached is not public, or no longer here.', 'refs'); end if;
    v_quote := btrim(coalesce(r ->> 'quote', ''), E' \n\t');
    if length(v_quote) > 600 then return public.refuse('validation', 'Quote up to 600 characters.', 'refs'); end if;
    -- Nobody is made to have said what they did not.
    if v_quote <> '' and not public.is_quoted_from(v_text, v_quote) then
      return public.refuse('validation', 'That passage is not in it any more. Choose it again.', 'refs');
    end if;
    v_refs := v_refs || jsonb_strip_nulls(jsonb_build_object('kind', r ->> 'kind', 'id', v_id, 'quote', nullif(v_quote, '')));
  end loop;
  return jsonb_build_object('ok', true, 'refs', v_refs);
end;
$$;

-- As it is now. `gone` when the public cannot see it any more, and then the quotation goes with it.
create or replace function public.ref_json(r jsonb)
returns jsonb language sql stable security definer set search_path = public as $$
  select case when r ->> 'kind' in ('book', 'link') then r else coalesce(
    (select jsonb_build_object('kind', 'essay', 'id', e.id, 'title', e.title, 'slug', e.slug, 'excerpt', left(e.excerpt, 160), 'wordCount', e.word_count,
        'cover', e.cover, 'author', public.person_json(e.user_id), 'quote', r ->> 'quote')
      from public.essays e where r ->> 'kind' = 'essay' and e.id = (r ->> 'id')::uuid and e.is_public),
    (select jsonb_build_object('kind', 'log', 'id', l.id, 'bookId', public.normalize_book_id(l.book_id), 'title', l.title, 'bookAuthor', l.author, 'coverUrl', l.cover_url,
        'rating', l.rating, 'review', case when l.spoilers then '' else left(coalesce(l.review, ''), 160) end, 'author', public.person_json(l.user_id), 'quote', r ->> 'quote')
      from public.reading_logs l where r ->> 'kind' = 'log' and l.id = (r ->> 'id')::uuid),
    (select jsonb_build_object('kind', 'list', 'id', l.id, 'title', l.title, 'slug', l.slug, 'author', public.person_json(l.user_id),
        'bookCount', (select count(*) from public.list_items i where i.list_id = l.id),
        'coverUrl', (select i.cover_url from public.list_items i where i.list_id = l.id order by (i.cover_url is null), i.position limit 1))
      from public.lists l where r ->> 'kind' = 'list' and l.id = (r ->> 'id')::uuid and l.is_public),
    (select jsonb_build_object('kind', 'reader', 'id', u.user_id, 'author', public.person_json(u.user_id), 'bio', left(u.bio, 140))
      from public.usernames u where r ->> 'kind' = 'reader' and u.user_id = (r ->> 'id')::uuid),
    (select jsonb_build_object('kind', 'comment', 'id', c.id, 'body', left(c.body, 300), 'author', public.person_json(c.user_id), 'title', coalesce(e.title, l.title),
        'slug', e.slug, 'bookId', public.normalize_book_id(l.book_id), 'owner', public.person_json(coalesce(e.user_id, l.user_id)) ->> 'username')
      from public.comments c left join public.essays e on e.id = c.essay_id left join public.reading_logs l on l.id = c.log_id
      where r ->> 'kind' = 'comment' and c.id = (r ->> 'id')::uuid and c.deleted_at is null and (c.essay_id is null or e.is_public)),
    jsonb_build_object('kind', r ->> 'kind', 'gone', true)) end;
$$;

create or replace function public.refs_json(p_refs jsonb)
returns jsonb language sql stable security definer set search_path = public as $$
  select coalesce(jsonb_agg(public.ref_json(value) order by ordinality), '[]'::jsonb) from jsonb_array_elements(coalesce(p_refs, '[]'::jsonb)) with ordinality;
$$;

-- ============================================================
-- 2. Comments that point at something
-- ============================================================
alter table public.comments add column refs jsonb not null default '[]'::jsonb;
alter table public.comments drop constraint comments_body_check;
alter table public.comments add constraint comments_body_check check (length(body) <= 2000 and (body <> '' or refs <> '[]'::jsonb));

create or replace function public.forget_refs()
returns trigger language plpgsql set search_path = public as $$
begin
  new.refs := '[]'::jsonb;
  return new;
end;
$$;
create trigger comments_forget_refs before update of deleted_at on public.comments
  for each row when (new.deleted_at is not null) execute function public.forget_refs();

create or replace function public.comment_json(c public.comments)
returns jsonb language sql stable security definer set search_path = public as $$
  select jsonb_build_object('id', c.id, 'parentId', c.parent_id, 'createdAt', c.created_at,
    'body', case when c.deleted_at is null then c.body end,
    'refs', case when c.deleted_at is null then public.refs_json(c.refs) else '[]'::jsonb end,
    'author', case when c.deleted_at is null then public.person_json(c.user_id) end);
$$;

-- As in 0010, with p_refs. The one without has to go, or a call that leaves it out could mean either.
drop function public.add_comment(text, uuid, text, uuid);
create function public.add_comment(p_kind text, p_id uuid, p_body text, p_parent_id uuid default null, p_refs jsonb default null)
returns jsonb language plpgsql security definer set search_path = public as $$
declare
  v_uid uuid := auth.uid();
  v_owner uuid := public.target_owner(p_kind, p_id);
  v_essay uuid := case when p_kind = 'essay' then p_id end;
  v_log uuid := case when p_kind = 'log' then p_id end;
  v_body text := btrim(regexp_replace(replace(coalesce(p_body, ''), E'\r', ''), '\n{3,}', E'\n\n', 'g'), E' \n\t');
  v_refs jsonb;
  v_parent public.comments;
  v_row public.comments;
begin
  if v_uid is null then return public.refuse('unauthenticated', 'Your session expired. Sign in again.'); end if;
  if not exists (select 1 from public.usernames where user_id = v_uid) then
    return public.refuse('validation', 'Choose a username first.');
  end if;
  if v_owner is null then return public.refuse('not_found', 'This is no longer here.'); end if;
  v_refs := public.clean_refs(p_refs);
  if not (v_refs ->> 'ok')::boolean then return v_refs; end if;
  v_refs := v_refs -> 'refs';
  if v_body !~ '\S' and v_refs = '[]'::jsonb then return public.refuse('validation', 'Write something first.', 'body'); end if;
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

  insert into public.comments (user_id, essay_id, log_id, parent_id, body, refs)
  values (v_uid, v_essay, v_log, coalesce(v_parent.parent_id, v_parent.id), v_body, v_refs)
  returning * into v_row;

  if v_parent.id is not null then perform public.notify(v_parent.user_id, v_uid, 'reply', v_essay, v_log, v_row.id); end if;
  if v_parent.user_id is distinct from v_owner then
    perform public.notify(v_owner, v_uid, 'comment', v_essay, v_log, v_row.id);
  end if;
  perform public.tell_named(v_uid, v_body, v_essay, v_log, v_row.id, v_refs);
  return jsonb_build_object('ok', true, 'comment', public.comment_json(v_row));
end;
$$;

-- ============================================================
-- 3. Whoever is named hears of it
-- ============================================================
alter table public.notifications drop constraint notifications_kind_check;
alter table public.notifications add constraint notifications_kind_check check (kind in ('follow', 'like', 'comment', 'reply', 'publish', 'mention', 'cite'));
-- Once for each essay, however often it is changed afterwards.
create unique index notifications_named_key on public.notifications (user_id, actor_id, essay_id) where kind in ('mention', 'cite') and comment_id is null;

/* `mention` is an @name in the text, or the reader themselves pointed at. `cite` is a link to, or a
   reference to, something they wrote. Nobody hears twice about one comment or one essay. */
create or replace function public.tell_named(p_actor uuid, p_text text, p_essay uuid, p_log uuid, p_comment uuid, p_refs jsonb default '[]'::jsonb)
returns void language plpgsql security definer set search_path = public as $$
declare
  -- What is written as code means nobody.
  v_text text := regexp_replace(regexp_replace(coalesce(p_text, ''), '```.*?```', ' ', 'g'), '`[^`\n]*`', ' ', 'g');
  v_told integer := 0;
  r record;
begin
  for r in
    select u.user_id, min(n.kind) filter (where n.kind = 'mention') is not null as named from (
      select 'mention' as kind, lower(m[1]) as name, null::uuid as id from regexp_matches(v_text, '(?<![[:alnum:]_@./-])@([a-z0-9_-]{3,24})(?![[:alnum:]_@-])', 'gi') m
      union all
      -- In an essay a link to one of their pages does the same as a reference in a comment.
      select 'cite', lower(m[1]), null from regexp_matches(case when p_comment is null then v_text else '' end, '\(/@([a-z0-9_-]{3,24})/[a-z0-9]', 'gi') m
      union all
      select case when value ->> 'kind' = 'reader' then 'mention' else 'cite' end, null, (public.ref_json(value) -> 'author' ->> 'userId')::uuid
      from jsonb_array_elements(p_refs) where value ->> 'kind' not in ('book', 'link')
    ) n join public.usernames u on u.user_id = n.id or lower(u.username) = n.name
    where u.user_id <> p_actor and not public.blocked_between(u.user_id, p_actor)
      and not exists (select 1 from public.notifications o where o.user_id = u.user_id and o.actor_id = p_actor
        and (o.comment_id = p_comment or (p_comment is null and o.essay_id = p_essay and o.comment_id is null and o.kind in ('mention', 'cite'))))
    group by u.user_id
  loop
    v_told := v_told + 1;
    exit when v_told > 20 or not public.consume_bucket('name', p_actor::text, 100, 86400);
    -- A follower would hear of the same essay twice.
    if p_comment is null then delete from public.notifications where user_id = r.user_id and actor_id = p_actor and essay_id = p_essay and kind = 'publish' and read_at is null; end if;
    perform public.notify(r.user_id, p_actor, case when r.named then 'mention' else 'cite' end, p_essay, p_log, p_comment);
  end loop;
end;
$$;

-- Named so that it runs after the one that tells the followers.
create or replace function public.tell_named_in_essay()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  if new.is_public and (tg_op = 'INSERT' or not old.is_public or new.content <> old.content) then
    perform public.tell_named(new.user_id, new.content, new.id, null, null);
  end if;
  return null;
end;
$$;
create trigger essays_notify_named after insert or update of is_public, content on public.essays
  for each row execute function public.tell_named_in_essay();

-- As in 0010, and which comment it was, so that a notification can lead right to it. The app up to 2.5 breaks
-- on a kind it has never heard of, so who can show the ones for being named or quoted has to say so.
drop function public.list_notifications(integer, text);
create function public.list_notifications(p_limit integer default 30, p_cursor text default null, p_named boolean default false)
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
      and (p_named or n.kind not in ('mention', 'cite'))
      -- An unpublished essay is news about nothing.
      and (n.essay_id is null or e.is_public)
      and exists (select 1 from public.usernames u where u.user_id = n.actor_id)
      and (v_ts is null or (n.created_at, n.id) < (v_ts, v_id))
    order by n.created_at desc, n.id desc limit v_limit
  )
  select coalesce(jsonb_agg(jsonb_build_object(
      'id', id, 'kind', kind, 'actor', actor, 'title', title, 'slug', slug, 'bookId', book_id,
      'owner', owner, 'body', body, 'commentId', comment_id, 'createdAt', created_at, 'read', read_at is not null
    ) order by created_at desc, id desc), '[]'::jsonb),
    (array_agg(id order by created_at, id))[1], (array_agg(created_at order by created_at, id))[1], count(*)
  into v_items, v_tail_id, v_tail_ts, v_count
  from page;

  return jsonb_build_object('items', v_items, 'nextCursor', public.encode_cursor(v_tail_ts, v_tail_id), 'hasMore', v_count = v_limit);
end;
$$;

-- ============================================================
-- 4. Conversations
-- ============================================================
create table public.chats (
  id uuid primary key default gen_random_uuid(),
  kind text not null check (kind in ('pair', 'group')),
  title text not null default '' check (length(title) <= 60),
  -- Both ids in order, so that two people have one conversation.
  pair_key text unique,
  owner_id uuid references auth.users (id) on delete set null,
  created_at timestamptz not null default now(),
  last_at timestamptz not null default now(),
  check ((kind = 'pair') = (pair_key is not null))
);

create table public.chat_members (
  chat_id uuid not null references public.chats (id) on delete cascade,
  user_id uuid not null references auth.users (id) on delete cascade,
  -- `asked` until they accept, when whoever began it is a stranger to them.
  state text not null default 'in' check (state in ('in', 'asked')),
  muted boolean not null default false,
  joined_at timestamptz not null default clock_timestamp(),
  read_at timestamptz not null default '-infinity',
  -- What is older than this they do not see: they came later, or cleared it.
  cleared_at timestamptz not null default '-infinity',
  primary key (chat_id, user_id)
);
create index chat_members_user_idx on public.chat_members (user_id);

create table public.chat_messages (
  id uuid primary key default gen_random_uuid(),
  chat_id uuid not null references public.chats (id) on delete cascade,
  user_id uuid not null references auth.users (id) on delete cascade,
  -- An `event` is a line about the group: who came, who left, what it is called now.
  kind text not null default 'text' check (kind in ('text', 'event')),
  body text not null default '' check (length(body) <= 4000),
  refs jsonb not null default '[]'::jsonb,
  reply_to uuid references public.chat_messages (id) on delete set null,
  created_at timestamptz not null default clock_timestamp(),
  changed_at timestamptz not null default clock_timestamp(),
  deleted_at timestamptz,
  check (deleted_at is not null or body <> '' or refs <> '[]'::jsonb)
);
create index chat_messages_chat_idx on public.chat_messages (chat_id, created_at desc, id desc);
create index chat_messages_changed_idx on public.chat_messages (chat_id, changed_at);
create index chat_messages_user_idx on public.chat_messages (user_id);
create index chat_messages_reply_idx on public.chat_messages (reply_to) where reply_to is not null;

-- Who may begin a conversation with them. No row means everyone.
create table public.message_policies (
  user_id uuid primary key references auth.users (id) on delete cascade,
  who text not null check (who in ('everyone', 'following', 'nobody'))
);

do $$
declare
  t text;
begin
  foreach t in array array['chats', 'chat_members', 'chat_messages', 'message_policies'] loop
    execute format('alter table public.%I enable row level security', t);
    execute format('revoke all on table public.%I from anon, authenticated', t);
  end loop;
end;
$$;

-- Why the first may not write to the second, or null when they may.
create or replace function public.message_refusal(p_from uuid, p_to uuid)
returns text language sql stable security definer set search_path = public as $$
  select case
    when public.blocked_between(p_from, p_to) then format('You cannot write to @%s.', u.username)
    when p.who = 'nobody' then format('@%s does not take messages.', u.username)
    when p.who = 'following' and not exists (select 1 from public.follows where follower_id = p_to and followee_id = p_from)
      then format('@%s only takes messages from people they follow.', u.username)
  end
  from public.usernames u left join public.message_policies p on p.user_id = u.user_id where u.user_id = p_to;
$$;

-- Whoever made the group, or once they have left it, whoever has been in it longest.
create or replace function public.chat_owner(c public.chats)
returns uuid language sql stable security definer set search_path = public as $$
  select user_id from public.chat_members where chat_id = c.id and state = 'in'
  order by (user_id = c.owner_id) desc nulls last, joined_at, user_id limit 1;
$$;

create or replace function public.message_json(m public.chat_messages)
returns jsonb language sql stable security definer set search_path = public as $$
  select jsonb_build_object('id', m.id, 'kind', m.kind, 'author', public.person_json(m.user_id), 'createdAt', m.created_at,
    'deleted', m.deleted_at is not null,
    'body', case when m.deleted_at is null then m.body else '' end,
    'refs', case when m.deleted_at is null then public.refs_json(m.refs) else '[]'::jsonb end,
    'reply', case when m.deleted_at is null then (
      select jsonb_build_object('id', r.id, 'username', (select username from public.usernames where user_id = r.user_id),
        'body', case when r.deleted_at is null then left(r.body, 160) else '' end,
        'what', r.refs -> 0 ->> 'kind', 'deleted', r.deleted_at is not null)
      from public.chat_messages r where r.id = m.reply_to) end);
$$;

-- Up to a hundred, which is as far as anybody counts.
create or replace function public.chat_unread(m public.chat_members)
returns integer language sql stable security definer set search_path = public as $$
  select count(*)::integer from (
    select 1 from public.chat_messages x
    where x.chat_id = m.chat_id and x.created_at > greatest(m.read_at, m.cleared_at) and x.user_id <> m.user_id
      and x.kind = 'text' and x.deleted_at is null
      and not exists (select 1 from public.blocks b where b.blocker_id = m.user_id and b.blocked_id = x.user_id)
    limit 100) unread;
$$;

create or replace function public.chat_json(c public.chats, m public.chat_members)
returns jsonb language sql stable security definer set search_path = public as $$
  select jsonb_build_object('id', c.id, 'kind', c.kind, 'title', c.title, 'lastAt', c.last_at,
    'asked', m.state = 'asked', 'muted', m.muted,
    'ownerId', case when c.kind = 'group' then public.chat_owner(c) end,
    'people', (select coalesce(jsonb_agg(public.person_json(o.user_id) || jsonb_build_object('asked', o.state = 'asked') order by o.joined_at, o.user_id), '[]'::jsonb)
      from public.chat_members o join public.usernames u on u.user_id = o.user_id where o.chat_id = c.id and o.user_id <> m.user_id),
    'last', (select jsonb_build_object('username', u.username, 'mine', x.user_id = m.user_id, 'kind', x.kind, 'deleted', x.deleted_at is not null,
        'body', case when x.deleted_at is null then left(x.body, 160) else '' end, 'what', x.refs -> 0 ->> 'kind', 'createdAt', x.created_at)
      from public.chat_messages x join public.usernames u on u.user_id = x.user_id
      where x.chat_id = c.id and x.created_at > m.cleared_at
        and not exists (select 1 from public.blocks b where b.blocker_id = m.user_id and b.blocked_id = x.user_id)
      order by x.created_at desc, x.id desc limit 1),
    'unread', public.chat_unread(m));
$$;

create or replace function public.my_chats(p_limit integer default 40, p_cursor text default null)
returns jsonb language plpgsql stable security definer set search_path = public as $$
declare
  v_limit integer := public.clamp_limit(p_limit, 40, 60);
  v_ts timestamptz;
  v_id uuid;
  v_result jsonb;
begin
  if auth.uid() is null then raise exception 'Not authenticated'; end if;
  select ts, id into v_ts, v_id from public.decode_cursor(p_cursor);
  with page as (
    select c.id, c.last_at, public.chat_json(c, m) as data
    from public.chat_members m join public.chats c on c.id = m.chat_id
    where m.user_id = auth.uid()
      -- One that nobody has written in yet, or that was cleared since.
      and c.last_at > m.cleared_at
      and (v_ts is null or (c.last_at, c.id) < (v_ts, v_id))
      -- Whom they blocked cannot write any more, and is out of sight.
      and not (c.kind = 'pair' and exists (select 1 from public.chat_members o join public.blocks b on b.blocker_id = m.user_id and b.blocked_id = o.user_id where o.chat_id = c.id))
    order by c.last_at desc, c.id desc limit v_limit
  )
  select jsonb_build_object('items', coalesce(jsonb_agg(data order by last_at desc, id desc), '[]'::jsonb),
    'nextCursor', public.encode_cursor((array_agg(last_at order by last_at, id))[1], (array_agg(id order by last_at, id))[1]),
    'hasMore', count(*) = v_limit)
  into v_result from page;
  return v_result;
end;
$$;

/* One conversation, newest page first and older ones by cursor. With p_since only what is new or was taken
   back after that, for a window that is open. `at` is what to send next time: a little ago, since a message
   may be on its way in while this one is answered. */
create or replace function public.get_chat(p_id uuid, p_limit integer default 40, p_cursor text default null, p_since timestamptz default null)
returns jsonb language plpgsql stable security definer set search_path = public as $$
declare
  v_limit integer := case when p_since is null then public.clamp_limit(p_limit, 40, 100) else 200 end;
  v_uid uuid := auth.uid();
  v_at timestamptz := clock_timestamp() - interval '5 seconds';
  v_chat public.chats;
  v_me public.chat_members;
  v_ts timestamptz;
  v_id uuid;
  v_result jsonb;
begin
  if v_uid is null then raise exception 'Not authenticated'; end if;
  select * into v_me from public.chat_members where chat_id = p_id and user_id = v_uid;
  if not found then return null; end if;
  select * into v_chat from public.chats where id = p_id;
  select ts, id into v_ts, v_id from public.decode_cursor(p_cursor);
  with page as (
    select m.id, m.created_at, public.message_json(m) as data
    from public.chat_messages m
    where m.chat_id = p_id and m.created_at > v_me.cleared_at
      and (p_since is null or m.changed_at > p_since)
      and (v_ts is null or (m.created_at, m.id) < (v_ts, v_id))
      and not exists (select 1 from public.blocks b where b.blocker_id = v_uid and b.blocked_id = m.user_id)
    order by m.created_at desc, m.id desc limit v_limit
  )
  select jsonb_build_object('items', coalesce(jsonb_agg(data order by created_at, id), '[]'::jsonb),
    'nextCursor', public.encode_cursor((array_agg(created_at order by created_at, id))[1], (array_agg(id order by created_at, id))[1]),
    'hasMore', count(*) = v_limit)
  into v_result from page;
  return v_result || jsonb_build_object('chat', public.chat_json(v_chat, v_me), 'at', v_at,
    'canWrite', v_chat.kind = 'group' or exists (select 1 from public.chat_members o where o.chat_id = p_id and o.user_id <> v_uid and not public.blocked_between(v_uid, o.user_id)),
    -- How far the others have read. Of somebody who has not accepted yet there is nothing to tell.
    'seen', (select coalesce(jsonb_agg(jsonb_build_object('userId', o.user_id, 'at', o.read_at)), '[]'::jsonb)
      from public.chat_members o where o.chat_id = p_id and o.user_id <> v_uid and o.state = 'in' and o.read_at > '-infinity'));
end;
$$;

-- Usernames into ids. Answers { ok, ids } or a refusal that says who.
create or replace function public.people_to_write(p_people text[])
returns jsonb language plpgsql stable security definer set search_path = public as $$
declare
  v_uid uuid := auth.uid();
  v_ids uuid[] := '{}';
  v_name text;
  v_id uuid;
  v_why text;
begin
  if coalesce(array_length(p_people, 1), 0) not between 1 and 31 then return public.refuse('validation', 'Choose up to 31 people.', 'people'); end if;
  foreach v_name in array p_people loop
    v_id := public.username_to_uuid(ltrim(btrim(coalesce(v_name, '')), '@'));
    if v_id is null then return public.refuse('not_found', format('There is no reader called @%s.', left(ltrim(btrim(coalesce(v_name, '')), '@'), 40)), 'people'); end if;
    if v_id = v_uid or v_id = any (v_ids) then continue; end if;
    v_ids := v_ids || v_id;
  end loop;
  if v_ids = '{}' then return public.refuse('validation', 'Choose somebody besides yourself.', 'people'); end if;
  foreach v_id in array v_ids loop
    v_why := public.message_refusal(v_uid, v_id);
    if v_why is not null then return public.refuse('validation', v_why, 'people'); end if;
  end loop;
  return jsonb_build_object('ok', true, 'ids', to_jsonb(v_ids));
end;
$$;

create or replace function public.chat_event(p_chat uuid, p_text text)
returns void language sql security definer set search_path = public as $$
  insert into public.chat_messages (chat_id, user_id, kind, body)
  values (p_chat, auth.uid(), 'event', left(format('@%s %s', (select username from public.usernames where user_id = auth.uid()), p_text), 4000));
  update public.chats set last_at = clock_timestamp() where id = p_chat;
$$;

-- Joins people to a conversation. Whoever does not follow the one who asks is asked first.
create or replace function public.join_chat(p_chat uuid, p_ids uuid[])
returns void language sql security definer set search_path = public as $$
  insert into public.chat_members (chat_id, user_id, state, cleared_at)
  select p_chat, id, case when exists (select 1 from public.follows where follower_id = id and followee_id = auth.uid()) then 'in' else 'asked' end, now()
  from unnest(p_ids) id
  on conflict do nothing;
$$;

-- With one other person it is the conversation they have, new or not. The other hears of it with the first message.
create or replace function public.start_chat(p_people text[], p_title text default '', p_group boolean default false)
returns jsonb language plpgsql security definer set search_path = public as $$
declare
  v_uid uuid := auth.uid();
  v_title text := btrim(regexp_replace(coalesce(p_title, ''), '\s+', ' ', 'g'));
  v_found jsonb;
  v_ids uuid[];
  v_key text;
  v_chat public.chats;
  v_me public.chat_members;
begin
  if v_uid is null then return public.refuse('unauthenticated', 'Your session expired. Sign in again.'); end if;
  if not exists (select 1 from public.usernames where user_id = v_uid) then return public.refuse('validation', 'Choose a username first.'); end if;
  if length(v_title) > 60 then return public.refuse('validation', 'Keep the name to 60 characters.', 'title'); end if;

  -- One they have already goes on, whatever the other takes from strangers by now.
  if not coalesce(p_group, false) and array_length(p_people, 1) = 1 then
    v_ids := array[public.username_to_uuid(ltrim(btrim(coalesce(p_people[1], '')), '@'))];
    v_key := least(v_uid, v_ids[1])::text || '/' || greatest(v_uid, v_ids[1])::text;
    select c.* into v_chat from public.chats c join public.chat_members m on m.chat_id = c.id and m.user_id = v_uid where c.pair_key = v_key;
  end if;

  if v_chat.id is null then
    v_found := public.people_to_write(p_people);
    if not (v_found ->> 'ok')::boolean then return v_found; end if;
    if not public.consume_bucket('chat_start', v_uid::text, 30, 3600) then
      return public.refuse('rate_limited', 'That is a lot of new conversations. Try again later.');
    end if;
    select array_agg(value::uuid) into v_ids from jsonb_array_elements_text(v_found -> 'ids');
    if v_key is null or array_length(v_ids, 1) > 1 then
      insert into public.chats (kind, title, owner_id) values ('group', v_title, v_uid) returning * into v_chat;
      insert into public.chat_members (chat_id, user_id, joined_at) values (v_chat.id, v_uid, now());
      perform public.join_chat(v_chat.id, v_ids);
      perform public.chat_event(v_chat.id, case when v_title = '' then 'started a group' else format('started “%s”', v_title) end);
    else
      insert into public.chats (kind, pair_key, owner_id) values ('pair', v_key, v_uid)
        on conflict (pair_key) do update set pair_key = excluded.pair_key returning * into v_chat;
      insert into public.chat_members (chat_id, user_id, cleared_at) values (v_chat.id, v_uid, now()) on conflict do nothing;
      perform public.join_chat(v_chat.id, v_ids);
    end if;
  end if;
  select * into v_chat from public.chats where id = v_chat.id;
  select * into v_me from public.chat_members where chat_id = v_chat.id and user_id = v_uid;
  return jsonb_build_object('ok', true, 'chat', public.chat_json(v_chat, v_me));
end;
$$;

-- p_id is chosen by the client, so that a message sent twice over a bad connection is one message.
create or replace function public.send_message(p_chat uuid, p_id uuid, p_body text, p_refs jsonb default null, p_reply_to uuid default null)
returns jsonb language plpgsql security definer set search_path = public as $$
declare
  v_uid uuid := auth.uid();
  v_body text := btrim(regexp_replace(replace(coalesce(p_body, ''), E'\r', ''), '\n{3,}', E'\n\n', 'g'), E' \n\t');
  v_kind text;
  v_me public.chat_members;
  v_them public.chat_members;
  v_refs jsonb;
  v_row public.chat_messages;
begin
  if v_uid is null then return public.refuse('unauthenticated', 'Your session expired. Sign in again.'); end if;
  if p_id is null then return public.refuse('validation', 'That message could not be sent. Try again.'); end if;
  select * into v_me from public.chat_members where chat_id = p_chat and user_id = v_uid;
  if not found then return public.refuse('not_found', 'You are not in this conversation.'); end if;
  select * into v_row from public.chat_messages where id = p_id;
  if found then
    if v_row.user_id <> v_uid or v_row.chat_id <> p_chat then return public.refuse('validation', 'That message could not be sent. Try again.'); end if;
    return jsonb_build_object('ok', true, 'message', public.message_json(v_row));
  end if;

  select kind into v_kind from public.chats where id = p_chat;
  if v_kind = 'pair' then
    select * into v_them from public.chat_members where chat_id = p_chat and user_id <> v_uid;
    if not found then return public.refuse('not_found', 'They have left Tractatus.'); end if;
    if public.blocked_between(v_uid, v_them.user_id) then return public.refuse('validation', 'You cannot write to each other.'); end if;
    if v_them.state = 'asked' and (select count(*) from public.chat_messages where chat_id = p_chat and user_id = v_uid) >= 5 then
      return public.refuse('limit', 'They have not accepted your request yet. You can write again once they do.');
    end if;
  end if;

  v_refs := public.clean_refs(p_refs);
  if not (v_refs ->> 'ok')::boolean then return v_refs; end if;
  v_refs := v_refs -> 'refs';
  if v_body !~ '\S' and v_refs = '[]'::jsonb then return public.refuse('validation', 'Write something first.', 'body'); end if;
  if length(v_body) > 4000 then return public.refuse('validation', 'Messages can be up to 4,000 characters.', 'body'); end if;
  if not public.consume_bucket('message', v_uid::text, 60, 60) then
    return public.refuse('rate_limited', 'You are writing very fast. Wait a moment.');
  end if;

  insert into public.chat_messages (id, chat_id, user_id, body, refs, reply_to)
  values (p_id, p_chat, v_uid, v_body, v_refs, (select id from public.chat_messages where id = p_reply_to and chat_id = p_chat and kind = 'text' and created_at > v_me.cleared_at))
  returning * into v_row;
  update public.chats set last_at = greatest(last_at, v_row.created_at) where id = p_chat;
  -- To answer is to accept.
  update public.chat_members set read_at = greatest(read_at, v_row.created_at), state = 'in' where chat_id = p_chat and user_id = v_uid;
  return jsonb_build_object('ok', true, 'message', public.message_json(v_row));
end;
$$;

-- Yours only. Its place stays, so that answers to it still make sense.
create or replace function public.delete_message(p_id uuid)
returns jsonb language plpgsql security definer set search_path = public as $$
begin
  if auth.uid() is null then return public.refuse('unauthenticated', 'Your session expired. Sign in again.'); end if;
  update public.chat_messages set body = '', refs = '[]'::jsonb, deleted_at = now(), changed_at = clock_timestamp()
  where id = p_id and user_id = auth.uid() and kind = 'text' and deleted_at is null;
  if not found then return public.refuse('not_found', 'That message is already gone.'); end if;
  return jsonb_build_object('ok', true, 'id', p_id);
end;
$$;

-- Up to the last message they were shown.
create or replace function public.read_chat(p_chat uuid, p_message uuid)
returns jsonb language plpgsql security definer set search_path = public as $$
begin
  update public.chat_members m set read_at = greatest(m.read_at, x.created_at)
  from public.chat_messages x
  where m.chat_id = p_chat and m.user_id = auth.uid() and x.id = p_message and x.chat_id = p_chat;
  return jsonb_build_object('ok', true);
end;
$$;

create or replace function public.answer_request(p_chat uuid, p_accept boolean)
returns jsonb language plpgsql security definer set search_path = public as $$
declare
  v_kind text;
begin
  select c.kind into v_kind from public.chats c join public.chat_members m on m.chat_id = c.id
  where c.id = p_chat and m.user_id = auth.uid() and m.state = 'asked';
  if not found then return public.refuse('not_found', 'That request is no longer here.'); end if;
  if coalesce(p_accept, false) then
    update public.chat_members set state = 'in' where chat_id = p_chat and user_id = auth.uid();
    if v_kind = 'group' then perform public.chat_event(p_chat, 'joined'); end if;
  elsif v_kind = 'group' then
    delete from public.chat_members where chat_id = p_chat and user_id = auth.uid();
  else
    update public.chat_members set cleared_at = clock_timestamp() where chat_id = p_chat and user_id = auth.uid();
  end if;
  return jsonb_build_object('ok', true);
end;
$$;

create or replace function public.mute_chat(p_chat uuid, p_on boolean)
returns jsonb language plpgsql security definer set search_path = public as $$
begin
  update public.chat_members set muted = coalesce(p_on, false) where chat_id = p_chat and user_id = auth.uid();
  if not found then return public.refuse('not_found', 'You are not in this conversation.'); end if;
  return jsonb_build_object('ok', true, 'muted', coalesce(p_on, false));
end;
$$;

-- Out of a group for good. Between two people it only empties one's own side.
create or replace function public.leave_chat(p_chat uuid)
returns jsonb language plpgsql security definer set search_path = public as $$
declare
  v_kind text;
begin
  select c.kind into v_kind from public.chats c join public.chat_members m on m.chat_id = c.id where c.id = p_chat and m.user_id = auth.uid();
  if not found then return public.refuse('not_found', 'You are not in this conversation.'); end if;
  if v_kind = 'pair' then
    update public.chat_members set cleared_at = clock_timestamp() where chat_id = p_chat and user_id = auth.uid();
  else
    if (select state from public.chat_members where chat_id = p_chat and user_id = auth.uid()) = 'in' then perform public.chat_event(p_chat, 'left'); end if;
    delete from public.chat_members where chat_id = p_chat and user_id = auth.uid();
    delete from public.chats c where c.id = p_chat and not exists (select 1 from public.chat_members m where m.chat_id = c.id);
  end if;
  return jsonb_build_object('ok', true);
end;
$$;

-- The group, when the caller is really in it. Null otherwise.
create or replace function public.group_of(p_chat uuid)
returns public.chats language sql stable security definer set search_path = public as $$
  select c.* from public.chats c join public.chat_members m on m.chat_id = c.id
  where c.id = p_chat and c.kind = 'group' and m.user_id = auth.uid() and m.state = 'in';
$$;

create or replace function public.rename_chat(p_chat uuid, p_title text)
returns jsonb language plpgsql security definer set search_path = public as $$
declare
  v_title text := btrim(regexp_replace(coalesce(p_title, ''), '\s+', ' ', 'g'));
  v_chat public.chats := public.group_of(p_chat);
begin
  if v_chat.id is null then return public.refuse('not_found', 'You are not in this group.'); end if;
  if public.chat_owner(v_chat) <> auth.uid() then return public.refuse('validation', 'Only whoever runs the group can name it.'); end if;
  if length(v_title) > 60 then return public.refuse('validation', 'Keep the name to 60 characters.', 'title'); end if;
  if v_title <> v_chat.title then
    if not public.consume_bucket('chat_edit', auth.uid()::text, 60, 3600) then return public.refuse('rate_limited', 'Too many changes. Try again later.'); end if;
    update public.chats set title = v_title where id = p_chat;
    perform public.chat_event(p_chat, case when v_title = '' then 'took the name off the group' else format('named the group “%s”', v_title) end);
  end if;
  return jsonb_build_object('ok', true, 'title', v_title);
end;
$$;

create or replace function public.add_to_chat(p_chat uuid, p_people text[])
returns jsonb language plpgsql security definer set search_path = public as $$
declare
  v_chat public.chats := public.group_of(p_chat);
  v_found jsonb;
  v_ids uuid[];
begin
  if v_chat.id is null then return public.refuse('not_found', 'You are not in this group.'); end if;
  v_found := public.people_to_write(p_people);
  if not (v_found ->> 'ok')::boolean then return v_found; end if;
  select array_agg(value::uuid) into v_ids from jsonb_array_elements_text(v_found -> 'ids')
  where not exists (select 1 from public.chat_members where chat_id = p_chat and user_id = value::uuid);
  if v_ids is null then return public.refuse('validation', 'They are in the group already.', 'people'); end if;
  if (select count(*) from public.chat_members where chat_id = p_chat) + array_length(v_ids, 1) > 32 then
    return public.refuse('limit', 'A group can have up to 32 people.', 'people');
  end if;
  if not public.consume_bucket('chat_edit', auth.uid()::text, 60, 3600) then return public.refuse('rate_limited', 'Too many changes. Try again later.'); end if;
  perform public.join_chat(p_chat, v_ids);
  perform public.chat_event(p_chat, 'added ' || (select string_agg('@' || username, ', ' order by username) from public.usernames where user_id = any (v_ids)));
  return jsonb_build_object('ok', true);
end;
$$;

create or replace function public.remove_from_chat(p_chat uuid, p_username text)
returns jsonb language plpgsql security definer set search_path = public as $$
declare
  v_chat public.chats := public.group_of(p_chat);
  v_them uuid := public.username_to_uuid(p_username);
begin
  if v_chat.id is null then return public.refuse('not_found', 'You are not in this group.'); end if;
  if public.chat_owner(v_chat) <> auth.uid() then return public.refuse('validation', 'Only whoever runs the group can remove somebody.'); end if;
  if v_them = auth.uid() then return public.refuse('validation', 'Leave the group instead.'); end if;
  delete from public.chat_members where chat_id = p_chat and user_id = v_them;
  if not found then return public.refuse('not_found', 'They are not in this group.'); end if;
  perform public.chat_event(p_chat, format('removed @%s', (select username from public.usernames where user_id = v_them)));
  return jsonb_build_object('ok', true);
end;
$$;

create or replace function public.set_message_policy(p_who text)
returns jsonb language plpgsql security definer set search_path = public as $$
begin
  if auth.uid() is null then return public.refuse('unauthenticated', 'Your session expired. Sign in again.'); end if;
  if p_who is null or p_who not in ('everyone', 'following', 'nobody') then return public.refuse('validation', 'Choose one of the three.'); end if;
  insert into public.message_policies (user_id, who) values (auth.uid(), p_who) on conflict (user_id) do update set who = excluded.who;
  return jsonb_build_object('ok', true, 'who', p_who);
end;
$$;

-- As in 0011, and how many conversations have something new in them.
create or replace function public.my_social()
returns jsonb language sql stable security definer set search_path = public as $$
  select jsonb_build_object(
    'following', coalesce((select jsonb_agg(followee_id) from public.follows where follower_id = auth.uid()), '[]'::jsonb),
    'blocked', coalesce((select jsonb_agg(blocked_id) from public.blocks where blocker_id = auth.uid()), '[]'::jsonb),
    'saved', coalesce((select jsonb_agg(essay_id) from public.bookmarks where user_id = auth.uid()), '[]'::jsonb),
    'goals', coalesce((select goals from public.usernames where user_id = auth.uid()), '{}'::jsonb),
    'unread', (select count(*) from public.notifications n left join public.essays e on e.id = n.essay_id
               where n.user_id = auth.uid() and n.read_at is null and (n.essay_id is null or e.is_public)),
    -- A request counts too, or nobody would ever find one.
    'chats', (select count(*) from public.chat_members m join public.chats c on c.id = m.chat_id
              where m.user_id = auth.uid() and not m.muted and c.last_at > greatest(m.read_at, m.cleared_at) and public.chat_unread(m) > 0),
    'messagesFrom', coalesce((select who from public.message_policies where user_id = auth.uid()), 'everyone'),
    'hasRecoveryCode', exists (select 1 from public.recovery_codes where user_id = auth.uid()));
$$;

-- ============================================================
-- 5. Reports and export
-- ============================================================
alter table public.reports drop constraint reports_target_kind_check;
alter table public.reports add constraint reports_target_kind_check check (target_kind in ('profile', 'essay', 'log', 'comment', 'list', 'message'));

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
    when 'comment' then select user_id, body || case when refs = '[]'::jsonb then '' else E'\n\n' || refs::text end into v_author, v_snapshot from public.comments where id = p_id and deleted_at is null;
    when 'profile' then select user_id, username || E'\n' || bio || E'\n' || coalesce(link, '') into v_author, v_snapshot from public.usernames where user_id = p_id;
    when 'list' then select user_id, left(title || E'\n\n' || description || E'\n\n' || coalesce(
        (select string_agg(i.title || ': ' || i.note, E'\n' order by i.position) from public.list_items i where i.list_id = p_id and i.note <> ''), ''), 4000)
      into v_author, v_snapshot from public.lists where id = p_id and is_public;
    -- Only somebody it was sent to can report it, and nothing else of the conversation is copied.
    when 'message' then select m.user_id, m.body || case when m.refs = '[]'::jsonb then '' else E'\n\n' || m.refs::text end into v_author, v_snapshot
      from public.chat_messages m join public.chat_members me on me.chat_id = m.chat_id and me.user_id = v_uid
      where m.id = p_id and m.deleted_at is null and m.kind = 'text' and m.created_at > me.cleared_at;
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

alter function public.export_own_data() rename to export_own_data_public;
create function public.export_own_data()
returns jsonb language sql security definer set search_path = public as $$
  select public.export_own_data_public() || jsonb_build_object(
    -- What they wrote themselves. What others wrote to them is theirs.
    'messages', (select coalesce(jsonb_agg(jsonb_build_object('body', m.body, 'refs', m.refs, 'createdAt', m.created_at, 'to',
        coalesce(nullif(c.title, ''), (select string_agg('@' || u.username, ', ' order by u.username) from public.chat_members o join public.usernames u on u.user_id = o.user_id
          where o.chat_id = c.id and o.user_id <> m.user_id), '')) order by m.created_at), '[]'::jsonb)
      from public.chat_messages m join public.chats c on c.id = m.chat_id where m.user_id = auth.uid() and m.kind = 'text' and m.deleted_at is null));
$$;

-- ============================================================
-- 6. Privileges
-- ============================================================
do $$
declare
  fn record;
begin
  for fn in
    select p.oid::regprocedure as sig, p.proname as name from pg_proc p
    where p.pronamespace = 'public'::regnamespace and p.prokind = 'f'
  loop
    if fn.name in ('is_quoted_from', 'clean_refs', 'ref_json', 'refs_json', 'forget_refs', 'comment_json', 'tell_named', 'tell_named_in_essay', 'message_refusal', 'chat_owner', 'message_json',
                   'chat_json', 'chat_unread', 'people_to_write', 'chat_event', 'join_chat', 'group_of', 'export_own_data_public') then
      execute format('revoke all on function %s from public, anon, authenticated', fn.sig);
    elsif fn.name in ('add_comment', 'my_chats', 'get_chat', 'start_chat', 'send_message', 'delete_message', 'read_chat', 'answer_request', 'mute_chat',
                      'leave_chat', 'rename_chat', 'add_to_chat', 'remove_from_chat', 'set_message_policy', 'my_social', 'report_content', 'export_own_data', 'list_notifications') then
      execute format('revoke all on function %s from public, anon', fn.sig);
      execute format('grant execute on function %s to authenticated', fn.sig);
    end if;
  end loop;
end;
$$;

commit;
