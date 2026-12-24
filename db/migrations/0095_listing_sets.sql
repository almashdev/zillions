-- 0095 Listing sets (REQ-024): for an area and a marketplace, one listing per service (screen printing, embroidery, DTF, DTG), for finding
-- print shops and for finding customers, each with its own tracked link. The words say only what the site does. Test: db/tests/94_listing_sets.sql.
create function pg_temp.patch_fn(p_sig regprocedure, p_old text, p_new text) returns void language plpgsql as $$
declare d text := pg_get_functiondef(p_sig);
begin
  if position(p_old in d) = 0 then raise exception 'the text to change was not found in %: %', p_sig, left(p_old, 120); end if;
  execute replace(d, p_old, p_new);
end $$;

alter table zil.listings add column service text check (service in ('screen_print', 'embroidery', 'dtf', 'dtg'));

create function app.listing_words(p_kind text, p_service text, p_area text, p_link text) returns table (title text, body text) language sql immutable set search_path = pg_catalog, pg_temp as $$
  with w as (select case p_service when 'screen_print' then 'screen printing' when 'embroidery' then 'embroidery' when 'dtf' then 'DTF transfer printing' when 'dtg' then 'DTG printing' end as name,
    case p_service when 'screen_print' then 'Best for larger runs with a few flat colours: team shirts, event shirts, hoodies and totes.'
      when 'embroidery' then 'Best for caps, uniforms and jackets: a stitched logo that lasts.'
      when 'dtf' then 'Best for full colour artwork on most fabrics, in small or large runs.'
      when 'dtg' then 'Best for photos and detailed artwork on cotton shirts.' end as best)
  select left(case when p_kind = 'print_shop' then 'Wanted: ' || w.name || ' shops in ' || p_area else upper(left(w.name, 1)) || substr(w.name, 2) || ' in ' || p_area || ': custom shirts and merch' end, 120),
    case when p_kind = 'print_shop' then
      'Do you run ' || w.name || ' in ' || p_area || E'? Zillions sends paid print jobs to partner print shops.\n\nYou print and ship. We bring the order, the artwork and the blanks.\n\nWhat you get:\n- ' || upper(left(w.name, 1)) || substr(w.name, 2)
      || E' jobs matched to your shop\n- Your own price per piece and setup fee\n- A payout for each job after it ships\n- A free store page of your own on our platform\n\nApply here: ' || p_link
    else
      'Custom ' || w.name || ' for teams, events and businesses in ' || p_area || E'.\n\n' || w.best || E'\n\nHow it works:\n- Pick a product and add your logo\n- See the price before you order\n- Ordering many or not sure? Send a quote request and a person answers within one business day\n\nGet a price: ' || p_link end
  from w $$;

-- One listing without a service keeps its words, less two claims the site does not make.
select pg_temp.patch_fn('app.listing_act(jsonb,uuid)'::regprocedure, '- Bulk prices from 12 pieces\n- A quote the same business day', '- The price per piece drops as you order more\n- A person answers your quote request within one business day');
select pg_temp.patch_fn('app.listing_act(jsonb,uuid)'::regprocedure, 'select * into l from zil.listings where id = (p ->> ''id'')::uuid for update;', $q$if v_what = 'set' then
    if coalesce(v_kind, '') not in ('print_shop', 'customer') then raise exception 'Choose who the listings are for.' using errcode = '22023'; end if;
    if length(v_area) < 2 then raise exception 'Give the city or area.' using errcode = '22023'; end if;
    declare s text; n integer := 0; v_ch text := coalesce(nullif(p ->> 'channel', ''), 'other');
    begin
      foreach s in array array['screen_print', 'embroidery', 'dtf', 'dtg'] loop
        continue when exists (select 1 from zil.listings x where x.kind = v_kind and x.service = s and x.channel = v_ch and lower(x.area) = lower(v_area) and x.status <> 'ended');
        v_code := substr(encode(public.gen_random_bytes(8), 'hex'), 1, 8);
        v_link := v_origin || case v_kind when 'print_shop' then '/for-print-shops' else '/quote' end || '?utm_source=listing&utm_medium=' || v_ch || '&utm_campaign=' || v_code;
        insert into zil.listings (code, kind, channel, area, service, title, body, created_by) select v_code, v_kind, v_ch, v_area, s, w.title, w.body, p_staff from app.listing_words(v_kind, s, v_area, v_link) w;
        n := n + 1;
      end loop;
      if n = 0 then raise exception 'This set is already written for that area. It is in the list below.' using errcode = '22023'; end if;
      return jsonb_build_object('ok', true, 'message', n || case when n = 1 then ' listing' else ' listings' end || ' written, one for each service. Copy each one, post it, then mark it posted.');
    end;
  end if;
  select * into l from zil.listings where id = (p ->> 'id')::uuid for update;$q$);
select pg_temp.patch_fn('app.listings_view()'::regprocedure, '''area'', l.area,', '''area'', l.area, ''service'', l.service,');
-- The menu gives Listings and Content to Sales and Admin; the database let every role write listings and approve posts. Now it asks too.
create function app.sales_only(p_what text) returns void language plpgsql stable security definer set search_path = pg_catalog, pg_temp as $$
begin
  if not app.staff_role_in(array['admin', 'sales']) then raise exception '% for Sales and Admin.', p_what using errcode = '42501'; end if;
end $$;
select pg_temp.patch_fn('app.door(uuid,text,text,text,jsonb)'::regprocedure, 'when ''staff_read:listings'' then return', 'when ''staff_read:listings'' then perform app.sales_only(''Listings are''); return');
select pg_temp.patch_fn('app.door(uuid,text,text,text,jsonb)'::regprocedure, 'when ''staff_do:listing_act'' then return', 'when ''staff_do:listing_act'' then perform app.sales_only(''Listings are''); return');
select pg_temp.patch_fn('app.door(uuid,text,text,text,jsonb)'::regprocedure, 'when ''staff_read:social'' then return', 'when ''staff_read:social'' then perform app.sales_only(''The content calendar is''); return');
select pg_temp.patch_fn('app.door(uuid,text,text,text,jsonb)'::regprocedure, 'when ''staff_do:social_act'' then return', 'when ''staff_do:social_act'' then perform app.sales_only(''The content calendar is''); return');
revoke all on function app.sales_only(text), app.listing_words(text, text, text, text) from public, anon, authenticated, service_role;
update app.schema_marker set version = 95, applied_at = now();
