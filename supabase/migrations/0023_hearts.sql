-- Hearts on comments and messages, comments that an author pins, and messages that are unsent.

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
-- 1. Comments
-- ============================================================
create table public.comment_likes (
  comment_id uuid not null references public.comments (id) on delete cascade,
  user_id uuid not null references auth.users (id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (comment_id, user_id)
);
create index comment_likes_user_idx on public.comment_likes (user_id);
alter table public.comments add column pinned_at timestamptz;

create function public.comment_owner(c public.comments)
returns uuid language sql stable security definer set search_path = public as $$
  select case when c.essay_id is not null then public.target_owner('essay', c.essay_id) else public.target_owner('log', c.log_id) end;
$$;

-- `hearted` is a like from whoever wrote the page, which everybody may know of. Of all others there is only the number.
create or replace function public.comment_json(c public.comments)
returns jsonb language sql stable security definer set search_path = public as $$
  select jsonb_build_object('id', c.id, 'parentId', c.parent_id, 'createdAt', c.created_at,
    'body', case when c.deleted_at is null then c.body end,
    'refs', case when c.deleted_at is null then public.refs_json(c.refs) else '[]'::jsonb end,
    'author', case when c.deleted_at is null then public.person_json(c.user_id) end,
    'likeCount', (select count(*) from public.comment_likes where comment_id = c.id),
    'liked', exists (select 1 from public.comment_likes where comment_id = c.id and user_id = auth.uid()),
    'hearted', exists (select 1 from public.comment_likes where comment_id = c.id and user_id = public.comment_owner(c) and user_id <> c.user_id),
    'pinned', c.pinned_at is not null);
$$;

-- What is pinned comes first, and is never among those too old to be shown.
select pg_temp.amend('public.discussion(text, uuid)', 'order by c.created_at, c.id', 'order by c.pinned_at nulls last, c.created_at, c.id');
select pg_temp.amend('public.discussion(text, uuid)', 'order by created_at desc, id desc limit 500', 'order by (pinned_at is null), created_at desc, id desc limit 500');

-- A comment that is deleted while it has answers keeps its place, and nothing else.
create or replace function public.forget_refs()
returns trigger language plpgsql set search_path = public as $$
begin
  new.refs := '[]'::jsonb;
  new.pinned_at := null;
  delete from public.comment_likes where comment_id = new.id;
  return new;
end;
$$;

alter table public.notifications drop constraint notifications_kind_check;
alter table public.notifications add constraint notifications_kind_check
  check (kind in ('follow', 'like', 'comment', 'reply', 'publish', 'mention', 'cite', 'year', 'comment_like', 'pin'));
create unique index notifications_comment_like_key on public.notifications (user_id, actor_id, kind, comment_id) where kind in ('comment_like', 'pin');
select pg_temp.amend('public.list_notifications(integer, text, boolean)', 'not in (''mention'', ''cite'', ''year'')', 'not in (''mention'', ''cite'', ''year'', ''comment_like'', ''pin'')');

create function public.set_comment_like(p_id uuid, p_on boolean)
returns jsonb language plpgsql security definer set search_path = public as $$
declare
  v_uid uuid := auth.uid();
  v_row public.comments;
  v_json jsonb;
begin
  if v_uid is null then return public.refuse('unauthenticated', 'Your session expired. Sign in again.'); end if;
  select * into v_row from public.comments where id = p_id and deleted_at is null;
  if not found or public.comment_owner(v_row) is null then return public.refuse('not_found', 'That comment is no longer here.'); end if;
  if not public.consume_bucket('like', v_uid::text, 300, 3600) then
    return public.refuse('rate_limited', 'Too many likes at once. Try again later.');
  end if;

  if coalesce(p_on, false) then
    if public.blocked_between(v_uid, v_row.user_id) or public.blocked_between(v_uid, public.comment_owner(v_row)) then
      return public.refuse('validation', 'You cannot like this.');
    end if;
    insert into public.comment_likes (comment_id, user_id) values (p_id, v_uid) on conflict do nothing;
    if found then perform public.notify(v_row.user_id, v_uid, 'comment_like', v_row.essay_id, v_row.log_id, p_id); end if;
  else
    delete from public.comment_likes where comment_id = p_id and user_id = v_uid;
    delete from public.notifications where comment_id = p_id and actor_id = v_uid and kind = 'comment_like' and read_at is null;
  end if;
  v_json := public.comment_json(v_row);
  return jsonb_build_object('ok', true, 'liked', v_json -> 'liked', 'likeCount', v_json -> 'likeCount', 'hearted', v_json -> 'hearted');
end;
$$;

-- Up to three, on one's own page. An answer belongs under what it answers, so only what begins a thread.
create function public.set_comment_pin(p_id uuid, p_on boolean)
returns jsonb language plpgsql security definer set search_path = public as $$
declare
  v_uid uuid := auth.uid();
  v_row public.comments;
begin
  if v_uid is null then return public.refuse('unauthenticated', 'Your session expired. Sign in again.'); end if;
  select * into v_row from public.comments where id = p_id and deleted_at is null;
  if not found or v_uid is distinct from public.comment_owner(v_row) then return public.refuse('not_found', 'That comment is no longer here.'); end if;
  if v_row.parent_id is not null then return public.refuse('validation', 'Only a comment that begins a thread can be pinned.'); end if;

  if not coalesce(p_on, false) then
    update public.comments set pinned_at = null where id = p_id;
    delete from public.notifications where comment_id = p_id and kind = 'pin' and read_at is null;
  elsif v_row.pinned_at is null then
    -- One at a time, so that two at once cannot make four.
    perform pg_advisory_xact_lock(hashtextextended('pin/' || coalesce(v_row.essay_id, v_row.log_id)::text, 0));
    if (select count(*) from public.comments where pinned_at is not null and (essay_id = v_row.essay_id or log_id = v_row.log_id)) >= 3 then
      return public.refuse('limit', 'You can pin up to three comments. Unpin one first.');
    end if;
    update public.comments set pinned_at = clock_timestamp() where id = p_id;
    perform public.notify(v_row.user_id, v_uid, 'pin', v_row.essay_id, v_row.log_id, p_id);
  end if;
  return jsonb_build_object('ok', true, 'pinned', coalesce(p_on, false));
end;
$$;

-- ============================================================
-- 2. Messages
-- ============================================================
create table public.message_likes (
  message_id uuid not null references public.chat_messages (id) on delete cascade,
  user_id uuid not null references auth.users (id) on delete cascade,
  created_at timestamptz not null default clock_timestamp(),
  primary key (message_id, user_id)
);
create index message_likes_user_idx on public.message_likes (user_id);

create or replace function public.message_json(m public.chat_messages)
returns jsonb language sql stable security definer set search_path = public as $$
  select jsonb_build_object('id', m.id, 'kind', m.kind, 'author', public.person_json(m.user_id), 'createdAt', m.created_at,
    'deleted', m.deleted_at is not null,
    'body', case when m.deleted_at is null then m.body else '' end,
    'refs', case when m.deleted_at is null then public.refs_json(m.refs) else '[]'::jsonb end,
    'likes', (select coalesce(jsonb_agg(k.user_id order by k.created_at, k.user_id), '[]'::jsonb) from public.message_likes k where k.message_id = m.id),
    'reply', case when m.deleted_at is null then (
      select jsonb_build_object('id', r.id, 'username', (select username from public.usernames where user_id = r.user_id),
        'body', case when r.deleted_at is null then left(r.body, 160) else '' end,
        'what', r.refs -> 0 ->> 'kind', 'deleted', r.deleted_at is not null)
      from public.chat_messages r where r.id = m.reply_to) end);
$$;

create function public.set_message_like(p_id uuid, p_on boolean)
returns jsonb language plpgsql security definer set search_path = public as $$
declare
  v_uid uuid := auth.uid();
  v_row public.chat_messages;
begin
  if v_uid is null then return public.refuse('unauthenticated', 'Your session expired. Sign in again.'); end if;
  -- To like is to answer, so whoever was asked has to accept first.
  select x.* into v_row from public.chat_messages x join public.chat_members m on m.chat_id = x.chat_id and m.user_id = v_uid and m.state = 'in'
  where x.id = p_id and x.kind = 'text' and x.deleted_at is null and x.created_at > m.cleared_at;
  if not found then return public.refuse('not_found', 'That message is no longer here.'); end if;
  if not public.consume_bucket('like', v_uid::text, 300, 3600) then
    return public.refuse('rate_limited', 'Too many likes at once. Try again later.');
  end if;

  if coalesce(p_on, false) then
    if public.blocked_between(v_uid, v_row.user_id) then return public.refuse('validation', 'You cannot like this.'); end if;
    insert into public.message_likes (message_id, user_id) values (p_id, v_uid) on conflict do nothing;
  else
    delete from public.message_likes where message_id = p_id and user_id = v_uid;
  end if;
  -- So that whoever has the conversation open gets it again.
  if found then update public.chat_messages set changed_at = clock_timestamp() where id = p_id returning * into v_row; end if;
  return jsonb_build_object('ok', true, 'message', public.message_json(v_row));
end;
$$;

-- Yours only, and then it was never there. The row stays without its words, so that a conversation that is
-- open somewhere hears of it, and so do the answers that repeated some of it.
create or replace function public.delete_message(p_id uuid)
returns jsonb language plpgsql security definer set search_path = public as $$
declare
  v_chat uuid;
begin
  if auth.uid() is null then return public.refuse('unauthenticated', 'Your session expired. Sign in again.'); end if;
  update public.chat_messages set body = '', refs = '[]'::jsonb, deleted_at = now(), changed_at = clock_timestamp()
  where id = p_id and user_id = auth.uid() and kind = 'text' and deleted_at is null
  returning chat_id into v_chat;
  if not found then return public.refuse('not_found', 'That message is already gone.'); end if;
  delete from public.message_likes where message_id = p_id;
  update public.chat_messages set changed_at = clock_timestamp() where reply_to = p_id;
  -- Back to where it was in the list. One with nothing left in it is out of sight, as before the first message.
  update public.chats c set last_at = coalesce((select max(m.created_at) from public.chat_messages m where m.chat_id = c.id and m.deleted_at is null), c.created_at)
  where c.id = v_chat;
  return jsonb_build_object('ok', true, 'id', p_id);
end;
$$;

-- What is gone is only told to a conversation that is open and may still show it.
select pg_temp.amend('public.get_chat(uuid, integer, text, timestamptz)', '(p_since is null or m.changed_at > p_since)', 'case when p_since is null then m.deleted_at is null else m.changed_at > p_since end');
select pg_temp.amend('public.chat_json(public.chats, public.chat_members)', 'x.created_at > m.cleared_at', 'x.created_at > m.cleared_at and x.deleted_at is null');

-- Whoever wrote it hears of it on their devices. There is no list of these, it is in the conversation.
create function public.push_message_like()
returns trigger language plpgsql security definer set search_path = public as $$
declare
  v_users uuid[];
begin
  if not exists (select 1 from public.push_target) then return null; end if;
  select array_agg(m.user_id) into v_users
  from public.chat_messages x join public.chat_members m on m.chat_id = x.chat_id and m.user_id = x.user_id
  where x.id = new.message_id and m.user_id <> new.user_id and m.state = 'in' and not m.muted and not public.blocked_between(m.user_id, new.user_id);
  if v_users is null then return null; end if;
  perform public.post_push((select jsonb_build_object('kind', 'message_like', 'chat', c.id, 'group', c.kind = 'group', 'title', c.title,
    'actor', public.person_json(new.user_id), 'body', left(x.body, 300), 'what', x.refs -> 0 ->> 'kind', 'asked', false)
    from public.chat_messages x join public.chats c on c.id = x.chat_id where x.id = new.message_id), v_users);
  return null;
exception when others then
  raise warning 'push_message_like: %', sqlerrm;
  return null;
end;
$$;
create trigger push_message_like after insert on public.message_likes for each row execute function public.push_message_like();

-- ============================================================
-- 3. Export and privileges
-- ============================================================
select pg_temp.amend('public.export_own_data()', '''read'', (select', '''likedComments'', (select coalesce(jsonb_agg(jsonb_build_object(''body'', left(c.body, 200), ''createdAt'', k.created_at) order by k.created_at), ''[]''::jsonb)
      from public.comment_likes k join public.comments c on c.id = k.comment_id where k.user_id = auth.uid()),
    ''likedMessages'', (select coalesce(jsonb_agg(jsonb_build_object(''createdAt'', k.created_at) order by k.created_at), ''[]''::jsonb) from public.message_likes k where k.user_id = auth.uid()),
    ''read'', (select');

do $$
declare
  t text;
  fn record;
begin
  foreach t in array array['comment_likes', 'message_likes'] loop
    execute format('alter table public.%I enable row level security', t);
    execute format('revoke all on table public.%I from anon, authenticated', t);
  end loop;
  for fn in
    select p.oid::regprocedure as sig, p.proname as name from pg_proc p
    where p.pronamespace = 'public'::regnamespace and p.prokind = 'f'
  loop
    if fn.name in ('comment_owner', 'comment_json', 'message_json', 'forget_refs', 'push_message_like') then
      execute format('revoke all on function %s from public, anon, authenticated', fn.sig);
    elsif fn.name in ('set_comment_like', 'set_comment_pin', 'set_message_like', 'delete_message') then
      execute format('revoke all on function %s from public, anon', fn.sig);
      execute format('grant execute on function %s to authenticated', fn.sig);
    end if;
  end loop;
end;
$$;

commit;
