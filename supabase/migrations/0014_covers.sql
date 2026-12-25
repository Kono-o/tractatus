-- 0014_covers — ADDITIVE. A picture for every essay, and an end to pictures nobody uses.
--
--   * Essays get a cover, which cards, the essay itself and link previews show.
--   * Pictures are named after what is in them, so the same one is stored once.
--   * Pictures no essay has used for a month are let go, a few at a time, whenever a new one arrives.
--   * Cards understand callouts, spoilers, embeds and link cards.
--
-- Needs 0011 and 0013. Does not depend on 0012 and may be applied before it.

begin;

-- ============================================================
-- 1. Covers
-- ============================================================
-- {"url", "x", "y", "colors"}: x and y say which part to keep when it is cut to another shape.
alter table public.essays add column if not exists cover jsonb;

create or replace function public.clean_cover(p_cover jsonb)
returns jsonb language sql immutable set search_path = public as $$
  select case when p_cover ->> 'url' ~ '^https://[^\s"''<>\\]+$' and length(p_cover ->> 'url') <= 1000 then jsonb_strip_nulls(jsonb_build_object(
    'url', p_cover ->> 'url',
    'x', least(100, greatest(0, case when jsonb_typeof(p_cover -> 'x') = 'number' then round((p_cover ->> 'x')::numeric) else 50 end)),
    'y', least(100, greatest(0, case when jsonb_typeof(p_cover -> 'y') = 'number' then round((p_cover ->> 'y')::numeric) else 50 end)),
    'colors', case when jsonb_typeof(p_cover -> 'colors') = 'array' and jsonb_array_length(p_cover -> 'colors') = 5
                and not exists (select 1 from jsonb_array_elements(p_cover -> 'colors') c where jsonb_typeof(c) <> 'string' or c #>> '{}' !~ '^#[0-9a-f]{6}$')
              then p_cover -> 'colors' end)) end;
$$;

-- Like tags, a cover does not touch `rev`: an open editor has nothing that goes stale.
create or replace function public.save_essay_cover(p_id uuid, p_cover jsonb)
returns jsonb language plpgsql security definer set search_path = public as $$
declare
  v_uid uuid := auth.uid();
  v_cover jsonb := public.clean_cover(p_cover);
begin
  if v_uid is null then return public.refuse('unauthenticated', 'Your session expired. Sign in again.'); end if;
  if not public.consume_bucket('essay_details', v_uid::text, 60, 60) then
    return public.refuse('rate_limited', 'You are saving very quickly. Wait a moment and try again.');
  end if;
  if v_cover is null and p_cover is not null and p_cover <> 'null'::jsonb then
    return public.refuse('validation', 'Use the full https:// address of the picture.', 'cover');
  end if;
  update public.essays set cover = v_cover where id = p_id and user_id = v_uid;
  if not found then return public.refuse('not_found', 'That essay no longer exists.'); end if;
  return jsonb_build_object('ok', true, 'cover', v_cover);
end;
$$;

-- ============================================================
-- 2. Everything that describes an essay mentions its cover
-- ============================================================
-- Each of these changes by one line, so the line is changed instead of repeating them whole. If one
-- is not as expected, nothing is applied.
create function pg_temp.amend(p_fn regprocedure, p_from text, p_to text)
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

select pg_temp.amend('public.essay_card(public.essays)', '''excerpt'', e.excerpt,', '''excerpt'', e.excerpt, ''cover'', e.cover,');
select pg_temp.amend('public.get_essay(text, text)', '''summary'', e.summary,', '''summary'', e.summary, ''cover'', e.cover,');
select pg_temp.amend('public.get_own_essay(uuid)', '''summary'', e.summary,', '''summary'', e.summary, ''cover'', e.cover,');
select pg_temp.amend('public.my_essays(text, text, text, text, timestamptz, boolean, text, boolean, integer, integer)', '''summary'', e.summary,', '''summary'', e.summary, ''cover'', e.cover,');
select pg_temp.amend('public.list_essays(text, integer, text, boolean)', '''excerpt'', excerpt,', '''excerpt'', excerpt, ''cover'', cover,');
select pg_temp.amend('public.search_essays(text, integer)', 'e.excerpt, e.word_count,', 'e.excerpt, e.cover, e.word_count,');
select pg_temp.amend('public.search_essays(text, integer)', '''excerpt'', excerpt,', '''excerpt'', excerpt, ''cover'', cover,');
select pg_temp.amend('public.export_own_data()', '''summary'', summary,', '''summary'', summary, ''cover'', cover,');
select pg_temp.amend('public.api_call(text, jsonb)', '''save_essay_details'',', '''save_essay_details'', ''save_essay_cover'',');

-- What is not prose stays off cards and out of the word count, and a spoiler does not give itself away.
select pg_temp.amend('public.essay_plaintext(text)', '  -- Line-level markers.', $new$  t := regexp_replace(t, '(^|\n){1,1}?:::\s*card\s*\n.*?\n:::[ \t]*(?=\n|$)', E'\\1', 'g');
  t := regexp_replace(t, '(?<!\\)\|\|([^\s|]|[^\s|][^\n]*?[^\s|])\|\|(?!\|)', '…', 'g');
  t := regexp_replace(t, '(?n)^\s*https?://\S+\s*$', '', 'g');
  t := regexp_replace(t, '(?n)^((?:\s*>)+\s*)\[![a-zA-Z]+\][-+]?', '\1', 'g');
  t := regexp_replace(t, '(!\[[^\]]*\]\([^)]*\))\{\.\w+\}', '\1', 'g');

  -- Line-level markers.$new$);
select pg_temp.amend('public.essay_plaintext(text)', 't := replace(t, ''&amp;'', ''&'');', 't := replace(replace(t, ''&#124;'', ''|''), ''&amp;'', ''&'');');

-- ============================================================
-- 3. Pictures
-- ============================================================
-- When it was last seen in use. Nothing is looked at twice in a month.
alter table public.uploads add column if not exists checked_at timestamptz;

create or replace function public.record_upload(p_key text, p_bytes integer)
returns jsonb language plpgsql security definer set search_path = public as $$
declare
  v_uid uuid := auth.uid();
begin
  if v_uid is null then return public.refuse('unauthenticated', 'Your session expired. Sign in again.'); end if;
  if not public.consume_bucket('upload', v_uid::text, 60, 3600) then
    return public.refuse('rate_limited', 'That is a lot of pictures for one hour. Try again later.');
  end if;
  if p_key is null or p_key !~ ('^images/' || v_uid || '/[a-z0-9-]{8,64}\.(jpg|png|webp|gif)$') or p_bytes is null or p_bytes not between 1 and 4194304 then
    return public.refuse('validation', 'That picture cannot be stored.');
  end if;
  -- The name is made from the bytes, so this is the same picture and takes no more room.
  update public.uploads set checked_at = now() where key = p_key and user_id = v_uid;
  if found then return jsonb_build_object('ok', true, 'known', true); end if;
  if (select coalesce(sum(bytes), 0) from public.uploads where user_id = v_uid) + p_bytes > 200 * 1048576 then
    return public.refuse('limit', 'Your pictures have filled the 200 MB there is room for. Link to this one instead.');
  end if;
  insert into public.uploads (key, user_id, bytes) values (p_key, v_uid, p_bytes);
  return jsonb_build_object('ok', true, 'known', false);
exception when unique_violation then
  return public.refuse('validation', 'That picture is already stored.');
end;
$$;

-- Forgets a few of the reader's pictures that nothing has mentioned for a month, and says which, so
-- that the web server can throw them away. A month, because a device may hold writing that uses one
-- and has not been sent yet.
create or replace function public.sweep_uploads()
returns text[] language plpgsql security definer set search_path = public as $$
declare
  v_uid uuid := auth.uid();
  v_old text[];
  v_used text[];
begin
  if v_uid is null then return '{}'; end if;
  select coalesce(array_agg(key), '{}') into v_old from (
    select key from public.uploads
    where user_id = v_uid and coalesce(checked_at, created_at) < now() - interval '30 days'
    order by coalesce(checked_at, created_at) limit 10 for update skip locked) old;
  if v_old = '{}' then return v_old; end if;

  select coalesce(array_agg(k), '{}') into v_used from unnest(v_old) k
  where exists (select 1 from public.essays e where e.user_id = v_uid and (position(k in e.content) > 0 or position(k in coalesce(e.cover ->> 'url', '')) > 0))
     or exists (select 1 from public.essay_versions v join public.essays e on e.id = v.essay_id where e.user_id = v_uid and position(k in v.content) > 0)
     or exists (select 1 from public.reading_logs l where l.user_id = v_uid and position(k in coalesce(l.review, '')) > 0);

  update public.uploads set checked_at = now() where key = any (v_used);
  delete from public.uploads where user_id = v_uid and key = any (v_old) and key <> all (v_used);
  return (select coalesce(array_agg(k), '{}') from unnest(v_old) k where k <> all (v_used));
end;
$$;

-- Looking up what a link leads to makes the server visit other sites, so it is counted.
create or replace function public.take_lookup()
returns jsonb language plpgsql security definer set search_path = public as $$
begin
  if auth.uid() is null then return public.refuse('unauthenticated', 'Your session expired. Sign in again.'); end if;
  if not public.consume_bucket('lookup', auth.uid()::text, 60, 600) then
    return public.refuse('rate_limited', 'That is a lot of links at once. Wait a few minutes.');
  end if;
  return jsonb_build_object('ok', true);
end;
$$;

revoke all on function public.clean_cover(jsonb), public.save_essay_cover(uuid, jsonb), public.sweep_uploads(), public.take_lookup() from public, anon, authenticated;
grant execute on function public.save_essay_cover(uuid, jsonb), public.sweep_uploads(), public.take_lookup() to authenticated;

commit;
