-- 0112: the Live map (REQ-112). The kit tests every case (src/sql/tests/38_live_map.sql); these are the ones that touch this site.
select test.suite('live map');
select test.mk_staff('Lm Adm', 'admin') as adm \gset
select test.mk_staff('Lm Sal', 'sales') as sal \gset
select test.mk_staff('Lm Other', 'sales') as oth \gset
delete from app.visit_live;
create function pg_temp.map(p_who text) returns jsonb language sql as $$ select app.live_map(jsonb_build_object('by', p_who, 'aal', 'aal2')) $$;
create function pg_temp.seen(p_n text, p_event text, p_path text, p_more jsonb default '{}'::jsonb) returns boolean language sql as $$
  select app.visit_seen(jsonb_build_object('session', 'lm-session-' || p_n, 'visitor', 'lm-visitor-' || p_n, 'event', p_event, 'path', p_path) || p_more) $$;
create function pg_temp.pin(p_id text) returns jsonb language sql as $$ select x from jsonb_array_elements(app.live_map_data() -> 'pins') x where x ->> 'id' = p_id $$;

create temp table lm_all as select test.mk_staff('Lm ' || r, r)::text as id from unnest(array['admin', 'sales', 'support', 'production', 'finance']) r;
select test.eq('every staff role reads it, as it reads Visitors', (select bool_and(pg_temp.map(id) ? 'pins') from lm_all), true);
select test.throws('not before the second step', format($$select app.live_map(jsonb_build_object('by', %L::text, 'aal', 'aal1'))$$, :'adm'), 'second step');
update app.staff set suspended_at = now() where id = :'oth';
select test.throws('nor a suspended person', format('select pg_temp.map(%L)', :'oth'), 'access');
update app.staff set suspended_at = null where id = :'oth';
select test.eq('no browser role calls any of it', (select bool_or(has_function_privilege(x, f, 'execute')) from unnest(array['anon', 'authenticated']) x,
  unnest(array['app.visit_seen(jsonb)', 'app.live_map(jsonb)', 'app.live_map_data()', 'app.visit_live_purge()', 'app.live_map_pins(timestamptz)', 'app.live_map_now()']) f), false);
select test.eq('the site calls it', (select bool_and(has_function_privilege('service_role', f, 'execute')) from unnest(array['app.visit_seen(jsonb)', 'app.live_map(jsonb)', 'app.live_map_data()', 'app.visit_live_purge()']) f), true);

-- 0149: the small read every few seconds
create function pg_temp.now(p_who text) returns jsonb language sql as $$ select app.live_map(jsonb_build_object('by', p_who, 'aal', 'aal2', 'part', 'now')) $$;
select test.eq('every staff role reads who is on the site now', (select bool_and(pg_temp.now(id) ? 'now' and not pg_temp.now(id) ? 'pins') from lm_all), true);
select test.throws('and nobody before the second step', format($$select app.live_map(jsonb_build_object('by', %L::text, 'aal', 'aal1', 'part', 'now'))$$, :'adm'), 'second step');
select pg_temp.seen('now', 'page', '/catalog', '{}');
select test.eq('a visitor stands on the page they are on', (select x ->> 'path' from jsonb_array_elements(pg_temp.now(:'adm') -> 'now') x limit 1), '/catalog');
select pg_temp.seen('now', 'page', '/cart', '{}');
select test.eq('and moves with them', (select x ->> 'path' from jsonb_array_elements(pg_temp.now(:'adm') -> 'now') x limit 1), '/cart');
select pg_temp.now(:'adm') ->> 'mark' as mark \gset
delete from app.visit_live;

-- a lead stands on its visit and says what was asked for; no name leaves the database
select pg_temp.seen('one', 'page', '/quote?email=x', '{"lat": "43.70011", "lng": "-79.41637", "city": "Toronto", "region": "ON", "country": "CA", "device": "phone"}');
insert into app.lead (id, kind, name, email, visitor, owner_id) values ('00000000-0000-4000-8000-000000104001', 'quote', 'Ann Person', 'ann.person@example.test', 'lm-visitor-one', :'sal');
select test.eq('a lead takes the place of its visit', (select concat_ws(' ', p ->> 'title', p ->> 'city', p ->> 'lat', p ->> 'live', p ->> 'path', p ->> 'href') from pg_temp.pin('lead:00000000-0000-4000-8000-000000104001') p), 'Quote request Toronto 43.70 true /quote /staff/leads/00000000-0000-4000-8000-000000104001');
select test.eq('and no name, email or visitor key is in the answer', app.live_map_data()::text ~* 'ann person|example\.test|lm-visitor|lm-session', false);
select test.eq('a new lead moves the mark, so the page reads everything', pg_temp.now(:'adm') ->> 'mark' is distinct from :'mark', true);
select test.eq('no link, name or visitor key is in the small answer', pg_temp.now(:'oth')::text ~* 'href|ann person|example\.test|lm-visitor|lm-session', false);
create function pg_temp.link(p_who text) returns text language sql as $$ select coalesce(x ->> 'href', 'none') from jsonb_array_elements(pg_temp.map(p_who) -> 'pins') x where x ->> 'id' = 'lead:00000000-0000-4000-8000-000000104001' $$;
select test.eq('Sales gets the link to their own lead, another salesperson the pin without it', (pg_temp.link(:'sal') like '/staff/leads/%') || ' ' || pg_temp.link(:'oth'), 'true none');
select test.eq('every paid order of the week is a pin, one that was never paid is not', (select count(*) from app.live_map_pins(now() - interval '6 days') where kind = 'order'),
  (select count(*) from zil.orders where paid_at >= now() - interval '6 days' and status <> 'cancelled'));
select pg_temp.seen('one', 'end', '/quote');
select test.eq('gone when the page closes', pg_temp.pin('lead:00000000-0000-4000-8000-000000104001') ->> 'live', 'false');
update app.visit_live set last_seen = now() - interval '9 days', first_seen = now() - interval '9 days' where visitor = 'lm-visitor-one';
select test.eq('deleted after 8 days', app.visit_live_purge(), 1);
delete from app.lead where id = '00000000-0000-4000-8000-000000104001';
