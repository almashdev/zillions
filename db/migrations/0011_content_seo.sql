-- Blog posts served from this app (the existing site read them from another site's API), ship-to places and carrier
-- rates for the place pages, and the facts one place page reads in one call. New for Zillions.
create table zil.posts (
  slug         text primary key check (slug ~ '^[a-z0-9][a-z0-9-]{1,100}$'),
  title        text not null check (length(title) between 5 and 120),
  description  text not null check (length(description) between 20 and 200),
  body_md      text not null,
  cover_url    text,
  published_at timestamptz,
  updated_at   timestamptz not null default now()
);
create index posts_published on zil.posts (published_at desc) where published_at is not null;

-- Ship-to places. The launch set is Ontario municipalities; the shared place set replaces this seed when it is published.
create table zil.places (
  slug      text primary key check (slug ~ '^[a-z0-9][a-z0-9-]{1,60}$'),
  name      text not null,
  province  text not null references zil.tax_rules (province),
  kind      text not null default 'municipality',
  enabled   boolean not null default true
);
create index places_province on zil.places (province);

-- Carrier transit days and price by province and zone. Empty until real carrier rates are loaded: a place page is
-- indexable only when its delivery date comes from a row here (the quality gate, docs/handoff/SEO_PAGES.md section 3).
create table zil.carrier_rates (
  id        bigint generated always as identity primary key,
  province  text not null references zil.tax_rules (province),
  place_slug text references zil.places (slug) on delete cascade,
  carrier   text not null,
  days_min  integer not null check (days_min >= 0),
  days_max  integer not null check (days_max >= days_min),
  loaded_at timestamptz not null default now()
);
create index carrier_rates_province on zil.carrier_rates (province);
create index carrier_rates_place on zil.carrier_rates (place_slug);

do $$
declare t text;
begin
  foreach t in array array['posts', 'places', 'carrier_rates'] loop
    execute format('alter table zil.%I enable row level security', t);
    execute format('revoke all on zil.%I from public, anon, authenticated', t);
  end loop;
end $$;

insert into zil.places (slug, name, province)
select trim(both '-' from regexp_replace(lower(replace(n, '.', '')), '[^a-z0-9]+', '-', 'g')), n, 'ON' from unnest(array[
  'Toronto', 'Ottawa', 'Mississauga', 'Brampton', 'Hamilton', 'London', 'Markham', 'Vaughan', 'Kitchener', 'Windsor', 'Richmond Hill', 'Oakville', 'Burlington',
  'Greater Sudbury', 'Oshawa', 'Barrie', 'St. Catharines', 'Cambridge', 'Kingston', 'Guelph', 'Whitby', 'Thunder Bay', 'Waterloo', 'Brantford', 'Pickering',
  'Niagara Falls', 'Peterborough', 'Sault Ste. Marie', 'Sarnia', 'Ajax', 'Milton', 'Newmarket', 'Kawartha Lakes', 'Caledon', 'Chatham-Kent', 'Halton Hills', 'Aurora',
  'Welland', 'North Bay', 'Belleville', 'Cornwall', 'Whitchurch-Stouffville', 'Georgina', 'Quinte West', 'Timmins', 'Woodstock', 'St. Thomas', 'Innisfil', 'Stratford',
  'Orillia', 'Orangeville', 'Clarington', 'Bradford West Gwillimbury', 'Fort Erie', 'Leamington', 'Owen Sound', 'Brockville', 'Cobourg', 'Collingwood']) n;

create function app.posts_list() returns jsonb
language sql stable security definer set search_path = '' as $$
  select coalesce(jsonb_agg(jsonb_build_object('slug', slug, 'title', title, 'description', description, 'cover_url', cover_url, 'published_at', published_at, 'updated_at', updated_at) order by published_at desc), '[]'::jsonb)
  from zil.posts where published_at is not null and published_at <= now() $$;

create function app.post_get(p_slug text) returns jsonb
language sql stable security definer set search_path = '' as $$
  select to_jsonb(p) from zil.posts p where p.slug = p_slug and p.published_at is not null and p.published_at <= now() $$;

-- Import or update one post (the one-time import from the old feed, and later the staff editor).
create function app.post_upsert(p jsonb) returns void
language sql security definer set search_path = '' as $$
  insert into zil.posts (slug, title, description, body_md, cover_url, published_at)
  values (p ->> 'slug', p ->> 'title', p ->> 'description', p ->> 'body_md', p ->> 'cover_url', (p ->> 'published_at')::timestamptz)
  on conflict (slug) do update set title = excluded.title, description = excluded.description, body_md = excluded.body_md, cover_url = excluded.cover_url,
    published_at = excluded.published_at, updated_at = now() $$;

-- Everything a place page needs in one read: the place, the shipping price rule, the tax rate, real carrier days when
-- loaded, and how many paid orders shipped there in 12 months (shown from 3 up).
create function app.seo_place(p_slug text) returns jsonb
language sql stable security definer set search_path = '' as $$
  select jsonb_build_object('slug', pl.slug, 'name', pl.name, 'province', pl.province, 'province_name', t.name,
    'tax_rate_bps', t.gst_bps + t.hst_bps + case when t.collect_pst then t.pst_bps else 0 end,
    'carrier', (select jsonb_build_object('carrier', r.carrier, 'days_min', r.days_min, 'days_max', r.days_max) from zil.carrier_rates r
                where r.place_slug = pl.slug or (r.place_slug is null and r.province = pl.province) order by r.place_slug nulls last, r.days_max limit 1),
    'orders_12m', (select count(*) from zil.orders o where o.status in ('paid', 'in_production', 'shipped', 'delivered') and o.paid_at > now() - interval '12 months'
                   and lower(o.shipping_address ->> 'city') = lower(pl.name) and o.province = pl.province))
  from zil.places pl join zil.tax_rules t on t.province = pl.province where pl.slug = p_slug and pl.enabled $$;

create function app.seo_places() returns jsonb
language sql stable security definer set search_path = '' as $$
  select coalesce(jsonb_agg(jsonb_build_object('slug', pl.slug, 'name', pl.name, 'province', pl.province,
    'has_carrier', exists (select 1 from zil.carrier_rates r where r.place_slug = pl.slug or (r.place_slug is null and r.province = pl.province))) order by pl.name), '[]'::jsonb)
  from zil.places pl where pl.enabled $$;

update app.schema_marker set version = 11, applied_at = now();
