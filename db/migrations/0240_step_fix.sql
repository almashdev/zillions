-- 0240 Put a step of an order or a print job right (platform REQ-001, overdue-steps-warn).
--   * Production and Admin take a step back, set it without the usual message, or correct its day. A reason is required and stays in the history
--   * nobody is emailed, texted or alerted by it: app.email_enqueue is quiet while it runs. A purchase order for blanks is never marked sent in
--     silence: it stays a draft and the answer says so
--   * a step that is taken back frees its message, so the customer and the print shop hear of it when it really happens
--   * the payout of a job whose "shipped" is taken back waits, and goes on by itself when the job ships, after its days of waiting. Once it was
--     sent, only the day can change. A charge to the shop that was taken with it is not taken again. A job that is cancelled instead loses the
--     payout, and the charge is open again
--   * payments, cancelled and refunded orders are not touched here, and the customer's approval of the artwork is never skipped
-- Test: db/tests/99_zzzzzzzzzzzzzzzzzzzzzzzzzzzzz_step_fix.sql
create function pg_temp.patch_fn(p_sig regprocedure, p_old text, p_new text) returns void
language plpgsql as $$
declare d text := pg_get_functiondef(p_sig);
begin
  if position(p_old in d) = 0 then raise exception 'the text to change was not found in %: %', p_sig, left(p_old, 120); end if;
  execute replace(d, p_old, p_new);
end $$;

/* What the order says when its jobs step back: the same rule as app.order_follow_jobs, the other way round. */
create function app.order_step_back(p_order uuid, p_to text, p_why text, p_staff uuid) returns void
language plpgsql security definer set search_path = pg_catalog, pg_temp as $$
declare o zil.orders; v text[] := array['paid', 'in_production', 'shipped', 'delivered']; v_gone text[];
begin
  select * into o from zil.orders where id = p_order for update;
  v_gone := v[array_position(v, p_to) + 1 : array_position(v, o.status)];
  perform set_config('app.step_back', 'on', true);
  update zil.orders set status = p_to, tracking = case when p_to in ('paid', 'in_production') then null else tracking end where id = o.id;
  perform set_config('app.step_back', '', true);
  -- the day of a step that did not happen is not shown or counted any more; the line stays in the history
  update zil.order_events set kind = 'step_undone', note = left('Was marked ' || replace(to_status, '_', ' ') || coalesce('. ' || note, ''), 2000), to_status = null, from_status = null
   where order_id = o.id and kind = 'status' and to_status = any (v_gone);
  insert into zil.order_events (order_id, kind, staff_id, note) values (o.id, 'step_fixed', p_staff, left('Back to ' || replace(p_to, '_', ' ') || ', it was ' || replace(o.status, '_', ' ') || '. Nobody was told. ' || p_why, 2000));
  perform app.step_message_free(array(select 'customer_order_' || s || ':' || o.id from unnest(v_gone) s));
end $$;

/* The message of a step taken back: one that waits is stopped, one that went out no longer blocks the next. */
create function app.step_message_free(p_keys text[]) returns void
language plpgsql security definer set search_path = pg_catalog, pg_temp as $$
begin
  update zil.email_jobs set rendered_at = coalesce(rendered_at, now()), error = case when rendered_at is null then 'The step was taken back before this was sent.' else error end, dedupe_key = dedupe_key || ':back:' || id where dedupe_key = any (p_keys);
  update zil.customer_notice set dedupe_key = dedupe_key || ':back:' || id where dedupe_key = any (p_keys);
end $$;

/* p: order or job, to (a step), on (a day, empty: now), reason; carrier and tracking when a job becomes shipped. */
create function app.step_fix(p jsonb, p_staff uuid) returns jsonb
language plpgsql security definer set search_path = pg_catalog, pg_temp as $$
declare
  o zil.orders; j zil.fulfilment_jobs; y app.payout; v_to text := coalesce(p ->> 'to', ''); v_why text := nullif(left(btrim(coalesce(p ->> 'reason', '')), 500), ''); v_day date; v_at timestamptz; v_from text; v_say text := ''; v_is integer; v_will integer; v_first timestamptz; v_was timestamptz;
  v_order text[] := array['paid', 'in_production', 'shipped', 'delivered'];
  v_job text[] := array['routed', 'blanks_ordered', 'blanks_shipped', 'blanks_received', 'printing', 'printed', 'shipped', 'delivered'];
begin
  if current_setting('app.staff_role', true) not in ('admin', 'production') and not exists (select 1 from app.staff where id = p_staff and owner) then raise exception 'Production and Admins put a step right.' using errcode = '42501'; end if;
  if length(coalesce(v_why, '')) < 5 then raise exception 'Write why. It stays in the history.' using errcode = '22023'; end if;
  if coalesce(p ->> 'on', '') <> '' then
    begin v_day := (p ->> 'on')::date; exception when others then raise exception 'Choose the day from the calendar.' using errcode = '22023'; end;
    if v_day > app.today() then raise exception 'That day is not here yet. Choose today or an earlier day.' using errcode = '22023'; end if;
    v_at := case when v_day = app.today() then now() else (v_day + time '12:00') at time zone 'America/Toronto' end;
  end if;
  if coalesce(p ->> 'job', '') ~ '^[0-9a-f-]{36}$' then select * into j from zil.fulfilment_jobs where id = (p ->> 'job')::uuid for update; if not found then raise exception 'That job does not exist.' using errcode = '22023'; end if;
  elsif coalesce(p ->> 'order', '') !~ '^[0-9a-f-]{36}$' then raise exception 'That order does not exist.' using errcode = '22023'; end if;
  select * into o from zil.orders where id = coalesce(j.order_id, (p ->> 'order')::uuid) for update;
  if not found then raise exception 'That order does not exist.' using errcode = '22023'; end if;
  if array_position(v_order, o.status) is null then raise exception 'A step is put right on a paid order that is not cancelled or refunded.' using errcode = '22023'; end if;
  if v_at is not null and v_day < (coalesce(o.paid_at, o.created_at) at time zone 'America/Toronto')::date then raise exception 'That day is before the order was paid.' using errcode = '22023'; end if;
  perform set_config('app.quiet', 'on', true);   -- app.email_enqueue and app.po_send read it; it ends with this call

  if j.id is null then
    v_is := array_position(v_order, o.status); v_will := array_position(v_order, v_to); v_from := o.status;
    if v_will is null then raise exception 'Choose the step.' using errcode = '22023'; end if;
    if greatest(v_is, v_will) > 2 and exists (select 1 from zil.fulfilment_jobs where order_id = o.id and status not in ('cancelled', 'unrouted')) then raise exception 'The print jobs of this order lead its shipped and delivered steps. Put it right on the job.' using errcode = '22023'; end if;
    if v_will = v_is and v_at is null then raise exception 'This order is % already. Choose another step, or a day to correct.', replace(o.status, '_', ' ') using errcode = '22023'; end if;
    if v_will = 1 and exists (select 1 from zil.fulfilment_jobs where order_id = o.id and status in ('printing', 'printed', 'shipped', 'delivered')) then raise exception 'A job of this order is at the press. Put the job right first.' using errcode = '22023'; end if;
    if v_will = 1 and v_at is not null then raise exception 'The day of the payment comes from the payment. Leave the day empty.' using errcode = '22023'; end if;
    if v_will < v_is then perform app.order_step_back(o.id, v_to, v_why, p_staff);
    elsif v_will > v_is then
      while v_is < v_will loop v_is := v_is + 1; perform app.order_status_set(o.id, v_order[v_is], p_staff, v_why, p ->> 'tracking'); end loop;
      if exists (select 1 from zil.blank_purchase_orders b join zil.fulfilment_jobs f on f.id = b.job_id where f.order_id = o.id and b.status = 'draft') then v_say := ' The blanks are not ordered yet: press Send the purchase order now on the job.'; end if;
    end if;
    -- steps that were jumped over have the same day
    if v_at is not null then
      for v_is in least(array_position(v_order, v_from) + 1, v_will) .. v_will loop perform app.order_step_day(o.id, v_order[v_is], v_at, v_why, p_staff, v_from = v_to); end loop;
    end if;
  else
    v_is := array_position(v_job, j.status); v_will := array_position(v_job, v_to); v_from := j.status;
    if v_is is null then raise exception 'This job is %, so it has no step to put right.', replace(j.status, '_', ' ') using errcode = '22023'; end if;
    if v_will is null or v_will < 2 then raise exception 'Choose the step.' using errcode = '22023'; end if;
    if v_will = v_is and v_at is null then raise exception 'This job is % already. Choose another step, or a day to correct.', replace(j.status, '_', ' ') using errcode = '22023'; end if;
    if v_will < v_is then
      if v_will < 5 and j.payout_id is null and exists (select 1 from zil.shop_charge_takes where job_id = j.id) then raise exception 'The pay of this job covered a charge, so it goes back to printing at most.' using errcode = '22023'; end if;
      if v_will < 7 and j.payout_id is not null then
        select * into y from app.payout where id = j.payout_id for update;
        if y.status not in ('pending', 'held', 'failed', 'canceled') then raise exception 'The payout of this job went out, so it stays shipped. You can correct the day.' using errcode = '22023'; end if;
        if v_will < 5 then raise exception 'This job has a payout, so it goes back to printing at most.' using errcode = '22023'; end if;
        update app.payout set status = 'held', held_by = p_staff, hold_reason = left('The step shipped was taken back: ' || v_why, 300), updated_at = now() where id = y.id and status in ('pending', 'failed');
        if y.status in ('pending', 'failed') then
          insert into app.audit_log (actor, action, subject, detail) values (p_staff::text, 'payout.hold', y.id::text, jsonb_build_object('reason', v_why));
          v_say := ' The payout of ' || app.money(y.amount_cents) || ' waits until the job ships.';
        end if;
      end if;
      update zil.fulfilment_jobs set status = v_to, updated_at = now(), delivered_at = null, shipped_at = case when v_will >= 7 then shipped_at end, carrier = case when v_will >= 7 then carrier end, tracking = case when v_will >= 7 then tracking end,
          qc_checked_at = case when v_will >= 6 then qc_checked_at end where id = j.id;
      if v_will < 4 then update zil.blank_purchase_orders set status = case when v_will = 3 then 'shipped' when confirmed_at is not null then 'confirmed' else 'sent' end, updated_at = now() where job_id = j.id and status in ('received', 'shipped') and sent_at is not null; end if;
      perform app.step_message_free(array['shop_job_delivered:' || j.id] || case when v_will < 7 then array['shop_payout_queued:' || j.id] else '{}' end);
      perform app.job_event(j.id, 'step_fixed', 'staff', 'Back to ' || replace(v_to, '_', ' ') || ', it was ' || replace(v_from, '_', ' ') || '. Nobody was told. ' || v_why, p_staff);
      if j.reprint_of is not null then
        update zil.order_claims set status = case when v_will >= 7 then 'reprint_shipped' else 'reprinting' end, updated_at = now() where id = j.claim_id and status in ('reprint_shipped', 'resolved') and v_is >= 7;
        if v_will < 7 then perform app.step_message_free(array['claim_reprint_shipped:' || j.claim_id]); end if;
      elsif v_will < 7 and o.status in ('shipped', 'delivered') then perform app.order_step_back(o.id, 'in_production', v_why, p_staff);
      elsif o.status = 'delivered' then perform app.order_step_back(o.id, 'shipped', v_why, p_staff);
      end if;
    elsif v_will > v_is then
      -- a job is paid when it ships, so that step is never jumped over
      if v_will = 8 and v_is < 7 then perform app.job_step(j.id, 'shipped', 'staff', p || jsonb_build_object('waive', v_why, 'note', 'Set from ' || replace(v_from, '_', ' ') || '. Nobody was told. ' || v_why), p_staff); end if;
      perform app.job_step(j.id, v_to, 'staff', p || jsonb_build_object('waive', v_why, 'note', 'Set from ' || replace(v_from, '_', ' ') || '. Nobody was told. ' || v_why), p_staff);
    end if;
    if v_at is not null then
      if v_will < 7 then
        update zil.fulfilment_events set at = v_at where id = (select id from zil.fulfilment_events where job_id = j.id and kind = 'step:' || v_to order by at desc, id desc limit 1);
      else
        if v_will = 8 and v_is < 7 then update zil.fulfilment_jobs set shipped_at = v_at where id = j.id; end if;
        select * into j from zil.fulfilment_jobs where id = j.id;
        v_was := case v_to when 'shipped' then j.shipped_at else j.delivered_at end;
        if v_to = 'delivered' and j.shipped_at is not null and v_day < (j.shipped_at at time zone 'America/Toronto')::date then raise exception 'That day is before the job shipped. Correct the day it shipped first.' using errcode = '22023'; end if;
        update zil.fulfilment_jobs set shipped_at = case when v_to = 'shipped' then v_at else shipped_at end, delivered_at = case when v_to = 'delivered' then v_at else delivered_at end where id = j.id;
        update zil.fulfilment_events set at = v_at where id = (select id from zil.fulfilment_events where job_id = j.id and kind = 'step:' || v_to order by at desc, id desc limit 1);
        -- the order is shipped and delivered with its last job
        if j.reprint_of is null then
          if v_will = 8 and v_is < 7 then select max(shipped_at) into v_first from zil.fulfilment_jobs where order_id = o.id and reprint_of is null and status <> 'cancelled'; perform app.order_step_day(o.id, 'shipped', v_first, null, p_staff, false); end if;
          select case v_to when 'shipped' then max(shipped_at) else max(delivered_at) end into v_first from zil.fulfilment_jobs where order_id = o.id and reprint_of is null and status <> 'cancelled';
          perform app.order_step_day(o.id, v_to, v_first, null, p_staff, false);
        end if;
      end if;
      if v_from = v_to then perform app.job_event(j.id, 'step_fixed', 'staff', initcap(replace(v_to, '_', ' ')) || ' on ' || to_char(v_day, 'FMMonth FMDD, YYYY') || coalesce(', it said ' || to_char(v_was at time zone 'America/Toronto', 'FMMonth FMDD, YYYY'), '') || '. Nobody was told. ' || v_why, p_staff); end if;
    end if;
  end if;
  perform set_config('app.quiet', '', true);
  perform app.activity_add('changed', 'order', o.id::text, 'Order ' || o.number || coalesce(', job ' || j.number, '') || ': a step was put right, ' || replace(v_from, '_', ' ') || ' to ' || replace(v_to, '_', ' ') || coalesce(' on ' || v_day, ''), case when j.id is null then '/staff/orders/' || o.id else '/staff/fulfilment/' || j.id end, p_staff);
  perform app.live_bump(array['orders', 'fulfilment', 'money']);
  return jsonb_build_object('ok', true, 'message', 'Saved. Nobody was told.' || v_say);
end $$;

/* The day of a step of an order. It moves the line of the history that the customer's page reads; p_note: say so in the history. */
create function app.order_step_day(p_order uuid, p_step text, p_at timestamptz, p_why text, p_staff uuid, p_note boolean) returns void
language plpgsql security definer set search_path = pg_catalog, pg_temp as $$
declare e zil.order_events;
begin
  select * into e from zil.order_events where order_id = p_order and kind = 'status' and to_status = p_step order by at desc, id desc limit 1;
  if e.id is null or p_at is null then return; end if;
  if exists (select 1 from zil.order_events x where x.order_id = p_order and x.kind = 'status' and p_step = 'delivered' and x.to_status = 'shipped' and (x.at at time zone 'America/Toronto')::date > (p_at at time zone 'America/Toronto')::date) then
    raise exception 'That day is before the order shipped. Correct the day it shipped first.' using errcode = '22023'; end if;
  update zil.order_events set at = p_at where id = e.id;
  if p_note then insert into zil.order_events (order_id, kind, staff_id, note) values (p_order, 'step_fixed', p_staff, left(initcap(replace(p_step, '_', ' ')) || ' on ' || to_char(p_at at time zone 'America/Toronto', 'FMMonth FMDD, YYYY') || ', it said ' || to_char(e.at at time zone 'America/Toronto', 'FMMonth FMDD, YYYY') || '. Nobody was told. ' || p_why, 2000)); end if;
end $$;

-- quiet: nothing is written to anyone; a purchase order that did not go out is not marked sent
select pg_temp.patch_fn('app.email_enqueue(text, text, jsonb, text, text)'::regprocedure, $o$  if p_to is null or$o$, $n$  if current_setting('app.quiet', true) = 'on' then return null; end if;   -- a step that is put right (0240)
  if p_to is null or$n$);
select pg_temp.patch_fn('app.po_send(uuid, text, uuid)'::regprocedure, $o$  if po.status not in ('draft', 'sent') then$o$, $n$  if current_setting('app.quiet', true) = 'on' then return jsonb_build_object('ok', false, 'number', po.number); end if;
  if po.status not in ('draft', 'sent') then$n$);
-- a step back: no rule of a step forward runs
select pg_temp.patch_fn('app.order_status_guard()'::regprocedure, $o$  if new.status is distinct from old.status and not exists$o$, $n$  if new.status is distinct from old.status and not (coalesce(pg_catalog.current_setting('app.step_back', true), '') = 'on' and old.status in ('in_production', 'shipped', 'delivered') and new.status in ('paid', 'in_production', 'shipped')) and not exists$n$);
select pg_temp.patch_fn('app.order_fulfilment_hook()'::regprocedure, $o$  if new.status is not distinct from old.status then return new; end if;$o$, $n$  if new.status is not distinct from old.status or current_setting('app.step_back', true) = 'on' then return new; end if;$n$);
/* A job that will not ship: its payout ends, and what it covered of a charge to the shop is open again. */
create function app.job_payout_drop(p_job uuid) returns void
language plpgsql security definer set search_path = pg_catalog, pg_temp as $$
declare t record; v uuid;
begin
  update app.payout set status = 'canceled', hold_reason = 'The job was cancelled before it shipped.', updated_at = now() where id = (select payout_id from zil.fulfilment_jobs where id = p_job) and status in ('pending', 'held', 'failed') returning id into v;
  if v is not null then insert into app.audit_log (actor, action, subject, detail) values ('system', 'payout.cancel', v::text, '{"reason": "The job was cancelled before it shipped."}'); end if;
  for t in select id, charge_id, amount_cents from zil.shop_charge_takes where job_id = p_job and how = 'payout' order by charge_id for update loop
    delete from zil.shop_charge_takes where id = t.id;
    update zil.shop_charges set taken_cents = taken_cents - t.amount_cents, status = case when status = 'taken' then 'open' else status end, paid_at = case when status = 'taken' then null else paid_at end where id = t.charge_id;
  end loop;
end $$;
select pg_temp.patch_fn('app.order_fulfilment_hook()'::regprocedure, $o$      perform app.job_issue_close(j.id);$o$, $n$      perform app.job_issue_close(j.id);
      perform app.job_payout_drop(j.id);$n$);
select pg_temp.patch_fn('app.fulfilment_act(jsonb, uuid)'::regprocedure, $o$    perform app.job_event(j.id, 'cancelled', 'staff'$o$, $n$    perform app.job_payout_drop(j.id);
    perform app.job_event(j.id, 'cancelled', 'staff'$n$);
-- the payout that waited goes on when the job ships, and waits its days again; its charges were taken the first time
select pg_temp.patch_fn('app.job_step(uuid, text, text, jsonb, uuid)'::regprocedure, $o$    v_net := j.payout_cents - app.shop_charges_take(s.id, j.id, j.payout_cents);$o$, $n$    if j.payout_id is not null then
      update app.payout set status = 'pending', held_by = null, hold_reason = null, eligible_at = greatest(eligible_at, now() + make_interval(days => coalesce((app.fulfil_setting('payout_hold_days'))::integer, 7))), updated_at = now()
       where id = j.payout_id and status = 'held' and hold_reason like 'The step shipped was taken back:%' returning amount_cents into v_net;   -- the same payout is found below, and the shop reads its new day
    else
      v_net := j.payout_cents - (select coalesce(sum(t.amount_cents), 0) from zil.shop_charge_takes t where t.job_id = j.id);
      v_net := v_net - app.shop_charges_take(s.id, j.id, v_net);
    end if;$n$);
select pg_temp.patch_fn('app.door(uuid, text, text, text, jsonb)'::regprocedure, $o$    when 'ops_do:fulfilment_act' then$o$, $n$    when 'ops_do:step_fix' then return app.step_fix(p, p_staff);
    when 'ops_do:fulfilment_act' then$n$);

revoke all on function app.job_payout_drop(uuid), app.step_fix(jsonb, uuid), app.order_step_back(uuid, text, text, uuid), app.order_step_day(uuid, text, timestamptz, text, uuid, boolean), app.step_message_free(text[]) from public, anon, authenticated, service_role;
update app.schema_marker set version = 240, applied_at = now();
