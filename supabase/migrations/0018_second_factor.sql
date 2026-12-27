-- 0018_second_factor — ADDITIVE. A code from an authenticator app, for accounts that ask for one.
--
-- Supabase keeps the keys of those apps and checks the codes. A session that began with a password alone
-- says `aal1`, and `aal2` once the code was right. Asking for the code is up to the app, so that this is
-- worth something the database has to turn the first kind away by itself.
--
-- PostgREST runs `before_request` ahead of every call, so that is one place instead of sixty functions.
-- Realtime does not go through PostgREST, and has policies for the tables it can see.
--
-- API keys are not asked for a code. They are made by somebody who has given one.
--
-- Needs 0010. Does not depend on 0012 and may be applied before it.

begin;

create or replace function public.second_factor_done()
returns boolean language sql stable security definer set search_path = '' as $$
  select coalesce(auth.jwt() ->> 'aal', '') = 'aal2'
    or not exists (select 1 from auth.mfa_factors where user_id = (nullif(auth.jwt() ->> 'sub', ''))::uuid and status = 'verified');
$$;

create or replace function public.before_request()
returns void language plpgsql stable security definer set search_path = '' as $$
begin
  if not public.second_factor_done() then
    raise sqlstate 'PT403' using message = 'second_factor_required';
  end if;
end;
$$;

revoke all on function public.second_factor_done() from public;
revoke all on function public.before_request() from public;
grant execute on function public.second_factor_done() to anon, authenticated, service_role;
grant execute on function public.before_request() to anon, authenticated, service_role;

create policy "usernames_second_factor" on public.usernames as restrictive to authenticated using ((select public.second_factor_done()));
create policy "essays_second_factor" on public.essays as restrictive to authenticated using ((select public.second_factor_done()));
create policy "reading_logs_second_factor" on public.reading_logs as restrictive to authenticated using ((select public.second_factor_done()));

-- As in 0010, and it lets go of the authenticator app too. Whoever lost their phone has no other way back in.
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
  delete from auth.mfa_factors where user_id = v_uid;
  -- Whoever else was signed in is not any more.
  delete from auth.sessions where user_id = v_uid;
  return jsonb_build_object('ok', true);
end;
$$;

alter role authenticator set pgrst.db_pre_request = 'public.before_request';
notify pgrst, 'reload config';

commit;
