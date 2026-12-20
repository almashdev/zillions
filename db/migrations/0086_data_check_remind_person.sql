-- 0086: Data check reminders, review fixes (REQ-029). The 20 hour limit of app.data_check_remind (0085) was kept per record
-- kind, so one customer could get a reminder for an order and another for their account on the same day. The limit is now
-- on the customer, whichever path staff use (an order or the customer). A bad id is refused in plain words instead of a
-- database error.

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

select pg_temp.patch_fn('app.data_check_remind(jsonb, uuid)'::regprocedure, $o$v_id uuid := (p ->> 'id')::uuid;$o$, $n$v_id uuid;$n$);
select pg_temp.patch_fn('app.data_check_remind(jsonb, uuid)'::regprocedure, $o$begin
  if v_subject = 'shop' then$o$, $n$begin
  begin v_id := (p ->> 'id')::uuid; exception when invalid_text_representation then v_id := null; end;
  if v_id is null then raise exception 'That record was not found.' using errcode = 'P0002'; end if;
  if v_subject = 'shop' then$n$);
select pg_temp.patch_fn('app.data_check_remind(jsonb, uuid)'::regprocedure, $o$    v := app.data_check_reminder_ok(v_subject, v_id, p_staff);$o$,
  $n$    if exists (select 1 from app.data_check_reminder r where r.sent_at > now() - interval '20 hours'
        and ((r.subject = 'customer' and r.subject_id = c.id) or (r.subject = 'order' and r.subject_id in (select o.id from zil.orders o where o.customer_id = c.id)))) then
      raise exception 'A reminder went out to this customer in the last day. Try again tomorrow.' using errcode = 'P0001';
    end if;
    v := app.data_check_reminder_ok(v_subject, v_id, p_staff);$n$);

update app.schema_marker set version = 86, applied_at = now();
