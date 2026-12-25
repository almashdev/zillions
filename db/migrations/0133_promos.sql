-- 0133 promos for holidays and events (REQ-009). An Admin plans a code ahead: a percentage off, the days it runs and the line the site
-- shows. It starts and ends by itself on Toronto days. Everybody can use it, one paid order for each person. It never adds up with the
-- birthday or holiday discount of Rewards (order_create takes the bigger one) and it does not touch bundles, which are requests.
create function pg_temp.patch_fn(p_sig regprocedure, p_old text, p_new text) returns void language plpgsql as $$
declare d text := pg_get_functiondef(p_sig);
begin
  if position(p_old in d) = 0 then raise exception 'the text to change was not found in %: %', p_sig, left(p_old, 120); end if;
  execute replace(d, p_old, p_new);
end $$;

create table zil.promos (
  id         uuid primary key default gen_random_uuid(),
  code       text not null unique check (code ~ '^[A-Z0-9]{4,16}$' and code not like 'ZF%'),
  headline   text not null check (length(headline) between 4 and 60),
  percent    integer not null check (percent between 5 and 25),
  min_subtotal_cents bigint not null default 0 check (min_subtotal_cents between 0 and 1000000),
  starts_on  date not null,
  ends_on    date not null,
  created_by uuid references app.staff (id) on delete set null,
  created_at timestamptz not null default now(),
  check (ends_on between starts_on and starts_on + 60)
);
create index promos_created_by on zil.promos (created_by);
create index orders_promo_code on zil.orders (promo_code) where promo_code is not null;
alter table zil.promos enable row level security;
revoke all on zil.promos from public, anon, authenticated;

create function app.promo_today() returns date
language sql stable set search_path = pg_catalog, pg_temp as $$ select (now() at time zone 'America/Toronto')::date $$;

/** A code many people share (a friend code or a promo): one person's order never ends it for the others. */
create function app.promo_shared(p_code text) returns boolean
language sql stable security definer set search_path = pg_catalog, pg_temp as $$
  select upper(btrim(p_code)) like 'ZF%' or exists (select 1 from zil.promos where code = upper(btrim(p_code))) $$;

/** The promo that runs today, for the site and the app. Of two, the one that ends first. */
create function app.promo_now() returns jsonb
language sql stable security definer set search_path = pg_catalog, pg_temp as $$
  select jsonb_build_object('code', code, 'headline', headline, 'percent', percent, 'min_subtotal_cents', min_subtotal_cents, 'ends_on', ends_on)
    from zil.promos where app.promo_today() between starts_on and ends_on order by ends_on, created_at limit 1 $$;

select pg_temp.patch_fn('app.settings_public()'::regprocedure, $o$  select jsonb_build_object($o$, $n$  select jsonb_build_object('promo', app.promo_now(),$n$);

select pg_temp.patch_fn('app.promo_check(text,bigint,text)'::regprocedure, $o$  if upper(trim(p_code)) ~ '^ZF$o$, $n$  declare d zil.promos;
  begin
    select * into d from zil.promos where code = upper(trim(p_code));
    if found then
      if app.promo_today() < d.starts_on then return jsonb_build_object('ok', false, 'message', 'That code starts on ' || to_char(d.starts_on, 'FMMonth FMDD') || '.'); end if;
      if app.promo_today() > d.ends_on then return jsonb_build_object('ok', false, 'message', 'That code ended on ' || to_char(d.ends_on, 'FMMonth FMDD') || '.'); end if;
      if p_subtotal_cents < d.min_subtotal_cents then return jsonb_build_object('ok', false, 'message', 'That code needs an order of ' || app.money(d.min_subtotal_cents) || ' or more.'); end if;
      if nullif(btrim(coalesce(p_email, '')), '') is not null and exists (select 1 from zil.orders o join zil.customers cc on cc.id = o.customer_id
          where o.promo_code = d.code and app.email_person(cc.email) = app.email_person(p_email) and (o.status not in ('new', 'cancelled') or o.paid_cents > 0)) then
        return jsonb_build_object('ok', false, 'message', 'You used that code on an earlier order. It works once for each person.');
      end if;
      return jsonb_build_object('ok', true, 'code', d.code, 'discount_cents', round(p_subtotal_cents * d.percent / 100.0)::bigint);
    end if;
  end;
  if upper(trim(p_code)) ~ '^ZF$n$);

-- when one order is paid, only the same person's other unpaid orders lose a shared code; another spelling of the address is the same person
select pg_temp.patch_fn('app.order_drop_discount(text,uuid,uuid)'::regprocedure, $o$or customer_id = p_customer)$o$, $n$or customer_id in (select y.id from zil.customers x join zil.customers y on app.email_person(y.email) = app.email_person(x.email) where x.id = p_customer))$n$);
select pg_temp.patch_fn('app.order_settled(uuid,bigint,text,text,text,uuid)'::regprocedure, $o$case when o.promo_code like 'ZF%' then o.customer_id end$o$, $n$case when app.promo_shared(o.promo_code) then o.customer_id end$n$);
select pg_temp.patch_fn('app.order_payment(jsonb,uuid)'::regprocedure, $o$case when o.promo_code like 'ZF%' then o.customer_id end$o$, $n$case when app.promo_shared(o.promo_code) then o.customer_id end$n$);

create function app.promos_admin() returns jsonb
language sql stable security definer set search_path = pg_catalog, pg_temp as $$
  select coalesce(jsonb_agg(jsonb_build_object('id', p.id, 'code', p.code, 'headline', p.headline, 'percent', p.percent, 'min_subtotal_cents', p.min_subtotal_cents, 'starts_on', p.starts_on, 'ends_on', p.ends_on,
      'state', case when app.promo_today() < p.starts_on then 'planned' when app.promo_today() > p.ends_on then 'ended' else 'on' end,
      'orders', u.n, 'sales_cents', u.sales, 'given_cents', u.given) order by p.starts_on desc, p.created_at desc), '[]'::jsonb)
    from zil.promos p cross join lateral (select count(*) n, coalesce(sum(o.total_cents), 0) sales, coalesce(sum(o.discount_cents), 0) given from zil.orders o where o.promo_code = p.code and o.status not in ('new', 'cancelled', 'refunded')) u $$;

create function app.promo_save(p jsonb, p_staff uuid) returns jsonb
language plpgsql security definer set search_path = pg_catalog, pg_temp as $$
declare d zil.promos; v_code text := upper(regexp_replace(coalesce(p ->> 'code', ''), '\s+', '', 'g')); v_pct text := btrim(coalesce(p ->> 'percent', '')); v_min text := replace(btrim(coalesce(p ->> 'min_order', '')), ',', '');
  v_from text := coalesce(p ->> 'starts_on', ''); v_to text := coalesce(p ->> 'ends_on', '');
begin
  if p ->> 'what' = 'end' then
    if coalesce(p ->> 'id', '') !~ '^[0-9a-f-]{36}$' then raise exception 'That promo does not exist.' using errcode = '22023'; end if;
    select * into d from zil.promos where id = (p ->> 'id')::uuid for update;
    if not found or d.ends_on < app.promo_today() then raise exception 'That promo is over already.' using errcode = '22023'; end if;
    -- one that no order carries goes away, so its code is free again; else it ends with yesterday
    if d.starts_on >= app.promo_today() or not exists (select 1 from zil.orders where promo_code = d.code) then
      if exists (select 1 from zil.orders where promo_code = d.code) then update zil.promos set starts_on = app.promo_today() - 1, ends_on = app.promo_today() - 1 where id = d.id;
      else delete from zil.promos where id = d.id; end if;
    else update zil.promos set ends_on = app.promo_today() - 1 where id = d.id;
    end if;
    insert into app.audit_log (actor, action, subject, detail) values (p_staff::text, 'promo.end', d.code, jsonb_build_object('percent', d.percent));
    return jsonb_build_object('ok', true);
  end if;
  if v_code !~ '^[A-Z0-9]{4,16}$' then raise exception 'Write a code of 4 to 16 letters and numbers, like BOXING15.' using errcode = '22023'; end if;
  if v_code like 'ZF%' then raise exception 'Codes that start with ZF are friend codes. Choose another start.' using errcode = '22023'; end if;
  if length(btrim(coalesce(p ->> 'headline', ''))) not between 4 and 60 then raise exception 'Write what the site says, 4 to 60 characters, like Boxing Week.' using errcode = '22023'; end if;
  if v_pct !~ '^[0-9]{1,2}$' or v_pct::integer not between 5 and 25 then raise exception 'Give a whole percentage from 5 to 25.' using errcode = '22023'; end if;
  if v_min !~ '^([0-9]{1,5}([.][0-9]{1,2})?)?$' or coalesce(nullif(v_min, '')::numeric, 0) > 10000 then raise exception 'Give the smallest order in dollars, up to 10,000, or leave it empty.' using errcode = '22023'; end if;
  if v_from !~ '^\d{4}-\d{2}-\d{2}$' or v_to !~ '^\d{4}-\d{2}-\d{2}$' then raise exception 'Choose the first day and the last day.' using errcode = '22023'; end if;
  if v_to::date < v_from::date then raise exception 'The last day comes before the first day.' using errcode = '22023'; end if;
  if v_to::date < app.promo_today() then raise exception 'The last day is in the past.' using errcode = '22023'; end if;
  if v_to::date > v_from::date + 60 then raise exception 'A promo runs for 60 days at most.' using errcode = '22023'; end if;
  if exists (select 1 from zil.promos where code = v_code) or exists (select 1 from zil.promo_codes where code = v_code) then raise exception 'That code was used before. Choose another one.' using errcode = '22023'; end if;
  insert into zil.promos (code, headline, percent, min_subtotal_cents, starts_on, ends_on, created_by)
  values (v_code, btrim(p ->> 'headline'), v_pct::integer, round(coalesce(nullif(v_min, '')::numeric, 0) * 100)::bigint, v_from::date, v_to::date, p_staff) returning * into d;
  insert into app.audit_log (actor, action, subject, detail) values (p_staff::text, 'promo.save', d.code, jsonb_build_object('percent', d.percent, 'starts_on', d.starts_on, 'ends_on', d.ends_on));
  return jsonb_build_object('ok', true, 'id', d.id);
exception when datetime_field_overflow or invalid_datetime_format then raise exception 'Choose the first day and the last day.' using errcode = '22023';
end $$;

select pg_temp.patch_fn('app.door(uuid,text,text,text,jsonb)'::regprocedure, $o$    when 'admin_read:rewards' then$o$, $n$    when 'admin_read:promos' then return app.promos_admin();
    when 'admin_do:promo_save' then return app.promo_save(p, p_staff);
    when 'admin_read:rewards' then$n$);

do $$
declare f text;
begin
  foreach f in array array['app.promo_today()', 'app.promo_shared(text)', 'app.promo_now()', 'app.promos_admin()', 'app.promo_save(jsonb,uuid)'] loop
    execute format('revoke all on function %s from public, anon, authenticated, service_role', f);
  end loop;
end $$;

update app.schema_marker set version = 133, applied_at = now();
