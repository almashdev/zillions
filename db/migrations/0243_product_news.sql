-- 0243: "New products". The products that went live since the last email stand on one page; an Admin picks them, writes a
-- line, reads the email and presses Send. Then one batched email goes to every customer who agreed to news and offers,
-- a few a minute behind the emails about orders, never in the evening or at night, each with an unsubscribe link.
-- Nothing is sent without that press. A product is told once, or set aside.
create function pg_temp.patch_fn(p_sig regprocedure, p_old text, p_new text) returns void
language plpgsql as $$
declare d text := pg_get_functiondef(p_sig);
begin
  if position(p_old in d) = 0 then raise exception 'the text to change was not found in %: %', p_sig, left(p_old, 120); end if;
  execute replace(d, p_old, p_new);
end $$;

create table zil.product_news_run (
  id uuid primary key default gen_random_uuid(),
  intro text check (char_length(intro) <= 400),
  product_ids uuid[] not null check (cardinality(product_ids) between 1 and 12),
  staff_id uuid not null references app.staff(id),
  created_at timestamptz not null default now()
);
create index product_news_run_staff_idx on zil.product_news_run (staff_id);
create table zil.product_news (
  product_id uuid primary key references zil.products(id) on delete cascade,
  run_id uuid references zil.product_news_run(id) on delete set null,   -- null: set aside, or live before this page
  at timestamptz not null default now()
);
create index product_news_run_idx on zil.product_news (run_id);
create table zil.product_news_send (
  run_id uuid not null references zil.product_news_run(id) on delete cascade,
  email text not null, first_name text,
  status text not null default 'waiting' check (status in ('waiting', 'queued', 'skipped')),
  at timestamptz not null default now(),
  primary key (run_id, email)
);
create index product_news_send_waiting on zil.product_news_send (run_id) where status = 'waiting';
alter table zil.product_news_run enable row level security; alter table zil.product_news enable row level security; alter table zil.product_news_send enable row level security;
revoke all on zil.product_news_run, zil.product_news, zil.product_news_send from public, anon, authenticated, service_role;
-- what the catalogue shows today is not news
insert into zil.product_news (product_id) select id from zil.products where is_active;

/* Live, complete and public, and not told yet. Our own picks are the same products under a second name. */
create function app.product_news_ready() returns setof zil.products
language sql stable security definer set search_path to 'pg_catalog', 'pg_temp' as $$
  select p.* from zil.products p
   where p.is_active and not p.our_pick and p.base_price > 0 and cardinality(p.available_methods) > 0
     and jsonb_path_exists(app.photo_paths(p.slug, p.variants), '$[*].images[0]')
     and not exists (select 1 from zil.product_news n where n.product_id = p.id)
   order by p.created_at desc, p.name $$;

/* A product as the email and the page show it. */
create function app.product_news_json(p zil.products) returns jsonb
language sql stable set search_path to '' as $$
  select jsonb_build_object('id', p.id, 'slug', p.slug, 'name', p.name, 'brand', p.brand, 'methods', to_jsonb(p.available_methods), 'colours', jsonb_array_length(p.variants),
    'photo', jsonb_path_query_first(app.photo_paths(p.slug, p.variants), '$[*].images[0]')) $$;

/* Who may hear it: the people of a greeting (agreed to news and offers, no stop, no open problem with us). */
create function app.product_news_people() returns table(email text, first_name text)
language sql stable security definer set search_path to 'pg_catalog', 'pg_temp' as $$
  select lower(btrim(p.email)), left(split_part(btrim(coalesce(p.name, '')), ' ', 1), 60) from app.greeting_people() p where not app.person_only(p.email) $$;

create function app.product_news_view() returns jsonb
language sql stable security definer set search_path to 'pg_catalog', 'pg_temp' as $$
  select jsonb_build_object('ready', (select coalesce(jsonb_agg(app.product_news_json(x)), '[]') from (select * from app.product_news_ready() limit 60) x),
    'ready_all', (select count(*) from app.product_news_ready()),
    'people', (select count(*) from app.product_news_people()), 'address_ok', app.greeting_address_ok(), 'stops_ok', app.text_stops_known(),
    'runs', (select coalesce(jsonb_agg(jsonb_build_object('id', r.id, 'at', r.created_at, 'by', s.name, 'products', cardinality(r.product_ids),
               'people', (select count(*) from zil.product_news_send w where w.run_id = r.id and w.status <> 'skipped'), 'waiting', (select count(*) from zil.product_news_send w where w.run_id = r.id and w.status = 'waiting')) order by r.created_at desc), '[]')
             from (select * from zil.product_news_run order by created_at desc limit 5) r join app.staff s on s.id = r.staff_id)) $$;

/* do: send (the email goes out in batches from now on) or skip (these are not worth an email). ids: the chosen products. */
create function app.product_news_do(p jsonb, p_staff uuid) returns jsonb
language plpgsql security definer set search_path to 'pg_catalog', 'pg_temp' as $$
declare v_ids uuid[]; v_run uuid; n integer; v_intro text := nullif(btrim(coalesce(p ->> 'intro', '')), '');
begin
  perform pg_advisory_xact_lock(hashtext('app.product_news'));
  select array_agg(r.id) into v_ids from app.product_news_ready() r where r.id::text = any (string_to_array(coalesce(p ->> 'ids', ''), ','));
  if v_ids is null then raise exception 'Choose at least one product. One that was told already is not on the list any more.' using errcode = '22023'; end if;
  if p ->> 'do' = 'skip' then
    insert into zil.product_news (product_id) select unnest(v_ids);
  elsif p ->> 'do' = 'send' then
    if cardinality(v_ids) > 12 then raise exception 'Choose at most 12 products for one email.' using errcode = '22023'; end if;
    if char_length(v_intro) > 400 then raise exception 'Keep your own words under 400 characters.' using errcode = '22023'; end if;
    if exists (select 1 from zil.product_news_send where status = 'waiting') then raise exception 'The last email is still going out. Send this one when it is done.' using errcode = '22023'; end if;
    if not app.greeting_address_ok() then raise exception 'The email needs a full mailing address, with its postal code. Add it to the email group in Settings.' using errcode = '22023'; end if;
    if not app.text_stops_known() then raise exception 'The list of people who texted STOP is not up to date yet. Try again in an hour.' using errcode = '22023'; end if;
    insert into zil.product_news_run (intro, product_ids, staff_id) values (v_intro, v_ids, p_staff) returning id into v_run;
    insert into zil.product_news_send (run_id, email, first_name) select v_run, x.email, x.first_name from app.product_news_people() x on conflict do nothing;
    get diagnostics n = row_count;
    if n = 0 then raise exception 'Nobody has agreed to news and offers yet, so there is nobody to send it to.' using errcode = '22023'; end if;
    insert into zil.product_news (product_id, run_id) select unnest(v_ids), v_run;
  else raise exception 'Choose what to do.' using errcode = '22023'; end if;
  insert into app.audit_log (actor, action, subject, detail) values (p_staff::text, 'product_news.' || (p ->> 'do'), coalesce(v_run::text, 'products'), jsonb_build_object('products', cardinality(v_ids), 'people', n));
  update app.todo set done_at = now() where source = 'product_news' and done_at is null;
  return jsonb_build_object('ok', true, 'message', case when v_run is null then 'Set aside. They are not announced.'
    else 'On its way to ' || n || case when n = 1 then ' person' else ' people' end || ', a few a minute, between 8 in the morning and 9 in the evening.' end);
end $$;

/* Every minute: the next people of an email a person sent off, as many as the day's sending limit leaves room for. Consent
   is read again for each one. */
create function app.product_news_job() returns integer
language plpgsql security definer set search_path to 'pg_catalog', 'pg_temp' as $$
declare w record; n integer := 0; v_room integer := app.greeting_room() - (select count(*) from zil.email_jobs where template = 'customer_new_products' and rendered_at is null and error is null)::integer; v_ok boolean; v_items jsonb;
begin
  if v_room <= 0 then return 0; end if;
  for w in select s.run_id, s.email, s.first_name, r.intro, r.product_ids from zil.product_news_send s join zil.product_news_run r on r.id = s.run_id
            where s.status = 'waiting' order by r.created_at, s.email limit v_room for update of s skip locked loop
    select jsonb_agg(app.product_news_json(p) order by array_position(w.product_ids, p.id)) into v_items from zil.products p where p.id = any (w.product_ids) and p.is_active;
    -- every product of it was taken down since: nobody gets an email about nothing
    v_ok := v_items is not null and app.greeting_may(w.email) and not app.person_only(w.email) and app.email_enqueue('customer_new_products', w.email,
      jsonb_build_object('first_name', w.first_name, 'intro', w.intro, 'products', v_items),
      'marketing', 'product_news:' || w.run_id || ':' || w.email) is not null;
    update zil.product_news_send set status = case when v_ok then 'queued' else 'skipped' end, at = now() where run_id = w.run_id and email = w.email;
    if v_ok then n := n + 1; end if;
  end loop;
  return n;
end $$;

/* Once a day: three or more products wait and the last email is two weeks old, so one To do asks the Admin to look. */
create function app.product_news_remind() returns integer
language plpgsql security definer set search_path to 'pg_catalog', 'pg_temp' as $$
declare n integer := (select count(*) from app.product_news_ready());
begin
  if n < 3 or exists (select 1 from app.todo where source = 'product_news' and (done_at is null or done_at > now() - interval '14 days')) or exists (select 1 from zil.product_news_run where created_at > now() - interval '14 days') then return 0; end if;
  insert into app.todo (title, detail, priority, source, kind, url) values (n || ' new products to tell customers about', 'Read the email, then send it or set them aside. Nothing goes out by itself.', 3, 'product_news', 'product_news', '/admin/promos?view=new');
  return 1;
end $$;
insert into app.todo_rule (src, role, admin_only) values ('product_news', 'admin', 'Only an Admin sends an email to every customer who agreed to news.');

select pg_temp.patch_fn('app.notify_class(text)'::regprocedure, $o$t in ('customer_game_code', 'holiday_greeting') then 'rewards'$o$, $n$t in ('customer_game_code', 'holiday_greeting', 'customer_new_products') then 'rewards'$n$);
select pg_temp.patch_fn('app.notify_allows(text, text, text)'::regprocedure, $o$'customer_rewards_tier_up', 'holiday_greeting')$o$, $n$'customer_rewards_tier_up', 'holiday_greeting', 'customer_new_products')$n$);
update zil.notify_topic set hint = replace(hint, 'your birthday and holiday greetings.', 'your birthday, holiday greetings and new products.') where audience = 'customer' and topic = 'rewards';
select pg_temp.patch_fn('app.customer_remove(jsonb, uuid)'::regprocedure, $o$  delete from zil.customer_sessions where customer_id = c.id;$o$, $n$  delete from zil.product_news_send where email = c.email;
  delete from zil.customer_sessions where customer_id = c.id;$n$);
select pg_temp.patch_fn('app.door(uuid, text, text, text, jsonb)'::regprocedure, $o$    when 'admin_do:customers_import' then$o$, $n$    when 'admin_read:product_news' then return app.product_news_view();
    when 'admin_do:product_news' then return app.product_news_do(p, p_staff);
    when 'admin_do:customers_import' then$n$);
revoke all on function app.product_news_ready(), app.product_news_json(zil.products), app.product_news_people(), app.product_news_view(), app.product_news_do(jsonb, uuid), app.product_news_job(), app.product_news_remind() from public, anon, authenticated, service_role;
grant execute on function app.product_news_job(), app.product_news_remind() to service_role;
update app.schema_marker set version = 243, applied_at = now();
