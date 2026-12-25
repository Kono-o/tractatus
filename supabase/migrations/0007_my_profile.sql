-- 0007_my_profile: the signed-in user's own card, in one round trip.
--
-- Without it the app shell needed a direct read of `usernames` to discover the current username
-- and then `public_profile` to get the counts — two queries, and the first one only worked because
-- the username row happened to be selectable by its owner.

create or replace function public.my_profile()
returns jsonb
language plpgsql
stable
security invoker
set search_path = public
as $$
declare
  v_uid uuid := auth.uid();
  v_profile jsonb;
begin
  if v_uid is null then
    return null;
  end if;

  -- Counts are subqueries rather than joins: joining four one-to-many tables multiplies rows and
  -- every count would need count(distinct).
  select jsonb_build_object(
      'userId', u.user_id,
      'username', u.username,
      'avatarUrl', u.avatar_url,
      'avatarSeed', u.avatar_seed,
      'joinedAt', u.created_at,
      'essayCount', (select count(*) from public.essays e where e.user_id = u.user_id),
      'draftCount', (select count(*) from public.essays e where e.user_id = u.user_id and e.is_public = false),
      'publicEssayCount', (select count(*) from public.essays e where e.user_id = u.user_id and e.is_public = true),
      'logCount', (select count(*) from public.reading_logs l where l.user_id = u.user_id),
      'shelfCount', (select count(*) from public.reading_list r where r.user_id = u.user_id)
    )
  into v_profile
  from public.usernames u
  where u.user_id = v_uid;

  return v_profile;
end;
$$;

revoke all on function public.my_profile() from public;
grant execute on function public.my_profile() to authenticated;
