-- 0008_feed_filter — a second front-page read.
--
-- get_feed stays exactly as it is. The old client is live against it and a drop/recreate would
-- leave a window (PostgREST reloads its schema cache after a DDL commit) in which the running app
-- gets a 404 on the front page. This adds the kind filter as a *new* signature instead; the new
-- client calls feed_page, and get_feed can be retired whenever both are deployed.
--
-- The filter belongs in SQL rather than in the client because the cursor is a keyset over
-- (sor, id). Filtering after fetching a page would yield short pages and, worse, repeat rows:
-- page 2 of "essays only" fetched as page 2 of "everything" starts from a cursor that was set by a
-- log row.

begin;

-- The opening of an essay as markdown, cut at a paragraph where there is one, so a feed card can
-- show quotes and emphasis without the feed carrying whole bodies.
create or replace function public.essay_lead(p_content text)
returns text
language sql
immutable
set search_path = public
as $$
  select case
    when length(coalesce(p_content, '')) <= 1200 then coalesce(p_content, '')
    else coalesce(
      nullif(regexp_replace(left(p_content, 1200), '\n\n(?!.*\n\n).*$', ''), left(p_content, 1200)),
      left(p_content, 1200))
  end;
$$;

revoke all on function public.essay_lead(text) from public;
grant execute on function public.essay_lead(text) to anon, authenticated;

create or replace function public.feed_page(
  p_limit integer default 30,
  p_cursor text default null,
  p_kind text default 'all'
)
returns jsonb
language plpgsql
stable
security invoker
set search_path = public
as $$
declare
  v_limit integer;
  v_kind text;
  v_ts timestamptz;
  v_id uuid;
  v_items jsonb;
  v_tail_id uuid;
  v_tail_ts timestamptz;
begin
  v_limit := public.clamp_limit(p_limit, 30, 60);
  v_kind := case lower(trim(coalesce(p_kind, 'all')))
    when 'essay' then 'essay'
    when 'log' then 'log'
    else 'all'
  end;
  select ts, id into v_ts, v_id from public.decode_cursor(p_cursor);

  with merged as (
    select
      coalesce(e.published_at, e.created_at) as sor,
      e.id,
      jsonb_build_object(
        'kind', 'essay',
        'id', e.id,
        'slug', e.slug,
        'title', e.title,
        'excerpt', e.excerpt,
        'lead', public.essay_lead(e.content),
        'wordCount', e.word_count,
        'publishedAt', coalesce(e.published_at, e.created_at),
        'updatedAt', e.updated_at,
        'isPublic', e.is_public,
        'rev', e.rev,
        'author', jsonb_build_object(
          'username', u.username, 'userId', u.user_id,
          'avatarSeed', u.avatar_seed, 'avatarUrl', u.avatar_url)
      ) as data
    from public.essays e
    join public.usernames u on u.user_id = e.user_id
    where v_kind <> 'log'
      and e.is_public = true
      and (v_ts is null or (coalesce(e.published_at, e.created_at), e.id) < (v_ts, v_id))

    union all

    select
      l.created_at as sor,
      l.id,
      jsonb_build_object(
        'kind', 'log',
        'id', l.id,
        'bookId', public.normalize_book_id(l.book_id),
        'title', l.title,
        'bookAuthor', l.author,
        'coverUrl', l.cover_url,
        'rating', l.rating,
        'liked', l.liked,
        'reread', l.reread,
        'review', left(coalesce(l.review, ''), 600),
        'startDate', l.start_date,
        'endDate', l.end_date,
        'createdAt', l.created_at,
        'author', jsonb_build_object(
          'username', u.username, 'userId', u.user_id,
          'avatarSeed', u.avatar_seed, 'avatarUrl', u.avatar_url)
      ) as data
    from public.reading_logs l
    join public.usernames u on u.user_id = l.user_id
    where v_kind <> 'essay'
      and (v_ts is null or (l.created_at, l.id) < (v_ts, v_id))
  ),
  page as (
    select sor, id, data from merged
    order by sor desc, id desc
    limit v_limit
  )
  select
    coalesce(jsonb_agg(data order by sor desc, id desc), '[]'::jsonb),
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

revoke all on function public.feed_page(integer, text, text) from public;
grant execute on function public.feed_page(integer, text, text) to anon, authenticated;

comment on function public.feed_page(integer, text, text) is
  'Keyset-paginated front-page feed with an essay/log filter. Same page shape as get_feed; the '
  'filter is applied before pagination so a cursor always belongs to the kind it was taken from.';

commit;
