-- 0093 The staff desk (REQ-008): Today says what to act on now, leads come hottest first with the reason, a call log with a follow-up day,
-- call scripts and saved replies, several leads or orders in one step, orders by step, one page per customer, and a search of the records.
-- Everything is read and written through the door only. Tests: db/tests/93_staff_desk.sql.
create function pg_temp.patch_fn(p_sig regprocedure, p_old text, p_new text) returns void language plpgsql as $$
declare d text := pg_get_functiondef(p_sig);
begin
  if position(p_old in d) = 0 then raise exception 'the text to change was not found in %: %', p_sig, left(p_old, 120); end if;
  execute replace(d, p_old, p_new);
end $$;

alter table app.lead add column next_on date;
create index lead_next_on on app.lead (next_on) where next_on is not null and status in ('new', 'contacted');

-- What a person at the desk can work on (the refusal the other quote and proof functions use).
create function app.staff_role_in(p_roles text[]) returns boolean language sql stable security definer set search_path = pg_catalog, pg_temp as $$
  select current_setting('app.staff_role', true) = any (p_roles)
      or exists (select 1 from app.staff s where s.id::text = current_setting('app.staff_id', true) and s.owner) $$;

-- ---- hottest leads first, with the reason
create function app.lead_heat(l app.lead) returns jsonb language plpgsql stable security definer set search_path = pg_catalog, pg_temp as $$
declare w jsonb := '[]'::jsonb; v_age interval := now() - l.created_at; v_today date := (now() at time zone 'America/Toronto')::date; q zil.quotes; v_orders integer; v_score integer;
begin
  if l.status not in ('new', 'contacted') then return jsonb_build_object('score', 0, 'level', 'closed', 'why', '[]'::jsonb); end if;
  if l.next_on is not null and l.next_on <= v_today then w := w || jsonb_build_object('p', 40, 't', case when l.next_on = v_today then 'Follow up today' else 'Follow-up is late' end); end if;
  if l.visitor is not null and exists (select 1 from app.visitor_signal s where s.visitor = l.visitor and s.at > now() - interval '30 minutes') then w := w || jsonb_build_object('p', 35, 't', 'On the site now'); end if;
  select * into q from zil.quotes x where x.lead_id = l.id and x.status = 'sent' and x.expires_at > now() order by x.sent_at desc limit 1;
  if q.id is not null and q.viewed_at is not null then w := w || jsonb_build_object('p', 25, 't', 'Opened the quote'); end if;
  if q.id is not null and q.expires_at < now() + interval '3 days' then w := w || jsonb_build_object('p', 20, 't', 'Quote ends soon'); end if;
  if l.last_contact_at is null then
    if v_age < interval '1 hour' then w := w || jsonb_build_object('p', 35, 't', 'Just asked');
    elsif v_age < interval '1 day' then w := w || jsonb_build_object('p', 25, 't', 'Asked today, no answer yet');
    else w := w || jsonb_build_object('p', 15, 't', 'Nobody has answered yet'); end if;
  end if;
  if coalesce(l.value_cents, 0) >= 100000 then w := w || jsonb_build_object('p', 20, 't', 'Big order'); elsif coalesce(l.value_cents, 0) >= 50000 then w := w || jsonb_build_object('p', 10, 't', 'Good size order'); end if;
  if l.phone is not null then w := w || jsonb_build_object('p', 10, 't', 'Left a phone number'); end if;
  if l.customer_id is not null then
    select count(*) into v_orders from zil.orders o where o.customer_id = l.customer_id and o.paid_at is not null and o.paid_at < l.created_at;
    if v_orders > 0 then w := w || jsonb_build_object('p', 15, 't', 'Ordered before'); end if;
  end if;
  if exists (select 1 from app.lead r where r.repeat_of = l.id and r.status <> 'merged') then w := w || jsonb_build_object('p', 10, 't', 'Asked again'); end if;
  select coalesce(sum((x ->> 'p')::integer), 0) into v_score from jsonb_array_elements(w) x;
  if l.last_contact_at > now() - interval '1 day' and (l.next_on is null or l.next_on > v_today) then v_score := v_score - 20; end if;
  if v_age > interval '14 days' then v_score := v_score - 15; end if;
  if l.kind = 'game' then v_score := v_score - 20; end if;
  v_score := least(greatest(v_score, 0), 100);
  return jsonb_build_object('score', v_score, 'level', case when v_score >= 45 then 'hot' when v_score >= 25 then 'warm' else 'cool' end,
    'why', (select coalesce(jsonb_agg(t order by p desc), '[]'::jsonb) from (select x ->> 't' as t, (x ->> 'p')::integer as p from jsonb_array_elements(w) x order by 2 desc limit 3) y));
end $$;

select pg_temp.patch_fn('app.lead_json(app.lead)'::regprocedure, '''next_step'', l.next_step,', '''next_step'', l.next_step, ''next_on'', l.next_on, ''heat'', app.lead_heat(l),');
-- "open" is the work list: new and contacted, hottest first. Every other view stays newest first.
create or replace function app.leads_list(p jsonb default '{}'::jsonb) returns jsonb language sql stable security definer set search_path = pg_catalog, pg_temp as $$
  select jsonb_build_object('rows', coalesce(jsonb_agg(z.j order by case when p ->> 'status' = 'open' then (z.j #>> '{heat,score}')::integer end desc nulls last, z.at desc), '[]'::jsonb))
  from (select app.lead_json(l) - 'notes' as j, l.created_at as at
        from (select * from app.lead x where (nullif(p ->> 'status', '') is null and x.status <> 'spam' or p ->> 'status' = 'open' and x.status in ('new', 'contacted') or x.status = p ->> 'status')
                and (nullif(p ->> 'kind', '') is null or x.kind = p ->> 'kind') and app.lead_seen(x.owner_id)
              order by x.created_at desc limit least(coalesce((p ->> 'limit')::integer, 100), 200)) l) z $$;

-- ---- the call log: how it went, what was said, and when to follow up
create function app.lead_call_log(p jsonb, p_by uuid) returns jsonb language plpgsql security definer set search_path = pg_catalog, pg_temp as $$
declare l app.lead; v_how text := p ->> 'outcome'; v_note text := btrim(coalesce(p ->> 'note', '')); v_on date := nullif(p ->> 'next_on', '')::date; v_today date := (now() at time zone 'America/Toronto')::date;
begin
  select * into l from app.lead where id = (p ->> 'id')::uuid and app.lead_seen(owner_id) for update;
  if l.id is null then raise exception 'That lead does not exist.' using errcode = '22023'; end if;
  if coalesce(v_how, '') not in ('reached', 'voicemail', 'no_answer', 'wrong_number') then raise exception 'Choose how the call went.' using errcode = '22023'; end if;
  if v_how = 'reached' and length(v_note) < 3 then raise exception 'Write what was said, in a few words.' using errcode = '22023'; end if;
  if length(v_note) > 1800 then raise exception 'Keep the note under 1,800 characters.' using errcode = '22023'; end if;
  if v_on is not null and (v_on < v_today or v_on > v_today + 365) then raise exception 'Choose a follow-up day from today on.' using errcode = '22023'; end if;
  insert into zil.lead_notes (lead_id, staff_id, note) values (l.id, p_by, 'Call: ' || case v_how when 'reached' then 'spoke with them' when 'voicemail' then 'left a voicemail' when 'no_answer' then 'no answer' else 'wrong number' end || '.'
    || case when v_note <> '' then ' ' || v_note else '' end || case when v_on is not null then ' Follow up on ' || to_char(v_on, 'FMMonth FMDD') || '.' else '' end);
  update app.lead set last_contact_at = now(), next_on = v_on, next_step = case when v_on is not null then 'Call again' end, updated_at = now(),
    status = case when v_how = 'reached' and status = 'new' then 'contacted' else status end, owner_id = coalesce(owner_id, p_by), assigned_at = coalesce(assigned_at, now()) where id = l.id;
  update app.alert set read_at = now() where code = 'lead_unassigned' and url = '/staff/leads/' || l.id and read_at is null;
  perform app.activity_add('called', 'lead', l.id::text, 'A lead was called', '/staff/leads/' || l.id, p_by);
  perform app.live_bump(array['leads', 'alerts']);
  return jsonb_build_object('ok', true);
end $$;

-- ---- several records in one step: each goes through the same rule as one alone, and a refusal is counted with its reason
create function app.bulk_ids(p jsonb) returns uuid[] language plpgsql immutable set search_path = pg_catalog, pg_temp as $$
declare v uuid[];
begin
  select array_agg(distinct x::uuid) into v from unnest(string_to_array(coalesce(p ->> 'ids', ''), ',')) x where x ~ '^[0-9a-f-]{36}$';
  if v is null then raise exception 'Tick at least one row first.' using errcode = '22023'; end if;
  if cardinality(v) > 100 then raise exception 'Choose at most 100 rows at a time.' using errcode = '22023'; end if;
  return v;
end $$;
create function app.leads_bulk(p jsonb, p_by uuid) returns jsonb language plpgsql security definer set search_path = pg_catalog, pg_temp as $$
declare x uuid; n integer := 0; v_no integer := 0; v_why text; v_do text := p ->> 'do';
begin
  if coalesce(v_do, '') not in ('take', 'contacted', 'lost', 'spam') then raise exception 'Choose what to do with the leads.' using errcode = '22023'; end if;
  foreach x in array app.bulk_ids(p) loop
    begin
      if v_do = 'take' then perform app.lead_assign(x, p_by, p_by); else perform app.lead_status(x, v_do, p_by); end if;
      n := n + 1;
    exception when sqlstate '22023' or sqlstate '42501' then v_no := v_no + 1; v_why := coalesce(v_why, sqlerrm);
    end;
  end loop;
  if n = 0 then raise exception '%', v_why using errcode = '22023'; end if;
  return jsonb_build_object('ok', true, 'message', n || case when n = 1 then ' lead' else ' leads' end || ' changed.' || case when v_no > 0 then ' ' || v_no || ' not changed: ' || v_why else '' end);
end $$;
create function app.orders_bulk(p jsonb, p_by uuid) returns jsonb language plpgsql security definer set search_path = pg_catalog, pg_temp as $$
declare x uuid; n integer := 0; v_no integer := 0; v_why text; v_to text := p ->> 'status';
begin
  if coalesce(v_to, '') not in ('in_production', 'delivered') then raise exception 'Several orders at once can go into production or be marked delivered. Shipping needs a tracking number on each order.' using errcode = '22023'; end if;
  foreach x in array app.bulk_ids(p) loop
    begin
      perform app.order_status_set(x, v_to, p_by); n := n + 1;
    exception when sqlstate '22023' or sqlstate 'P0001' or sqlstate '23514' then v_no := v_no + 1; v_why := coalesce(v_why, sqlerrm);
    end;
  end loop;
  if n = 0 then raise exception '%', v_why using errcode = '22023'; end if;
  return jsonb_build_object('ok', true, 'message', n || case when n = 1 then ' order' else ' orders' end || ' moved.' || case when v_no > 0 then ' ' || v_no || ' not moved: ' || v_why else '' end);
end $$;

-- ---- orders by step, each with what it waits for
create function app.orders_board() returns jsonb language sql stable security definer set search_path = pg_catalog, pg_temp as $$
  with need as (select coalesce((app.setting('proof') ->> 'required_before_production')::boolean, true) as proof),
  o as (
    select x.id, x.number, x.customer_name, x.status, x.speed_tier, x.expected_to, x.created_at, x.paid_at, f.status as proof,
      (select sum(i.quantity) from zil.order_items i where i.order_id = x.id) as pieces,
      (select j.issue from zil.fulfilment_jobs j where j.order_id = x.id and j.issue is not null and j.status not in ('cancelled', 'delivered') limit 1) as issue,
      x.status in ('paid', 'in_production') and x.expected_to < (now() at time zone 'America/Toronto')::date as late
    from zil.orders x left join lateral (select p.status from zil.order_proofs p where p.order_id = x.id and p.status <> 'replaced' order by p.version desc limit 1) f on true
    where x.status in ('paid', 'in_production', 'shipped') order by x.created_at desc limit 400),
  s as (select o.*, case when o.status = 'shipped' then 'shipped' when o.status = 'in_production' then 'in_production' when o.proof = 'approved' then 'ready' when o.proof = 'sent' then 'customer'
      when o.proof = 'changes' then 'proof' when need.proof then 'proof' else 'ready' end as step from o, need)
  select jsonb_build_object('rows', coalesce(jsonb_agg(jsonb_build_object('id', id, 'number', number, 'customer_name', customer_name, 'step', step, 'speed_tier', speed_tier, 'expected_to', expected_to, 'pieces', pieces,
    'issue', issue, 'late', late, 'changes', proof = 'changes', 'created_at', created_at) order by late desc, (speed_tier = 'rush') desc, created_at desc), '[]'::jsonb)) from s $$;

-- ---- To-dos of the person's role, and the queues that have work in them
create function app.staff_todos(p_staff uuid) returns jsonb language sql stable security definer set search_path = pg_catalog, pg_temp as $$
  select coalesce(jsonb_agg(jsonb_build_object('id', t.id, 'title', t.title, 'detail', t.detail, 'priority', t.priority, 'due', t.due, 'created_at', t.created_at, 'role', t.role,
      'late', t.due < (now() at time zone 'America/Toronto')::date, 'may_done', t.url is null and coalesce(t.source, '') not like 'payout%',
      'url', coalesce(t.url, case when t.source like 'payout%' then '/admin/payouts' when t.source like 'crash:%' or t.source like 'heal%' then '/admin/self-healing' end))
      order by t.priority, t.due nulls last, t.created_at desc), '[]'::jsonb)
  from (select x.* from app.todo x where x.done_at is null and (x.snoozed_until is null or x.snoozed_until <= now())
          and (x.assignee_staff_id = p_staff or (x.assignee_staff_id is null and (current_setting('app.staff_role', true) = 'admin' or x.role = current_setting('app.staff_role', true))))
        order by x.priority, x.due nulls last, x.created_at desc limit 100) t $$;
create function app.staff_todo_act(p jsonb, p_staff uuid) returns jsonb language plpgsql security definer set search_path = pg_catalog, pg_temp as $$
declare t app.todo;
begin
  select * into t from app.todo where id = (p ->> 'id')::uuid and done_at is null and (assignee_staff_id = p_staff or current_setting('app.staff_role', true) = 'admin'
    or (assignee_staff_id is null and role = current_setting('app.staff_role', true))) for update;
  if t.id is null then raise exception 'That To-do is done or belongs to someone else.' using errcode = '22023'; end if;
  if p ->> 'do' = 'later' then update app.todo set snoozed_until = (((now() at time zone 'America/Toronto')::date + 1) + time '08:00') at time zone 'America/Toronto' where id = t.id;
  elsif p ->> 'do' = 'done' then
    if t.url is not null or t.source like 'payout%' then raise exception 'This To-do closes by itself when its work is done. Open it.' using errcode = '22023'; end if;
    update app.todo set done_at = now() where id = t.id;
  else raise exception 'That action is not available.' using errcode = '22023'; end if;
  insert into app.audit_log (actor, action, subject, detail) values (p_staff::text, 'todo.' || (p ->> 'do'), t.id::text, '{}'::jsonb);
  perform app.live_bump(array['alerts']);
  return jsonb_build_object('ok', true);
end $$;
create function app.staff_today(p_staff uuid) returns jsonb language plpgsql stable security definer set search_path = pg_catalog, pg_temp as $$
declare v_role text := current_setting('app.staff_role', true); v_today date := (now() at time zone 'America/Toronto')::date; b jsonb := (app.orders_board()) -> 'rows'; q jsonb := '[]'::jsonb; hot jsonb := '[]'::jsonb;
begin
  if v_role in ('admin', 'sales', 'support') then
    q := q || jsonb_build_object('k', 'Leads with no owner', 'n', (select count(*) from app.lead where status = 'new' and owner_id is null), 'url', '/staff/leads', 'now', true)
           || jsonb_build_object('k', 'Follow-ups due', 'n', (select count(*) from app.lead l where l.status in ('new', 'contacted') and l.next_on <= v_today and (v_role = 'admin' or l.owner_id = p_staff)), 'url', '/staff/leads', 'now', true)
           || jsonb_build_object('k', 'Chats waiting', 'n', (select count(*) from app.chat_conversation where status = 'waiting'), 'url', '/staff/chat', 'now', true)
           || jsonb_build_object('k', 'Quotes ending soon', 'n', (select count(*) from zil.quotes x where x.status = 'sent' and x.expires_at between now() and now() + interval '3 days'), 'url', '/staff/quotes?status=sent', 'now', false);
    select coalesce(jsonb_agg(h.j), '[]'::jsonb) into hot from (select x.j from (select jsonb_build_object('id', l.id, 'name', coalesce(l.name, l.email, 'No name'), 'heat', app.lead_heat(l), 'value_cents', l.value_cents, 'owner_name', s.name) as j, l.created_at as at
      from app.lead l left join app.staff s on s.id = l.owner_id where l.status in ('new', 'contacted') and app.lead_seen(l.owner_id) order by l.created_at desc limit 200) x
      where x.j #>> '{heat,level}' = 'hot' order by (x.j #>> '{heat,score}')::integer desc, x.at desc limit 4) h;
  end if;
  if v_role in ('admin', 'support', 'production') then
    q := q || jsonb_build_object('k', 'Problems to decide', 'n', (select count(*) from zil.order_claims where status = 'open'), 'url', '/staff/claims?filter=open', 'now', true);
  end if;
  if v_role in ('admin', 'production') then
    q := q || jsonb_build_object('k', 'Proofs to send', 'n', (select count(*) from jsonb_array_elements(b) x where x ->> 'step' = 'proof'), 'url', '/staff/orders?view=board', 'now', false)
           || jsonb_build_object('k', 'Ready to print', 'n', (select count(*) from jsonb_array_elements(b) x where x ->> 'step' = 'ready'), 'url', '/staff/orders?view=board', 'now', false)
           || jsonb_build_object('k', 'Late orders', 'n', (select count(*) from jsonb_array_elements(b) x where (x ->> 'late')::boolean), 'url', '/staff/orders?view=board', 'now', true)
           || jsonb_build_object('k', 'Jobs with a problem', 'n', (select count(*) from zil.fulfilment_jobs where issue is not null and status not in ('delivered', 'cancelled')), 'url', '/staff/fulfilment?filter=issues', 'now', true);
  end if;
  if v_role in ('admin', 'finance') then
    q := q || jsonb_build_object('k', 'Refunds to send', 'n', (select count(*) from zil.order_claims where status = 'refund_pending'), 'url', '/staff/claims?filter=refund_pending', 'now', true)
           || jsonb_build_object('k', 'Payouts that failed', 'n', (select count(*) from app.payout where status = 'failed'), 'url', '/staff/payouts', 'now', true)
           || jsonb_build_object('k', 'Disputes to answer', 'n', (select count(*) from app.payment_dispute where status in ('needs_response', 'warning_needs_response')), 'url', '/staff/disputes', 'now', true);
  end if;
  if v_role in ('admin', 'sales', 'support') then
    q := q || jsonb_build_object('k', 'Reviews to publish', 'n', (select count(*) from zil.order_reviews where status = 'new'), 'url', '/staff/reviews?status=new', 'now', false);
  end if;
  return jsonb_build_object('queues', (select coalesce(jsonb_agg(x), '[]'::jsonb) from jsonb_array_elements(q) x where (x ->> 'n')::integer > 0), 'todos', app.staff_todos(p_staff), 'hot', hot);
end $$;
select pg_temp.patch_fn('app.staff_dashboard(uuid)'::regprocedure, 'select jsonb_build_object(
    ''orders_open''', 'select app.staff_today(p_staff) || jsonb_build_object(
    ''orders_open''');

-- ---- one page per customer
create function app.customer_page(p_id uuid) returns jsonb language sql stable security definer set search_path = pg_catalog, pg_temp as $$
  select jsonb_build_object('id', c.id, 'name', c.name, 'email', c.email, 'phone', c.phone, 'notes', c.notes, 'created_at', c.created_at,
    'orders', (select coalesce(jsonb_agg(jsonb_build_object('id', o.id, 'number', o.number, 'status', o.status, 'total_cents', o.total_cents, 'paid_cents', o.paid_cents, 'refunded_cents', o.refunded_cents, 'created_at', o.created_at,
        'items', (select string_agg(i.quantity || ' x ' || i.product_name, ', ' order by i.created_at, i.id) from zil.order_items i where i.order_id = o.id)) order by o.created_at desc), '[]'::jsonb)
      from (select * from zil.orders x where x.customer_id = c.id order by x.created_at desc limit 50) o),
    'quotes', (select coalesce(jsonb_agg(jsonb_build_object('id', q.id, 'number', q.number, 'status', q.status, 'total_cents', q.subtotal_cents - q.discount_cents, 'created_at', q.created_at) order by q.created_at desc), '[]'::jsonb)
      from (select * from zil.quotes x where lower(x.email) = lower(c.email) order by x.created_at desc limit 50) q),
    'leads', (select coalesce(jsonb_agg(jsonb_build_object('id', l.id, 'kind', l.kind, 'status', l.status, 'message', left(l.message, 160), 'created_at', l.created_at) order by l.created_at desc), '[]'::jsonb)
      from (select * from app.lead x where (x.customer_id = c.id or lower(x.email) = lower(c.email)) and app.lead_seen(x.owner_id) order by x.created_at desc limit 50) l),
    'claims', (select coalesce(jsonb_agg(jsonb_build_object('id', k.id, 'number', k.number, 'status', k.status, 'kind', k.kind, 'created_at', k.created_at) order by k.created_at desc), '[]'::jsonb)
      from zil.order_claims k join zil.orders o on o.id = k.order_id where o.customer_id = c.id),
    'reviews', (select coalesce(jsonb_agg(jsonb_build_object('rating', r.rating, 'comment', r.comment, 'created_at', r.created_at) order by r.created_at desc), '[]'::jsonb) from zil.order_reviews r join zil.orders o on o.id = r.order_id where o.customer_id = c.id))
  from zil.customers c where c.id = p_id and c.deleted_at is null $$;
create function app.customer_note_set(p jsonb) returns jsonb language plpgsql security definer set search_path = pg_catalog, pg_temp as $$
begin
  if length(coalesce(p ->> 'notes', '')) > 2000 then raise exception 'Keep the note under 2,000 characters.' using errcode = '22023'; end if;
  update zil.customers set notes = nullif(btrim(p ->> 'notes'), ''), updated_at = now() where id = (p ->> 'id')::uuid and deleted_at is null;
  if not found then raise exception 'That customer does not exist.' using errcode = '22023'; end if;
  return jsonb_build_object('ok', true);
end $$;

-- ---- search the records a role may open: a number, a name, an email or a phone
create function app.staff_search(p_q text) returns jsonb language sql stable security definer set search_path = pg_catalog, pg_temp as $$
  with t as (select btrim(left(p_q, 80)) as q), k as (select '%' || replace(replace(replace(q, '\', '\\'), '%', '\%'), '_', '\_') || '%' as l, case when length(regexp_replace(q, '[^0-9]', '', 'g')) >= 4 then '%' || regexp_replace(q, '[^0-9]', '', 'g') || '%' end as d from t where length(q) >= 2)
  select jsonb_build_array(
    jsonb_build_object('key', 'orders', 'label', 'Orders', 'rows', (select coalesce(jsonb_agg(jsonb_build_object('title', x.number || ', ' || x.customer_name, 'sub', replace(x.status, '_', ' '), 'href', '/staff/orders/' || x.id)), '[]'::jsonb)
      from (select o.* from zil.orders o join zil.customers c on c.id = o.customer_id, k where o.number ilike k.l or o.customer_name ilike k.l or c.email ilike k.l or o.tracking ilike k.l order by o.created_at desc limit 6) x)),
    jsonb_build_object('key', 'leads', 'label', 'Leads', 'rows', (select coalesce(jsonb_agg(jsonb_build_object('title', coalesce(x.name, x.email, 'No name'), 'sub', x.kind || ', ' || x.status, 'href', '/staff/leads/' || x.id)), '[]'::jsonb)
      from (select l.* from app.lead l, k where l.status <> 'spam' and app.lead_seen(l.owner_id) and (l.name ilike k.l or l.email ilike k.l or l.phone like k.d) order by l.created_at desc limit 6) x)),
    jsonb_build_object('key', 'quotes', 'label', 'Quotes', 'rows', (select coalesce(jsonb_agg(jsonb_build_object('title', x.number || ', ' || x.customer_name, 'sub', x.status, 'href', '/staff/quotes/' || x.id)), '[]'::jsonb)
      from (select q.* from zil.quotes q, k where q.number ilike k.l or q.customer_name ilike k.l or q.email ilike k.l order by q.created_at desc limit 6) x)),
    jsonb_build_object('key', 'customers', 'label', 'Customers', 'rows', (select coalesce(jsonb_agg(jsonb_build_object('title', coalesce(x.name, x.email), 'sub', x.email, 'href', '/staff/customers/' || x.id)), '[]'::jsonb)
      from (select c.* from zil.customers c, k where c.deleted_at is null and (c.name ilike k.l or c.email ilike k.l or c.phone like k.d) order by c.created_at desc limit 6) x)),
    jsonb_build_object('key', 'jobs', 'label', 'Print jobs', 'rows', (select coalesce(jsonb_agg(jsonb_build_object('title', x.number, 'sub', replace(x.status, '_', ' '), 'href', '/staff/fulfilment/' || x.id)), '[]'::jsonb)
      from (select j.* from zil.fulfilment_jobs j, k where j.number ilike k.l order by j.created_at desc limit 6) x)),
    jsonb_build_object('key', 'shops', 'label', 'Print shops', 'rows', (select coalesce(jsonb_agg(jsonb_build_object('title', x.name, 'sub', x.status, 'href', '/staff/print-shops/' || x.id)), '[]'::jsonb)
      from (select s.* from zil.print_shops s, k where s.name ilike k.l or s.email ilike k.l order by s.created_at desc limit 6) x))) $$;

-- ---- saved replies (texts) and call scripts
create table zil.saved_replies (
  id uuid primary key default gen_random_uuid(), title text not null check (length(title) between 2 and 80), body text not null check (length(body) between 5 and 480),
  about text not null default 'any' check (about in ('any', 'lead', 'order')), active boolean not null default true,
  created_by uuid references app.staff (id) on delete set null, created_at timestamptz not null default now(), updated_at timestamptz not null default now());
create index saved_replies_by on zil.saved_replies (created_by);
alter table zil.saved_replies enable row level security;
revoke all on zil.saved_replies from public, anon, authenticated, service_role;
insert into zil.saved_replies (title, body, about) values
  ('Got your request', 'Hi {name}, thanks for your request. I am working on your quote. Is there a day you need the order by?', 'lead'),
  ('Artwork needed', 'Hi {name}, can you send your logo file? A PDF, SVG or a large PNG works best. Reply to our email and attach it.', 'any'),
  ('Quote sent', 'Hi {name}, your quote is in your email. Open the link to approve it. Any question, reply here.', 'lead'),
  ('Tried to call', 'Hi {name}, I just tried to call you about your request. What is a good time to talk?', 'lead'),
  ('Proof waiting', 'Hi {name}, the proof for order {number} is in your email. We print once you approve it.', 'order'),
  ('Order shipped', 'Hi {name}, order {number} has shipped. The tracking number is on your order page.', 'order');
create function app.saved_replies_view() returns jsonb language sql stable security definer set search_path = pg_catalog, pg_temp as $$
  select jsonb_build_object('replies', (select coalesce(jsonb_agg(jsonb_build_object('id', r.id, 'title', r.title, 'body', r.body, 'about', r.about) order by r.title), '[]'::jsonb) from zil.saved_replies r where r.active),
    'scripts', (select coalesce(jsonb_agg(jsonb_build_object('kind', s.kind, 'code', s.code, 'title', s.title, 'body', s.body) order by s.kind desc, s.body ->> 'sort', s.title), '[]'::jsonb) from app.call_script s where s.brand_id = 'zillions' or s.brand_id is null)) $$;
create function app.saved_reply_do(p jsonb, p_staff uuid) returns jsonb language plpgsql security definer set search_path = pg_catalog, pg_temp as $$
declare v_t text := btrim(coalesce(p ->> 'title', '')); v_b text := btrim(coalesce(p ->> 'body', '')); v_a text := coalesce(nullif(p ->> 'about', ''), 'any'); v_id uuid := nullif(p ->> 'id', '')::uuid;
begin
  if not app.staff_role_in(array['admin', 'sales', 'support', 'production']) then raise exception 'Saved replies are for Sales, Support, Production and Admin.' using errcode = '42501'; end if;
  if p ->> 'do' = 'remove' then
    update zil.saved_replies set active = false, updated_at = now() where id = v_id and active;
    if not found then raise exception 'That saved reply does not exist.' using errcode = '22023'; end if;
    return jsonb_build_object('ok', true);
  end if;
  if length(v_t) not between 2 and 80 then raise exception 'Give the reply a short name.' using errcode = '22023'; end if;
  if length(v_b) not between 5 and 480 then raise exception 'Write the reply in 5 to 480 characters.' using errcode = '22023'; end if;
  if v_a not in ('any', 'lead', 'order') then raise exception 'Choose where the reply is offered.' using errcode = '22023'; end if;
  if v_id is null then insert into zil.saved_replies (title, body, about, created_by) values (v_t, v_b, v_a, p_staff) returning id into v_id;
  else
    update zil.saved_replies set title = v_t, body = v_b, about = v_a, updated_at = now() where id = v_id and active;
    if not found then raise exception 'That saved reply does not exist.' using errcode = '22023'; end if;
  end if;
  return jsonb_build_object('ok', true, 'id', v_id);
end $$;
insert into app.call_script (brand_id, kind, code, title, body) values
  ('zillions', 'situation', 'quote', 'They asked for a quote', '{"sort":1,"for":["quote","checkout"],"steps":["Say your own first name and that you are calling about the request they sent.","Ask what the order is for and the day they need it in hand.","Check the product, the pieces and the sizes. Ask where the print goes and how many colours it has.","Ask if they have the artwork as a file. If not, ask for the best copy they have.","Say what happens next: the quote comes by email, they approve it there, then they see a proof.","Agree on the next step and write it down here."]}'),
  ('zillions', 'situation', 'question', 'They sent a question', '{"sort":2,"for":["contact"],"steps":["Say your own first name and read their question back in your words.","Answer it. If you are not sure, say so and say when you will call back.","Ask if they have an order in mind. If yes, take the product, the pieces and the day.","Agree on the next step and write it down here."]}'),
  ('zillions', 'situation', 'shop', 'A print shop applied', '{"sort":3,"for":["supplier"],"steps":["Say your own first name and thank them for applying.","Ask which print methods they run in house and how many pieces a day they can take.","Ask for their price per piece and setup fee for each method.","Explain how it works: we send the job with approved artwork and the blanks, they print, add photos for the quality check and ship.","Tell them an Admin reviews the application, then they sign the agreement in their portal."]}'),
  ('zillions', 'situation', 'partner', 'A partner applied', '{"sort":4,"for":["partner"],"steps":["Say your own first name and thank them for applying.","Ask who they would send to us and how they talk to those people.","Explain how it works: they get a link, and earn a share of each order placed through it.","Tell them Finance or Admin sets up the link by email."]}'),
  ('zillions', 'situation', 'voicemail', 'Leaving a voicemail', '{"sort":5,"for":["quote","checkout","contact","supplier","partner","game"],"steps":["Say your own first name, not a business name.","Say in one sentence what you are calling about.","Say you will send an email too, and when you will try again.","Keep it under 20 seconds."]}'),
  ('zillions', 'faq', 'artwork', 'Which file is best for artwork?', '{"sort":1,"answer":"A PDF or SVG is best. A large PNG also works. We send a proof of the print before we make the order."}'),
  ('zillions', 'faq', 'methods', 'Which print method should I choose?', '{"sort":2,"answer":"Screen printing for larger runs with a few flat colours. Embroidery for caps and uniforms. DTF or DTG for photos and many colours."}'),
  ('zillions', 'faq', 'tax', 'Is shipping and tax in the quote?', '{"sort":3,"answer":"No. Both are added when they approve the quote and give the shipping address."}'),
  ('zillions', 'faq', 'change', 'Can they change the order after paying?', '{"sort":4,"answer":"Ask them before production starts. Write the change as a note on the order and tell Production."}')
on conflict do nothing;

-- ---- the door
select pg_temp.patch_fn('app.door(uuid,text,text,text,jsonb)'::regprocedure, 'when ''staff_read:orders'' then return app.orders_list(p);', $q$when 'staff_read:orders' then return app.orders_list(p);
    when 'staff_read:orders_board' then return app.orders_board();
    when 'staff_read:customer' then return app.customer_page((p ->> 'id')::uuid);
    when 'staff_read:search' then return app.staff_search(p ->> 'q');
    when 'staff_read:replies' then return app.saved_replies_view();
    when 'staff_do:reply_do' then return app.saved_reply_do(p, p_staff);
    when 'staff_do:customer_note' then return app.customer_note_set(p);
    when 'staff_do:lead_call_log' then return app.lead_call_log(p, p_staff);
    when 'staff_do:leads_bulk' then return app.leads_bulk(p, p_staff);
    when 'staff_do:todo_act' then return app.staff_todo_act(p, p_staff);
    when 'ops_do:orders_bulk' then return app.orders_bulk(p, p_staff);$q$);
revoke all on function app.staff_role_in(text[]), app.lead_heat(app.lead), app.lead_call_log(jsonb, uuid), app.bulk_ids(jsonb), app.leads_bulk(jsonb, uuid), app.orders_bulk(jsonb, uuid), app.orders_board(), app.staff_todos(uuid),
  app.staff_todo_act(jsonb, uuid), app.staff_today(uuid), app.customer_page(uuid), app.customer_note_set(jsonb), app.staff_search(text), app.saved_replies_view(), app.saved_reply_do(jsonb, uuid) from public, anon, authenticated, service_role;
-- An Admin who paused their own access locked themselves out of the page that gives it back.
select pg_temp.patch_fn('app.staff_access_do(jsonb,uuid)'::regprocedure, 'if s.owner then raise', 'if s.id = p_staff then raise exception ''You cannot pause your own access. Ask another Admin.'' using errcode = ''22023''; end if;
    if s.owner then raise');
-- The settings page shows money in dollars and percentages as they read: the labels say so.
update zil.settings set label = 'Bundle prices' where key = 'bundles' and label = 'Bundle prices in cents';
update zil.settings set label = replace(replace(replace(replace(label, 'the yearly percentage in basis points (1500 = 15%)', 'the yearly percentage'), 'the smallest investment in cents', 'the smallest investment'), 'a first order (cents)', 'a first order'), 'the value of 100 points in cents', 'the value of 100 points');
update zil.settings set label = replace(replace(label, 'own domain (cents)', 'own domain'), '(a code, in cents, 0 for none)', '(a code, 0 for none)') where key in ('white_label', 'rewards');
update app.schema_marker set version = 93, applied_at = now();
