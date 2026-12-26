-- 0016_diary_order — ADDITIVE. The diary sorted by when something was logged or last changed.
--
-- Ratings are kept as `real`, and a case takes the type of its branches: moments became numbers of
-- seven digits, in which everything within two minutes is the same. Those came in any order.
--
-- Needs 0013. Does not depend on 0012 and may be applied before it.

begin;

do $$
declare
  v_def text := pg_get_functiondef('public.my_diary(text, text, integer, numeric, numeric, boolean, boolean, text, timestamptz, text, boolean, integer, integer)'::regprocedure);
  v_from constant text := 'when ''rating'' then l.rating';
begin
  if (length(v_def) - length(replace(v_def, v_from, ''))) <> length(v_from) then
    raise exception 'my_diary is not as expected';
  end if;
  execute replace(v_def, v_from, v_from || '::numeric');
end;
$$;

commit;
