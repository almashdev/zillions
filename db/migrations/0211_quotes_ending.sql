-- 0211 Small things staff read (REQ-120): "Quotes ending soon" on Today opens exactly those quotes, a data check names no address of a page, and the audit log names who did it.
-- Test: db/tests/99_quotes_ending.sql.
create function pg_temp.patch_fn(p_sig regprocedure, p_old text, p_new text) returns void
language plpgsql as $$
declare
  d text := pg_get_functiondef(p_sig);
begin
  if position(p_old in d) = 0 then
    raise exception 'the text to change was not found in %: %', p_sig, left(p_old, 120);
  end if;
  execute replace(d, p_old, p_new);
end $$;

select pg_temp.patch_fn('app.quotes_list(jsonb)'::regprocedure, $a$or q.status = p ->> 'status')$a$,
  $b$or q.status = p ->> 'status' or (p ->> 'status' = 'ending' and q.status = 'sent' and q.expires_at between now() and now() + interval '3 days'))$b$);
select pg_temp.patch_fn('app.staff_today(uuid)'::regprocedure, '/staff/quotes?status=sent', '/staff/quotes?status=ending');
select pg_temp.patch_fn('app.dc_pick(text,uuid,text)'::regprocedure, $a$ || coalesce(' (' || (c ->> 'href') || ')', '')$a$, '');

-- the audit log names who did it: a shop, a customer or an investor is kept as "shop:<id>"
select pg_temp.patch_fn('app.audit_recent(text)'::regprocedure, $a$(select name from app.staff s where s.id::text = a.actor), a.actor)$a$,
  $b$(select name from app.staff s where s.id::text = a.actor),
      (select v.name || ', investor' from app.investor v where 'investor:' || v.id = a.actor),
      (select s.name || ', print shop' from zil.print_shops s where 'shop:' || s.id = a.actor),
      (select coalesce(c.name, c.email) || ', customer' from zil.customers c where a.actor in ('customer:' || c.id, c.id::text)), a.actor)$b$);

update app.schema_marker set version = 211, applied_at = now();
