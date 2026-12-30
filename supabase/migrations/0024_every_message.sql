-- 0024_every_message — ADDITIVE. Every message is told to the phones and computers of whoever it is for.
--
-- Until now somebody who had not accepted a conversation yet heard of the first message only, and of
-- nothing that came after it. Between two people there can be five before they answer, and now all of them
-- are told. An invitation to a group is still told once, or strangers could go on for ever. And what is
-- sent is called by its name: "Sent a book: Ethics".
--
-- Needs 0023. Does not depend on 0012 and may be applied before it.

begin;

-- What the things that hang on a message are called, for a line about them. Null where there are none, or they are gone.
create function public.refs_title(p_refs jsonb)
returns text language sql stable security definer set search_path = public as $$
  select left(nullif(btrim(coalesce(r ->> 'title', '@' || (r -> 'author' ->> 'username'), '')), ''), 120)
  from (select public.ref_json(p_refs -> 0) as r where jsonb_array_length(coalesce(p_refs, '[]'::jsonb)) > 0) first;
$$;

create or replace function public.push_message()
returns trigger language plpgsql security definer set search_path = public as $$
declare
  r record;
begin
  if not exists (select 1 from public.push_target) then return null; end if;
  for r in
    select m.state = 'asked' as asked, array_agg(m.user_id) as users
    from public.chat_members m join public.chats c on c.id = m.chat_id
    where m.chat_id = new.chat_id and m.user_id <> new.user_id and not m.muted
      and not exists (select 1 from public.blocks b where b.blocker_id = m.user_id and b.blocked_id = new.user_id)
      and (m.state = 'in' or c.kind = 'pair' or not exists (select 1 from public.chat_messages x
        where x.chat_id = new.chat_id and x.kind = 'text' and x.id <> new.id and x.created_at > m.cleared_at))
    group by 1
  loop
    perform public.post_push((select jsonb_build_object('kind', 'message', 'chat', c.id, 'group', c.kind = 'group', 'title', c.title,
      'actor', public.person_json(new.user_id), 'body', left(new.body, 300), 'what', new.refs -> 0 ->> 'kind', 'asked', r.asked,
      'about', public.refs_title(new.refs), 'many', jsonb_array_length(coalesce(new.refs, '[]'::jsonb)))
      from public.chats c where c.id = new.chat_id), r.users);
  end loop;
  return null;
exception when others then
  raise warning 'push_message: %', sqlerrm;
  return null;
end;
$$;

create or replace function public.push_message_like()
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
    'actor', public.person_json(new.user_id), 'body', left(x.body, 300), 'what', x.refs -> 0 ->> 'kind', 'asked', false,
    'about', public.refs_title(x.refs), 'many', jsonb_array_length(coalesce(x.refs, '[]'::jsonb)))
    from public.chat_messages x join public.chats c on c.id = x.chat_id where x.id = new.message_id), v_users);
  return null;
exception when others then
  raise warning 'push_message_like: %', sqlerrm;
  return null;
end;
$$;

revoke all on function public.refs_title(jsonb) from public, anon, authenticated;
revoke all on function public.push_message() from public, anon, authenticated;
revoke all on function public.push_message_like() from public, anon, authenticated;

commit;
