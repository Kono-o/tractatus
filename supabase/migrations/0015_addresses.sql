-- 0015_addresses — ADDITIVE. Addresses that stay short, belong to one thing only, and keep working.
--
--   * An essay's address has at most 60 characters and ends with a whole word. A title without any
--     letters from a to z gets a short code instead of "untitled-7".
--   * Drafts hold no address. It is given out on the first publish, so a forgotten draft no longer
--     makes the essay that is published call itself "-2".
--   * Authors can choose the address themselves. The ones before it lead to the essay for good, and
--     are never given to another one.
--   * A reader who changes their name keeps the old one: links with it still arrive, and nobody else
--     can take it and be found there.
--
-- Needs 0011 and 0013. Does not depend on 0012 and may be applied before it.

begin;

-- As in 0014: what changes by one line is changed by one line. If one is not as expected, nothing is applied.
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
-- 1. What an address looks like
-- ============================================================
-- Null when the title has nothing to make one of. src/lib/address.ts does the same for the page.
create or replace function public.short_address(p_title text)
returns text language sql immutable set search_path = public as $$
  select case
    when whole = 'untitled' then null
    when length(whole) <= 60 then whole
    -- The last word goes unless all of it fits, and then whatever a title would not end with.
    else left(regexp_replace(regexp_replace(left(whole, 61), '-[^-]*$', ''),
      '(-(a|an|and|as|at|but|by|for|from|in|is|it|its|of|on|or|that|the|to|was|which|with))+$', ''), 60) end
  from (select public.slugify(p_title) as whole) t;
$$;

-- No vowels, so that it never spells anything, and nothing that looks like something else.
create or replace function public.address_code(p_length integer default 6)
returns text language sql volatile set search_path = public as $$
  select string_agg(substr('bcdfghjkmnpqrstvwxz23456789', 1 + floor(random() * 27)::integer, 1), '') from generate_series(1, p_length);
$$;

-- What somebody asked for, without the full stop or bracket that came along when the link was copied.
create or replace function public.address_key(p_slug text)
returns text language sql immutable set search_path = public as $$
  select regexp_replace(lower(btrim(coalesce(p_slug, ''))), '[^a-z0-9]+$', '');
$$;

-- ============================================================
-- 2. Essays
-- ============================================================
create table public.old_addresses (
  user_id uuid not null references auth.users (id) on delete cascade,
  slug text not null,
  essay_id uuid not null references public.essays (id) on delete cascade,
  primary key (user_id, slug)
);
create index old_addresses_essay_idx on public.old_addresses (essay_id);
alter table public.old_addresses enable row level security;
revoke all on table public.old_addresses from anon, authenticated;

create or replace function public.essay_slug_for(p_user_id uuid, p_base text, p_ignore_id uuid)
returns text language plpgsql volatile security definer set search_path = public as $$
declare
  v_base text := public.short_address(p_base);
  v_slug text;
  n integer := 1;
begin
  -- Unique for each author, not everywhere: the page is /@username/slug, so two people may each
  -- publish "on-writing".
  loop
    v_slug := case when v_base is null then public.address_code()
                   when n = 1 then v_base
                   when n < 10 then v_base || '-' || n
                   else v_base || '-' || public.address_code() end;
    exit when not exists (select 1 from public.essays where user_id = p_user_id and slug = v_slug and id is distinct from p_ignore_id)
          and not exists (select 1 from public.old_addresses where user_id = p_user_id and slug = v_slug and essay_id is distinct from p_ignore_id);
    n := n + 1;
  end loop;
  return v_slug;
end;
$$;
revoke all on function public.essay_slug_for(uuid, text, uuid) from public, anon, authenticated;

create or replace function public.set_essays_published_at()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  if new.is_public and new.published_at is null then
    new.published_at := now();
    if new.slug ~ '^draft-[a-z0-9]{8}$' then
      -- One at a time, or two tabs publishing the same title would both be given the same address.
      perform pg_advisory_xact_lock(hashtextextended('essay:' || new.user_id::text, 0));
      new.slug := public.essay_slug_for(new.user_id, new.title, new.id);
    end if;
  end if;
  return new;
end;
$$;

select pg_temp.amend('public.save_essay(uuid, text, text, boolean, integer, uuid)',
  'public.essay_slug_for(v_uid, public.slugify(v_title), null), v_public', '''draft-'' || public.address_code(8), v_public');
select pg_temp.amend('public.save_essay(uuid, text, text, boolean, integer, uuid)', $old$    -- The slug follows the title until the essay is first published. After that it is somebody's
    -- bookmark and never moves.
    v_slug := v_existing.slug;
    if v_existing.published_at is null and v_title is distinct from v_existing.title then
      v_slug := public.essay_slug_for(v_uid, public.slugify(v_title), v_existing.id);
    end if;$old$, $new$    -- Given out when it is first published. After that it is somebody's bookmark, and moves only
    -- when the author says so.
    v_slug := v_existing.slug;$new$);

-- An address that was chosen. Like tags, it does not touch `rev`: an open editor has nothing that goes stale.
create or replace function public.save_essay_address(p_id uuid, p_slug text)
returns jsonb language plpgsql security definer set search_path = public as $$
declare
  v_uid uuid := auth.uid();
  v_slug text := public.short_address(p_slug);
  v_row public.essays;
begin
  if v_uid is null then return public.refuse('unauthenticated', 'Your session expired. Sign in again.'); end if;
  if not public.consume_bucket('essay_details', v_uid::text, 60, 60) then
    return public.refuse('rate_limited', 'You are saving very quickly. Wait a moment and try again.');
  end if;
  if v_slug is null then return public.refuse('validation', 'Make the address of letters from a to z and digits.', 'slug'); end if;

  perform pg_advisory_xact_lock(hashtextextended('essay:' || v_uid::text, 0));
  select * into v_row from public.essays where id = p_id and user_id = v_uid for update;
  if not found then return public.refuse('not_found', 'That essay no longer exists.'); end if;
  if v_row.slug <> v_slug then
    if exists (select 1 from public.essays where user_id = v_uid and slug = v_slug and id <> p_id)
       or exists (select 1 from public.old_addresses where user_id = v_uid and slug = v_slug and essay_id <> p_id) then
      return public.refuse('validation', 'Another of your essays has that address.', 'slug');
    end if;
    if v_row.published_at is not null then
      insert into public.old_addresses (user_id, slug, essay_id) values (v_uid, v_row.slug, p_id) on conflict do nothing;
    end if;
    delete from public.old_addresses where user_id = v_uid and slug = v_slug;
    update public.essays set slug = v_slug where id = p_id;
  end if;
  return jsonb_build_object('ok', true, 'slug', v_slug);
end;
$$;

-- The page compares what comes back with what it asked for, and moves on to the address of today.
select pg_temp.amend('public.get_essay(text, text)', 'and e.slug = lower(trim(coalesce(p_slug, '''')))
    and (e.is_public or e.user_id = auth.uid());', 'and (e.slug = public.address_key(p_slug)
      or e.id = (select o.essay_id from public.old_addresses o where o.user_id = e.user_id and o.slug = public.address_key(p_slug)))
    and (e.is_public or e.user_id = auth.uid())
  order by e.slug = public.address_key(p_slug) desc limit 1;');

-- A program may ask for an essay by an earlier address too, and for a draft by the one its title would
-- make, unless that could be more than one: what is asked for may be about to be deleted.
create or replace function public.essay_called(p_user_id uuid, p_name text)
returns uuid language sql stable security definer set search_path = public as $$
  select coalesce(
    (select id from public.essays where user_id = p_user_id and slug = lower(p_name)),
    (select essay_id from public.old_addresses where user_id = p_user_id and slug = lower(p_name)),
    (select min(id::text)::uuid from public.essays
     where user_id = p_user_id and published_at is null and public.short_address(title) = lower(p_name) having count(*) = 1));
$$;
revoke all on function public.essay_called(uuid, text) from public, anon, authenticated;

select pg_temp.amend('public.my_essays(text, text, text, text, timestamptz, boolean, text, boolean, integer, integer)',
  'or e.slug = lower(p_essay))', 'or e.id = (select public.essay_called(auth.uid(), p_essay)))');

-- ============================================================
-- 3. Lists
-- ============================================================
select pg_temp.amend('public.save_list(uuid, text, text, boolean, boolean, jsonb)',
  'v_base := btrim(left(public.slugify(v_title), 90), ''-'');', 'v_base := coalesce(public.short_address(v_title), public.address_code());');
select pg_temp.amend('public.get_list(text, text)', 'l.slug = lower(btrim(coalesce(p_slug, '''')))', 'l.slug = public.address_key(p_slug)');

-- ============================================================
-- 4. Names
-- ============================================================
create table public.old_usernames (
  username text primary key,
  user_id uuid not null references auth.users (id) on delete cascade,
  left_at timestamptz not null default clock_timestamp()
);
create index old_usernames_user_idx on public.old_usernames (user_id, left_at desc);
alter table public.old_usernames enable row level security;
revoke all on table public.old_usernames from anon, authenticated;

create or replace function public.keep_old_username()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  if exists (select 1 from public.old_usernames where username = new.username and user_id <> new.user_id) then
    raise exception 'Username already taken' using errcode = '23505';
  end if;
  delete from public.old_usernames where username = new.username;
  if tg_op = 'UPDATE' and old.username <> new.username then
    insert into public.old_usernames (username, user_id) values (old.username, old.user_id) on conflict do nothing;
    -- Five are kept. Nobody gets to hold every name there is.
    delete from public.old_usernames where username in (
      select username from public.old_usernames where user_id = new.user_id order by left_at desc offset 5);
  end if;
  return new;
end;
$$;
revoke all on function public.keep_old_username() from public, anon, authenticated;
create trigger usernames_keep_old before insert or update of username on public.usernames
  for each row execute function public.keep_old_username();

-- Security definer, because old names are nobody's to list.
create or replace function public.username_to_uuid(p_username text)
returns uuid language sql stable security definer set search_path = public as $$
  select coalesce(
    (select user_id from public.usernames where username = lower(btrim(coalesce(p_username, '')))),
    (select user_id from public.old_usernames where username = lower(btrim(coalesce(p_username, '')))));
$$;

select pg_temp.amend('public.public_profile(text)', 'username = lower(trim(coalesce(p_username, '''')))', 'user_id = public.username_to_uuid(p_username)');
select pg_temp.amend('public.get_log(text, text)', 'u.username = lower(trim(coalesce(p_username, '''')))', 'u.user_id = public.username_to_uuid(p_username)');
select pg_temp.amend('public.is_username_available(text)', 'return not exists (select 1 from public.usernames where username = u);',
  'return not exists (select 1 from public.usernames where username = u)
    and not exists (select 1 from public.old_usernames where username = u and user_id is distinct from auth.uid());');

-- Names that would pass for the site itself, or for one of its pages.
create or replace function public.is_reserved_username(p_username text)
returns boolean language sql immutable set search_path = public as $$
  select lower(trim(coalesce(p_username, ''))) = any (array[
    'about', 'admin', 'administrator', 'api', 'app', 'assets', 'auth', 'author', 'authors', 'blog', 'book', 'books', 'callback',
    'contact', 'developers', 'diary', 'essay', 'essays', 'feed', 'help', 'home', 'keys', 'list', 'lists', 'login', 'logout', 'me',
    'moderator', 'new', 'not-found', 'notifications', 'null', 'official', 'offline', 'privacy', 'reset', 'review', 'reviews',
    'root', 'saved', 'search', 'security', 'settings', 'shelf', 'signup', 'sign-up', 'sitemap', 'staff', 'status', 'support',
    'tag', 'tags', 'terms', 'tog', 'tractatus', 'undefined', 'user', 'users', 'write', 'www'
  ]);
$$;

-- ============================================================
-- 5. What is there already
-- ============================================================
-- Drafts let go of the addresses they hold. Published essays with a long one, or with none to speak
-- of, get a new one, and the old one leads to it. None of this is an edit, so no date moves.
alter table public.essays disable trigger essays_set_updated_at;

update public.essays set slug = 'draft-' || public.address_code(8) where published_at is null;

do $$
declare
  e record;
begin
  for e in select id, user_id, title, slug from public.essays
    where published_at is not null and (length(slug) > 60 or slug ~ '^untitled(-\d+)?$') order by published_at
  loop
    insert into public.old_addresses (user_id, slug, essay_id) values (e.user_id, e.slug, e.id);
    update public.essays set slug = public.essay_slug_for(e.user_id, e.title, e.id) where id = e.id;
  end loop;
end;
$$;

alter table public.essays enable trigger essays_set_updated_at;

revoke all on function public.save_essay_address(uuid, text) from public, anon, authenticated;
grant execute on function public.save_essay_address(uuid, text) to authenticated;
grant execute on function public.short_address(text), public.address_key(text) to anon, authenticated;

commit;
