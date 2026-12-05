-- 0066 parity desks (REQ-068): the staff Alerts desk and the Reports desk, as CarmaCars has them
-- (from CarmaCars admin alerts and reports pages), adapted to orders and leads. Reads and one write go through the door.

create function pg_temp.patch_fn(p_sig regprocedure, p_old text, p_new text) returns void language plpgsql as $$
declare d text := pg_get_functiondef(p_sig);
begin
  if position(p_old in d) = 0 then raise exception 'the text to change was not found in %: %', p_sig, left(p_old, 120); end if;
  execute replace(d, p_old, p_new);
end $$;

-- The signed-in person's own alerts, read and unread, newest first. p: { show: 'unread' | 'all' }.
create function app.alerts_desk(p_staff uuid, p jsonb default '{}'::jsonb) returns jsonb
language sql stable security definer set search_path = pg_catalog, pg_temp as $$
  select jsonb_build_object(
    'unread', (select count(*) from app.alert where staff_id = p_staff and read_at is null),
    'urgent', (select count(*) from app.alert where staff_id = p_staff and read_at is null and tier = 'urgent'),
    'rows', coalesce((select jsonb_agg(jsonb_build_object('id', a.id, 'title', a.title, 'body', a.body, 'url', a.url, 'tier', a.tier, 'grp', a.grp,
        'created_at', a.created_at, 'read_at', a.read_at) order by a.created_at desc, a.id desc)
      from (select * from app.alert x where x.staff_id = p_staff and (coalesce(p ->> 'show', 'unread') = 'all' or x.read_at is null)
            order by x.created_at desc, x.id desc limit 200) a), '[]'::jsonb)) $$;

create function app.alert_read_all(p_staff uuid) returns jsonb
language plpgsql security definer set search_path = pg_catalog, pg_temp as $$
declare n integer;
begin
  update app.alert set read_at = now() where staff_id = p_staff and read_at is null;
  get diagnostics n = row_count;
  perform app.live_bump(array['alerts']);
  return jsonb_build_object('ok', true, 'count', n);
end $$;

-- Reports: sales by week (last 8), orders by status, leads by source with how many were won (last 30 days).
-- Money figures only for Finance and Admin; everyone else sees counts.
create function app.reports_desk(p_staff uuid) returns jsonb
language plpgsql stable security definer set search_path = pg_catalog, pg_temp as $$
declare v_money boolean := app.money_role_ok();
begin
  return jsonb_build_object('money', v_money,
    'weeks', coalesce((select jsonb_agg(jsonb_build_object('week', w.wk, 'orders', w.n, 'paid_cents', case when v_money then w.c end) order by w.wk desc)
      from (select to_char(date_trunc('week', o.paid_at at time zone 'America/Toronto'), 'YYYY-MM-DD') wk, count(*) n, coalesce(sum(o.paid_cents), 0) c
            from zil.orders o where o.paid_at >= now() - interval '8 weeks' group by 1) w), '[]'::jsonb),
    'statuses', coalesce((select jsonb_agg(jsonb_build_object('status', s.status, 'orders', s.n) order by s.n desc)
      from (select status, count(*) n from zil.orders group by status) s), '[]'::jsonb),
    'sources', coalesce((select jsonb_agg(jsonb_build_object('source', s.src, 'leads', s.n, 'won', s.won) order by s.n desc)
      from (select coalesce(nullif(l.source, ''), 'direct') src, count(*) n, count(*) filter (where l.status = 'won') won
            from app.lead l where l.created_at >= now() - interval '30 days' and l.status <> 'spam' group by 1) s), '[]'::jsonb));
end $$;

do $$
declare f text;
begin
  for f in select p.oid::regprocedure::text from pg_proc p where p.pronamespace = 'app'::regnamespace and p.proname in ('alerts_desk', 'alert_read_all', 'reports_desk') loop
    execute format('revoke all on function %s from public, anon, authenticated', f);
    execute format('grant execute on function %s to service_role', f);
  end loop;
end $$;

select pg_temp.patch_fn('app.door(uuid, text, text, text, jsonb)'::regprocedure, $o$    else raise exception 'That action is not available.'$o$,
  $n$    when 'staff_read:alerts_desk' then return app.alerts_desk(p_staff, p);
    when 'staff_do:alert_read_all' then return app.alert_read_all(p_staff);
    when 'staff_read:reports' then return app.reports_desk(p_staff);
    else raise exception 'That action is not available.'$n$);

-- ---------------------------------------------------------------- reviews (from CarmaCars reviews, adapted to orders)
-- A customer reviews a delivered order from a link that holds the order's own token. A review is held until Sales or
-- an Admin publishes it; only published reviews are public.
create table zil.order_reviews (
  id         uuid primary key default gen_random_uuid(),
  order_id   uuid not null unique references zil.orders (id) on delete cascade,
  rating     integer not null check (rating between 1 and 5),
  comment    text check (comment is null or length(comment) <= 2000),
  name       text not null,
  status     text not null default 'new' check (status in ('new', 'published', 'hidden')),
  created_at timestamptz not null default now(),
  decided_by uuid references app.staff (id) on delete set null,
  decided_at timestamptz
);
create index order_reviews_status on zil.order_reviews (status, created_at desc);
create index order_reviews_decided_by on zil.order_reviews (decided_by);
alter table zil.order_reviews enable row level security;
revoke all on zil.order_reviews from public, anon, authenticated, service_role;
create policy order_reviews_admin on zil.order_reviews for all to service_role using (false);

-- What the review page needs from the token: the order number, whether it can be reviewed and what was said.
create function app.order_review_by_token(p_token text) returns jsonb
language sql stable security definer set search_path = pg_catalog, pg_temp as $$
  select jsonb_build_object('number', o.number, 'can_review', o.status = 'delivered' and r.id is null,
    'delivered', o.status = 'delivered', 'rating', r.rating, 'comment', r.comment)
  from zil.orders o left join zil.order_reviews r on r.order_id = o.id
  where o.token = p_token and length(p_token) >= 32 $$;

create function app.order_review_submit(p_token text, p_rating integer, p_comment text) returns jsonb
language plpgsql security definer set search_path = pg_catalog, pg_temp as $$
declare o zil.orders; v_name text;
begin
  select * into o from zil.orders where token = p_token and length(p_token) >= 32;
  if not found then raise exception 'This review link is not valid.' using errcode = '22023'; end if;
  if o.status <> 'delivered' then raise exception 'You can review an order once it is delivered.' using errcode = '22023'; end if;
  if p_rating is null or p_rating not between 1 and 5 then raise exception 'Choose 1 to 5 stars.' using errcode = '22023'; end if;
  if length(coalesce(p_comment, '')) > 2000 then raise exception 'Keep the review under 2,000 characters.' using errcode = '22023'; end if;
  if exists (select 1 from zil.order_reviews where order_id = o.id) then raise exception 'You already reviewed this order. Thank you.' using errcode = '22023'; end if;
  -- first name and last initial only
  v_name := split_part(trim(o.customer_name), ' ', 1) || case when position(' ' in trim(o.customer_name)) > 0 then ' ' || left(split_part(trim(o.customer_name), ' ', 2), 1) || '.' else '' end;
  insert into zil.order_reviews (order_id, rating, comment, name) values (o.id, p_rating, nullif(trim(p_comment), ''), v_name);
  insert into app.alert (staff_id, code, tier, title, body, url, grp)
  select st.id, 'review_new', case when p_rating <= 2 then 'urgent' else 'normal' end,
         case when p_rating <= 2 then 'A low review came in for order ' || o.number else 'A new review came in for order ' || o.number end,
         p_rating || ' of 5 stars. Publish it or reply to the customer.', '/staff/reviews', 'reviews'
  from app.staff st where st.active and st.role in ('admin', 'sales', 'support');
  perform app.live_bump(array['alerts', 'reviews']);
  return jsonb_build_object('ok', true);
end $$;

create function app.reviews_desk(p jsonb default '{}'::jsonb) returns jsonb
language sql stable security definer set search_path = pg_catalog, pg_temp as $$
  select jsonb_build_object(
    'new', (select count(*) from zil.order_reviews where status = 'new'),
    'average', (select round(avg(rating), 2) from zil.order_reviews where status = 'published'),
    'rows', coalesce((select jsonb_agg(jsonb_build_object('id', r.id, 'rating', r.rating, 'comment', r.comment, 'name', r.name, 'status', r.status,
        'created_at', r.created_at, 'order_id', r.order_id, 'order_number', r.num) order by r.created_at desc, r.id desc)
      from (select x.*, o.number num from zil.order_reviews x join zil.orders o on o.id = x.order_id
            where nullif(p ->> 'status', '') is null or x.status = p ->> 'status' order by x.created_at desc, x.id desc limit 200) r), '[]'::jsonb)) $$;

create function app.review_set(p_staff uuid, p jsonb) returns jsonb
language plpgsql security definer set search_path = pg_catalog, pg_temp as $$
begin
  if not exists (select 1 from app.staff where id = p_staff and active and role in ('admin', 'sales', 'support')) then raise exception 'This is for Sales, Support and Admin.' using errcode = '42501'; end if;
  if p ->> 'status' not in ('published', 'hidden') then raise exception 'Choose publish or hide.' using errcode = '22023'; end if;
  update zil.order_reviews set status = p ->> 'status', decided_by = p_staff, decided_at = now() where id = (p ->> 'id')::uuid;
  if not found then raise exception 'That review does not exist.' using errcode = '22023'; end if;
  perform app.live_bump(array['reviews']);
  return jsonb_build_object('ok', true);
end $$;

-- Public: the published reviews, newest first, for the reviews page and the star rating in search results.
create function app.reviews_published(p_limit integer default 50) returns jsonb
language sql stable security definer set search_path = pg_catalog, pg_temp as $$
  select coalesce(jsonb_agg(jsonb_build_object('rating', r.rating, 'comment', r.comment, 'name', r.name, 'date', r.created_at) order by r.created_at desc), '[]'::jsonb)
  from (select * from zil.order_reviews where status = 'published' order by created_at desc limit least(coalesce(p_limit, 50), 200)) r $$;

do $$
declare f text;
begin
  for f in select p.oid::regprocedure::text from pg_proc p where p.pronamespace = 'app'::regnamespace
           and p.proname in ('order_review_by_token', 'order_review_submit', 'reviews_desk', 'review_set', 'reviews_published') loop
    execute format('revoke all on function %s from public, anon, authenticated', f);
    execute format('grant execute on function %s to service_role', f);
  end loop;
end $$;

select pg_temp.patch_fn('app.door(uuid, text, text, text, jsonb)'::regprocedure, $o$    else raise exception 'That action is not available.'$o$,
  $n$    when 'staff_read:reviews' then return app.reviews_desk(p);
    when 'staff_do:review_set' then return app.review_set(p_staff, p);
    else raise exception 'That action is not available.'$n$);

-- ---------------------------------------------------------------- the customer's own profile (CarmaCars account profile)
create function app.customer_profile(p_customer uuid) returns jsonb
language sql stable security definer set search_path = pg_catalog, pg_temp as $$
  select jsonb_build_object('email', c.email, 'name', c.name, 'phone', c.phone, 'deletion_requested_at', c.deletion_requested_at)
  from zil.customers c where c.id = p_customer and c.deleted_at is null $$;

-- Name and phone. The phone is stored as +1 and ten digits (a leading 1 is accepted); a blank phone clears it.
create function app.customer_profile_set(p_customer uuid, p jsonb) returns jsonb
language plpgsql security definer set search_path = pg_catalog, pg_temp as $$
declare v_name text := nullif(trim(p ->> 'name'), ''); v_digits text := regexp_replace(coalesce(p ->> 'phone', ''), '\D', '', 'g'); v_phone text;
begin
  if v_name is not null and length(v_name) > 120 then raise exception 'Keep your name under 120 characters.' using errcode = '22023'; end if;
  if v_digits = '' then v_phone := null;
  elsif length(v_digits) = 10 then v_phone := '+1' || v_digits;
  elsif length(v_digits) = 11 and left(v_digits, 1) = '1' then v_phone := '+' || v_digits;
  else raise exception 'Give a phone number with 10 digits, like 416 555 0100.' using errcode = '22023'; end if;
  update zil.customers set name = v_name, phone = v_phone, updated_at = now() where id = p_customer and deleted_at is null;
  if not found then raise exception 'Sign in to continue.' using errcode = '42501'; end if;
  return jsonb_build_object('ok', true);
end $$;
revoke all on function app.customer_profile(uuid), app.customer_profile_set(uuid, jsonb) from public, anon, authenticated;
grant execute on function app.customer_profile(uuid), app.customer_profile_set(uuid, jsonb) to service_role;

update app.schema_marker set version = 66, applied_at = now();
