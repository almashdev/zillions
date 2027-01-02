-- 0232_hub_reads: pages the hub could not show yet are on its list (platform REQ-038). See docs/changes/.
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

-- every read still runs through the door as the person who asks: their role decides, as on the page itself
insert into app.hub_door_allow (call, name, area, label, path) values
  ('staff_read', 'reports', 'running', 'Reports', '/staff/reports'),
  ('staff_read', 'reviews', 'content', 'Reviews', '/staff/reviews'),
  ('staff_do', 'review_set', 'content', 'Publish or hide a review', '/staff/reviews')
on conflict do nothing;

-- a new review waits in the hub's Inbox too: publish it, or hide it with a reason
select pg_temp.patch_fn('app.internal_approvals()'::regprocedure, $o$    select x from app.bug_report_approvals() x$o$,
$n$    select jsonb_build_object('id', 'review:' || r.id, 'kind', 'review', 'title', r.rating || ' star review on order ' || o.number, 'detail', left(r.comment, 280),
             'amount_cents', null, 'currency', null, 'money', false, 'decide', 'hub', 'role', 'sales', 'requested_by', 'Customer',
             'url', '/staff/reviews?on=' || r.id, 'raised_at', r.created_at, 'due_at', null)
      from zil.order_reviews r join zil.orders o on o.id = r.order_id where r.status = 'new'
    union all
    select x from app.bug_report_approvals() x$n$);
select pg_temp.patch_fn('app.internal_approval_decide(uuid, text, boolean, text, text)'::regprocedure, $o$    when 'claim' then raise$o$,
$n$    when 'review' then
      -- the hub shows a copy: one decided on the page in the meantime stays as it was decided
      perform 1 from zil.order_reviews where id::text = v_ref::text and status = 'new' for update;
      if not found then raise exception 'This review was already decided.' using errcode = 'P0001'; end if;
      perform app._hub_door(p_staff, 'staff_do', 'review_set', jsonb_build_object('id', v_ref, 'status', case when p_approve then 'published' else 'hidden' end));
    when 'claim' then raise$n$);

-- the shared phone number on Zillions' own shop only, and only where none is set. A white-label shop shows its own.
update zil.tenants set contact_phone = '+1-647-575-3377' where is_zillions and coalesce(btrim(contact_phone), '') = '';

update app.schema_marker set version = 232, applied_at = now();
