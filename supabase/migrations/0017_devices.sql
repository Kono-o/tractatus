-- 0017_devices — ADDITIVE. Where somebody is signed in, and a way to end one of those sessions.
--
-- Supabase keeps a row for each session with what the browser calls itself. Only its owner sees it,
-- and without the IP address, which is nobody's business on a screen that others may look at.
--
-- A token goes on working for up to an hour after its session has ended. So both functions ask for a
-- session that is still there: whoever was signed out cannot look at the others, or sign them out in turn.
--
-- Needs 0010. Does not depend on 0012 and may be applied before it.

begin;

create or replace function public.has_session()
returns boolean language sql stable security definer set search_path = public as $$
  select exists (select 1 from auth.sessions
    where user_id = auth.uid() and id::text = auth.jwt() ->> 'session_id' and (not_after is null or not_after > now()));
$$;

create or replace function public.my_sessions()
returns jsonb language sql stable security definer set search_path = public as $$
  select coalesce(jsonb_agg(jsonb_build_object('id', id, 'agent', agent, 'createdAt', created_at, 'seenAt', seen_at, 'current', current)
      order by current desc, seen_at desc, id), '[]')
  from (
    select s.id, left(coalesce(s.user_agent, ''), 400) as agent, s.created_at,
      -- `refreshed_at` is in UTC without saying so.
      greatest(s.created_at, s.updated_at, s.refreshed_at at time zone 'utc') as seen_at,
      s.id::text = auth.jwt() ->> 'session_id' as current
    from auth.sessions s
    where s.user_id = auth.uid() and (s.not_after is null or s.not_after > now()) and public.has_session()
  ) mine;
$$;

create or replace function public.end_session(p_id uuid)
returns jsonb language plpgsql volatile security definer set search_path = public as $$
begin
  if not public.has_session() then return public.refuse('unauthenticated', 'Your session expired. Sign in again.'); end if;
  -- One that is gone already is as good as ended.
  delete from auth.sessions where id = p_id and user_id = auth.uid();
  return jsonb_build_object('ok', true);
end;
$$;

revoke all on function public.has_session() from public, anon, authenticated;
revoke all on function public.my_sessions() from public, anon, authenticated;
revoke all on function public.end_session(uuid) from public, anon, authenticated;
grant execute on function public.my_sessions() to authenticated;
grant execute on function public.end_session(uuid) to authenticated;

commit;
