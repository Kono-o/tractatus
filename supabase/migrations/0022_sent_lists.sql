-- A list that somebody points at comes with its first few books, so that they can be shown lying side by side.
create or replace function public.ref_json(r jsonb)
returns jsonb language sql stable security definer set search_path = public as $$
  select case when r ->> 'kind' in ('book', 'link') then r else coalesce(
    (select jsonb_build_object('kind', 'essay', 'id', e.id, 'title', e.title, 'slug', e.slug, 'excerpt', left(e.excerpt, 160), 'wordCount', e.word_count,
        'cover', e.cover, 'author', public.person_json(e.user_id), 'quote', r ->> 'quote')
      from public.essays e where r ->> 'kind' = 'essay' and e.id = (r ->> 'id')::uuid and e.is_public),
    (select jsonb_build_object('kind', 'log', 'id', l.id, 'bookId', public.normalize_book_id(l.book_id), 'title', l.title, 'bookAuthor', l.author, 'coverUrl', l.cover_url,
        'rating', l.rating, 'review', case when l.spoilers then '' else left(coalesce(l.review, ''), 160) end, 'author', public.person_json(l.user_id), 'quote', r ->> 'quote')
      from public.reading_logs l where r ->> 'kind' = 'log' and l.id = (r ->> 'id')::uuid),
    (select jsonb_build_object('kind', 'list', 'id', l.id, 'title', l.title, 'slug', l.slug, 'author', public.person_json(l.user_id),
        'bookCount', (select count(*) from public.list_items i where i.list_id = l.id),
        'coverUrl', (select i.cover_url from public.list_items i where i.list_id = l.id order by (i.cover_url is null), i.position limit 1),
        'covers', (select coalesce(jsonb_agg(jsonb_build_object('title', b.title, 'coverUrl', b.cover_url) order by b.position), '[]'::jsonb)
          from (select i.title, i.cover_url, i.position from public.list_items i where i.list_id = l.id order by i.position limit 4) b))
      from public.lists l where r ->> 'kind' = 'list' and l.id = (r ->> 'id')::uuid and l.is_public),
    (select jsonb_build_object('kind', 'reader', 'id', u.user_id, 'author', public.person_json(u.user_id), 'bio', left(u.bio, 140))
      from public.usernames u where r ->> 'kind' = 'reader' and u.user_id = (r ->> 'id')::uuid),
    (select jsonb_build_object('kind', 'comment', 'id', c.id, 'body', left(c.body, 300), 'author', public.person_json(c.user_id), 'title', coalesce(e.title, l.title),
        'slug', e.slug, 'bookId', public.normalize_book_id(l.book_id), 'owner', public.person_json(coalesce(e.user_id, l.user_id)) ->> 'username')
      from public.comments c left join public.essays e on e.id = c.essay_id left join public.reading_logs l on l.id = c.log_id
      where r ->> 'kind' = 'comment' and c.id = (r ->> 'id')::uuid and c.deleted_at is null and (c.essay_id is null or e.is_public)),
    jsonb_build_object('kind', r ->> 'kind', 'gone', true)) end;
$$;
