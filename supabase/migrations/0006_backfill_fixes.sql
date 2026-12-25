-- 0006_backfill_fixes: three gaps found while binding the client to the 0003/0004 RPCs.
--
-- Additive. Deployable without the new client; every change here is either a new function or
-- extra keys on an existing payload.

-- ============================================================
-- 1. Reserved usernames, readable by the client
-- ============================================================
-- is_reserved_username already enforced the list, but only as a boolean answer for one string.
-- The signup form needs the list itself to explain *why* a name is unavailable before the user
-- burns a signup attempt on it. Keeping a second copy of the list in the client guarantees drift:
-- the drift shows up as a form that accepts a name and then rejects it with "Username is reserved".

create or replace function public.reserved_usernames()
returns jsonb
language sql
immutable
set search_path = public
as $$
  select jsonb_build_array(
    'about', 'admin', 'api', 'app', 'assets', 'auth', 'book', 'books', 'callback',
    'diary', 'feed', 'help', 'home', 'login', 'logout', 'me', 'new', 'not-found',
    'privacy', 'reset', 'search', 'settings', 'shelf', 'signup', 'sign-up', 'support',
    'terms', 'tog', 'write', 'www'
  );
$$;

revoke all on function public.reserved_usernames() from public;
grant execute on function public.reserved_usernames() to anon, authenticated;

create or replace function public.is_reserved_username(p_username text)
returns boolean
language sql
immutable
set search_path = public
as $$
  select lower(trim(coalesce(p_username, ''))) = any (
    array(select jsonb_array_elements_text(public.reserved_usernames()))
  );
$$;

-- ============================================================
-- 2. book_page rows were not self-sufficient
-- ============================================================
-- Each review omitted the title and cover the reader recorded, so a book page had to fall back to
-- a second query to render a review line. myLog omitted createdAt, which the diary sorts on, and
-- the invalid-book-id early return left out shelfItem entirely, so callers had to guard a key that
-- is present on every other path.

create or replace function public.book_page(p_book_id text)
returns jsonb
language plpgsql
stable
security invoker
set search_path = public
as $$
declare
  v_key text;
  v_reviews jsonb;
  v_count bigint := 0;
  v_mine jsonb;
  v_shelf jsonb;
begin
  v_key := public.normalize_book_id(p_book_id);
  if v_key is null then
    return jsonb_build_object('bookId', null, 'reviews', '[]'::jsonb, 'reviewCount', 0,
                              'myLog', null, 'onShelf', false, 'shelfItem', null);
  end if;

  with page as (
    select l.id, l.title, l.author, l.cover_url, l.rating, l.liked, l.reread,
           left(coalesce(l.review, ''), 1200) as review,
           l.start_date, l.end_date, l.created_at, l.user_id,
           u.username, u.avatar_seed, u.avatar_url
    from public.reading_logs l
    join public.usernames u on u.user_id = l.user_id
    where public.normalize_book_id(l.book_id) = v_key
    order by l.created_at desc, l.id desc
    limit 200
  )
  select coalesce(jsonb_agg(jsonb_build_object(
      'id', id, 'title', title, 'bookAuthor', author, 'coverUrl', cover_url,
      'rating', rating, 'liked', liked, 'reread', reread, 'review', review,
      'startDate', start_date, 'endDate', end_date, 'createdAt', created_at,
      'author', jsonb_build_object(
        'username', username, 'userId', user_id,
        'avatarSeed', avatar_seed, 'avatarUrl', avatar_url)
    ) order by created_at desc), '[]'::jsonb)
  into v_reviews
  from page;

  -- The page above is capped, so the headline number is counted separately rather than being the
  -- length of a truncated array.
  select count(*)
  into v_count
  from public.reading_logs l
  where public.normalize_book_id(l.book_id) = v_key;

  select jsonb_build_object(
      'id', l.id, 'bookId', public.normalize_book_id(l.book_id),
      'title', l.title, 'bookAuthor', l.author, 'coverUrl', l.cover_url,
      'rating', l.rating, 'liked', l.liked, 'reread', l.reread,
      'review', l.review, 'startDate', l.start_date, 'endDate', l.end_date,
      'createdAt', l.created_at, 'updatedAt', l.updated_at
    )
  into v_mine
  from public.reading_logs l
  where l.user_id = auth.uid() and public.normalize_book_id(l.book_id) = v_key
  order by l.created_at desc limit 1;

  select jsonb_build_object(
      'id', r.id, 'bookId', public.normalize_book_id(r.book_id),
      'title', r.title, 'bookAuthor', r.author,
      'coverI', r.cover_i, 'firstPublishYear', r.first_publish_year, 'addedAt', r.added_at
    )
  into v_shelf
  from public.reading_list r
  where r.user_id = auth.uid() and public.normalize_book_id(r.book_id) = v_key
  order by r.added_at desc limit 1;

  return jsonb_build_object(
    'bookId', v_key,
    'reviews', coalesce(v_reviews, '[]'::jsonb),
    'reviewCount', v_count,
    'myLog', v_mine,
    'onShelf', v_shelf is not null,
    'shelfItem', v_shelf
  );
end;
$$;

revoke all on function public.book_page(text) from public;
grant execute on function public.book_page(text) to anon, authenticated;
