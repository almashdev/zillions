-- 0230_alert_rows: every alert, To do and notice opens the exact row it is about (platform REQ-156). See docs/changes.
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

select pg_temp.patch_fn('app.refund_event(jsonb)'::regprocedure, $o$'/staff/stores'$o$, $n$'/staff/stores' || coalesce('?on=' || (select s.subject from app.plan_subscription s join app.plan_charge c on c.subscription_id = s.id where c.number = x.reference limit 1), '')$n$);
select pg_temp.patch_fn('app.store_domain_event(jsonb)'::regprocedure, $o$'/staff/stores', (now() at $o$, $n$'/staff/stores?on=' || t.id, (now() at $n$);
select pg_temp.patch_fn('app.staff_idle_job()'::regprocedure, $o$'/admin/staff-access'$o$, $n$'/admin/staff-access?on=' || r.id$n$);
select pg_temp.patch_fn('app.staff_restore_request(uuid,text)'::regprocedure, $o$'/admin/staff-access'$o$, $n$'/admin/staff-access?on=' || s.id$n$);
select pg_temp.patch_fn('app.staff_agreement_sign(uuid,text)'::regprocedure, $o$'/admin/staff-access'$o$, $n$'/admin/staff-access?on=' || s.id$n$);
select pg_temp.patch_fn('app.fee_evidence_refresh(uuid)'::regprocedure, $o$'/staff/evidence'$o$, $n$'/staff/evidence?on=' || c.id$n$);
select pg_temp.patch_fn('app.disputes_tick()'::regprocedure, $o$'/staff/disputes'$o$, $n$'/staff/disputes?on=' || d.dispute_id$n$);
select pg_temp.patch_fn('app.order_review_submit(text,integer,text)'::regprocedure, $o$'/staff/reviews'$o$, $n$'/staff/reviews' || coalesce('?on=' || (select r.id from zil.order_reviews r where r.order_id = o.id limit 1), '')$n$);
select pg_temp.patch_fn('app.company_documents_job()'::regprocedure, $o$'/admin/company-documents'$o$, $n$'/admin/company-documents?on=' || d.id$n$);
select pg_temp.patch_fn('app.plan_tell(jsonb)'::regprocedure, $o$'/staff/stores', t.id::text$o$, $n$'/staff/stores?on=' || t.id, t.id::text$n$);
select pg_temp.patch_fn('app._bank_todo(text,text,text)'::regprocedure, $o$'/staff/money'$o$, $n$'/staff/money' || case when p_ref = 'unproven' then '' else '?on=' || p_ref end$n$);
select pg_temp.patch_fn('app.order_payment_fix(jsonb,uuid)'::regprocedure, $o$'/staff/partners'$o$, $n$'/staff/partners/' || n.id$n$);

-- what is still open from before: the same rule, where the To do says which row it was made for
update app.todo t set url = split_part(t.url, '#', 1) || case when t.url like '%?%' then '&' else '?' end || 'on=' || split_part(t.source, ':', 2) || coalesce('#' || nullif(split_part(t.url, '#', 2), ''), '')
  from (values ('restore', '/admin/staff-access'), ('fee_evidence', '/staff/evidence'), ('dispute', '/staff/disputes'), ('bank_receipt', '/staff/money')) v(made_for, page)
 where t.done_at is null and t.url = v.page and split_part(t.source, ':', 1) = v.made_for and split_part(t.source, ':', 2) not in ('', 'unproven');

update app.schema_marker set version = 230, applied_at = now();
