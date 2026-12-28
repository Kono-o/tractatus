-- 0021_push — ADDITIVE. Notifications on the phone or computer itself, also while Tractatus is closed.
--
-- A device that wants them leaves the address its push service gave it. Whenever there is a notification
-- or a message for somebody, their addresses and what happened go to /api/push on the website, which puts
-- it into words, encrypts it for each device and hands it over. Nothing is sent until `push_target` says
-- where that is, see docs/deploying.md.
--
-- Needs 0020. Does not depend on 0012 and may be applied before it.

begin;

do $$
begin
  -- Not in every Postgres, and without them everything else still works.
  if exists (select 1 from pg_available_extensions where name = 'pg_net') then create extension if not exists pg_net; end if;
  if exists (select 1 from pg_available_extensions where name = 'pg_cron') then create extension if not exists pg_cron; end if;
end;
$$;

-- ============================================================
-- 1. Which devices
-- ============================================================
create table public.push_devices (
  -- Nobody can guess one, so whoever knows it is the device or its push service. Only services we know,
  -- or the website could be made to call any address.
  endpoint text primary key check (length(endpoint) <= 1000
    and endpoint ~ '^https://(fcm\.googleapis\.com|([a-z0-9-]+\.)*push\.services\.mozilla\.com|web\.push\.apple\.com|([a-z0-9-]+\.)+notify\.windows\.com)/[^[:space:]]+$'),
  user_id uuid not null references auth.users (id) on delete cascade,
  -- Once this session has ended, nothing more is sent. Not a foreign key: the table is Supabase's.
  session_id text not null,
  key text not null check (key ~ '^[A-Za-z0-9_-]{87}$'),
  secret text not null check (secret ~ '^[A-Za-z0-9_-]{22}$'),
  saved_at timestamptz not null default now()
);
create index push_devices_user_idx on public.push_devices (user_id);

-- The website, and the word by which it knows that it is us. One row at most.
create table public.push_target (
  one boolean primary key default true check (one),
  url text not null check (url ~ '^https://'),
  token text not null check (length(token) >= 32)
);

alter table public.push_devices enable row level security;
alter table public.push_target enable row level security;
revoke all on table public.push_devices, public.push_target from anon, authenticated;

create function public.save_push(p_endpoint text, p_key text, p_secret text)
returns jsonb language plpgsql volatile security definer set search_path = public as $$
declare
  v_uid uuid := auth.uid();
begin
  if v_uid is null or not public.has_session() then return public.refuse('unauthenticated', 'Your session expired. Sign in again.'); end if;
  begin
    -- Whoever signed in last on this device is who it is for.
    insert into public.push_devices (endpoint, user_id, session_id, key, secret)
    values (p_endpoint, v_uid, auth.jwt() ->> 'session_id', p_key, p_secret)
    on conflict (endpoint) do update set user_id = excluded.user_id, session_id = excluded.session_id, key = excluded.key, secret = excluded.secret, saved_at = now();
  exception when check_violation or not_null_violation then
    return public.refuse('validation', 'This browser cannot get notifications.');
  end;
  -- What is left of sessions that are over, and more devices than anybody has.
  delete from public.push_devices d where d.user_id = v_uid and (
    not exists (select 1 from auth.sessions s where s.id::text = d.session_id)
    or d.endpoint in (select endpoint from public.push_devices where user_id = v_uid order by saved_at desc, endpoint offset 20));
  return jsonb_build_object('ok', true);
end;
$$;

-- Asked by a device that wants no more, signed in or not, and by the website for those that are gone.
create function public.drop_push(p_endpoints text[])
returns jsonb language sql volatile security definer set search_path = public as $$
  with gone as (delete from public.push_devices where endpoint = any (p_endpoints[1:200]) returning 1)
  select jsonb_build_object('ok', true, 'gone', (select count(*) from gone));
$$;

-- ============================================================
-- 2. Handing it over
-- ============================================================
-- Goes out after the transaction, so a slow answer holds nobody up. And whatever goes wrong here, what
-- somebody wrote is still written.
create function public.post_push(p_what jsonb, p_users uuid[])
returns void language plpgsql security definer set search_path = public as $$
declare
  v_target public.push_target;
  v_to jsonb;
begin
  select * into v_target from public.push_target;
  if not found or to_regnamespace('net') is null then return; end if;
  for v_to in
    select jsonb_agg(jsonb_build_object('endpoint', endpoint, 'key', key, 'secret', secret)) from (
      select d.*, (row_number() over (order by d.endpoint) - 1) / 100 as batch
      from public.push_devices d join auth.sessions s on s.id::text = d.session_id and (s.not_after is null or s.not_after > now())
      where d.user_id = any (p_users)
    ) devices group by batch
  loop
    execute 'select net.http_post(url := $1, body := $2, headers := $3, timeout_milliseconds := 20000)'
      using v_target.url, jsonb_build_object('what', p_what, 'to', v_to),
        jsonb_build_object('content-type', 'application/json', 'authorization', 'Bearer ' || v_target.token);
  end loop;
exception when others then
  raise warning 'post_push: %', sqlerrm;
end;
$$;

-- All that came of one statement together: an essay is news to every follower at once.
create function public.push_notifications()
returns trigger language plpgsql security definer set search_path = public as $$
declare
  r record;
begin
  if not exists (select 1 from public.push_target) then return null; end if;
  for r in
    select what, array_agg(user_id) as users from (
      select n.user_id, jsonb_build_object('kind', n.kind, 'actor', public.person_json(n.actor_id),
        'title', coalesce(e.title, l.title, n.year::text), 'slug', e.slug, 'bookId', public.normalize_book_id(l.book_id),
        'owner', public.person_json(coalesce(e.user_id, l.user_id)) ->> 'username',
        'mine', coalesce(coalesce(e.user_id, l.user_id) = n.user_id, false),
        'body', left(c.body, 300), 'commentId', n.comment_id) as what
      from fresh n
      left join public.essays e on e.id = n.essay_id
      left join public.reading_logs l on l.id = n.log_id
      left join public.comments c on c.id = n.comment_id
      where n.essay_id is null or e.is_public
    ) news group by what
  loop
    perform public.post_push(r.what, r.users);
  end loop;
  return null;
exception when others then
  raise warning 'push_notifications: %', sqlerrm;
  return null;
end;
$$;
create trigger push_notifications after insert on public.notifications
  referencing new table as fresh for each statement execute function public.push_notifications();

create function public.push_message()
returns trigger language plpgsql security definer set search_path = public as $$
declare
  r record;
begin
  if not exists (select 1 from public.push_target) then return null; end if;
  for r in
    select m.state = 'asked' as asked, array_agg(m.user_id) as users
    from public.chat_members m
    where m.chat_id = new.chat_id and m.user_id <> new.user_id and not m.muted
      and not exists (select 1 from public.blocks b where b.blocker_id = m.user_id and b.blocked_id = new.user_id)
      -- A stranger is heard once, and not again until they are answered.
      and (m.state = 'in' or not exists (select 1 from public.chat_messages x
        where x.chat_id = new.chat_id and x.kind = 'text' and x.id <> new.id and x.created_at > m.cleared_at))
    group by 1
  loop
    perform public.post_push((select jsonb_build_object('kind', 'message', 'chat', c.id, 'group', c.kind = 'group', 'title', c.title,
      'actor', public.person_json(new.user_id), 'body', left(new.body, 300), 'what', new.refs -> 0 ->> 'kind', 'asked', r.asked)
      from public.chats c where c.id = new.chat_id), r.users);
  end loop;
  return null;
exception when others then
  raise warning 'push_message: %', sqlerrm;
  return null;
end;
$$;
create trigger push_message after insert on public.chat_messages
  for each row when (new.kind = 'text') execute function public.push_message();

-- ============================================================
-- 3. The first of January
-- ============================================================
-- `year_is_here` waits for a device to ask. This tells everybody whose year has something in it, once.
create function public.tell_everyone_of_the_year(p_now timestamptz default now())
returns integer language plpgsql volatile security definer set search_path = public as $$
declare
  v_year integer := extract(year from p_now at time zone 'utc')::integer - 1;
  v_told integer;
begin
  if p_now > make_date(v_year + 1, 1, 9) then return 0; end if;
  insert into public.notifications (user_id, actor_id, kind, year)
  select u.user_id, u.user_id, 'year', v_year from public.usernames u
  where exists (select 1 from public.reading_logs where user_id = u.user_id and extract(year from end_date::date) = v_year)
    or exists (select 1 from public.essays where user_id = u.user_id and is_public and extract(year from published_at) = v_year)
    or exists (select 1 from public.essay_reads where user_id = u.user_id and year = v_year)
    or exists (select 1 from public.time_spent where user_id = u.user_id and day between make_date(v_year, 1, 1) and make_date(v_year, 12, 31))
  on conflict do nothing;
  get diagnostics v_told = row_count;
  return v_told;
end;
$$;

do $$
begin
  -- By then it is morning or later everywhere but in the Americas.
  if to_regnamespace('cron') is not null then
    perform cron.schedule('year-is-here', '0 9 1 1 *', 'select public.tell_everyone_of_the_year()');
  end if;
end;
$$;

revoke all on function public.save_push(text, text, text) from public, anon;
grant execute on function public.save_push(text, text, text) to authenticated;
revoke all on function public.drop_push(text[]) from public;
grant execute on function public.drop_push(text[]) to anon, authenticated;
revoke all on function public.post_push(jsonb, uuid[]) from public, anon, authenticated;
revoke all on function public.push_notifications() from public, anon, authenticated;
revoke all on function public.push_message() from public, anon, authenticated;
revoke all on function public.tell_everyone_of_the_year(timestamptz) from public, anon, authenticated;

commit;
