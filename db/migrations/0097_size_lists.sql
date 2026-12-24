-- 0097: a team fills in its own sizes. The organizer of an order makes a list from a cart line or a line of a quote and shares
-- one link; each person types a name and a size. The organizer sees the count, then puts the sizes in the cart, or on the
-- quote (and on its order while nothing is made yet). A person's own entry can be changed only from the browser that made it (only a
-- hash of its key is stored); names are shown to the organizer alone. Lists are deleted 180 days after the last change.
-- New tables: row-level security on, no policy, no grant.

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

create table zil.size_lists (
  id           uuid primary key default gen_random_uuid(),
  token        text not null unique default encode(public.gen_random_bytes(12), 'hex'),
  manage_token text not null unique default encode(public.gen_random_bytes(24), 'hex'),
  tenant_id    uuid not null references zil.tenants (id) on delete cascade,
  title        text not null check (char_length(title) between 1 and 200),
  color        text not null default '' check (char_length(color) <= 60),
  sizes        text[] not null check (cardinality(sizes) between 1 and 24),
  cart_line    jsonb check (cart_line is null or pg_column_size(cart_line) < 20000),
  quote_id     uuid references zil.quotes (id) on delete cascade,
  line_no      integer,
  target       integer check (target > 0),
  closes_on    date,
  status       text not null default 'open' check (status in ('open', 'closed')),
  used_at      timestamptz,
  used_sizes   jsonb,
  created_at   timestamptz not null default now(),
  updated_at   timestamptz not null default now(),
  unique (quote_id, line_no),
  check ((quote_id is null) = (line_no is null))
);
create index size_lists_tenant on zil.size_lists (tenant_id);
create table zil.size_answers (
  id         uuid primary key default gen_random_uuid(),
  list_id    uuid not null references zil.size_lists (id) on delete cascade,
  name       text not null check (char_length(name) between 1 and 80),
  size       text not null,
  quantity   integer not null default 1 check (quantity between 1 and 50),
  edit_sha   text not null,
  created_at timestamptz not null default now(),
  unique (list_id, edit_sha)
);
alter table zil.size_lists enable row level security;
alter table zil.size_answers enable row level security;
revoke all on zil.size_lists, zil.size_answers from public, anon, authenticated, service_role;

create function app.size_list_counts(p_list uuid) returns jsonb
language sql stable security definer set search_path = pg_catalog, pg_temp as $$
  select coalesce(jsonb_object_agg(size, n), '{}'::jsonb) from (select size, sum(quantity)::integer n from zil.size_answers where list_id = p_list group by size) x $$;

create function app.size_list_open(l zil.size_lists) returns boolean
language sql stable security definer set search_path = pg_catalog, pg_temp as $$
  select l.status = 'open' and (l.closes_on is null or (now() at time zone 'America/Toronto')::date <= l.closes_on) $$;

create function app.size_list_make(p jsonb) returns jsonb
language plpgsql security definer set search_path = pg_catalog, pg_temp as $$
declare v_sizes text[]; q zil.quotes; v_line jsonb; l zil.size_lists; v_tenant uuid; v_close date := nullif(p ->> 'closes_on', '')::date;
begin
  select array_agg(s order by n) into v_sizes from (select s, min(n) n from jsonb_array_elements_text(case when jsonb_typeof(p -> 'sizes') = 'array' then p -> 'sizes' else '[]'::jsonb end) with ordinality t(s, n)
    where s ~ '^[A-Za-z0-9 ]{1,12}$' group by s) x;
  if v_close is not null and v_close < (now() at time zone 'America/Toronto')::date then raise exception 'Choose a last day that is today or later.' using errcode = '22023'; end if;
  if nullif(p ->> 'quote_token', '') is not null then
    select * into q from zil.quotes where token = p ->> 'quote_token' and status in ('sent', 'approved');
    if not found then raise exception 'This quote is no longer open.' using errcode = '22023'; end if;
    v_line := q.lines -> (p ->> 'line_no')::integer;
    if v_line is null then raise exception 'That line is not on this quote.' using errcode = '22023'; end if;
    select * into l from zil.size_lists where quote_id = q.id and line_no = (p ->> 'line_no')::integer;
    if found then return jsonb_build_object('token', l.token, 'manage_token', l.manage_token); end if;
    insert into zil.size_lists (tenant_id, title, sizes, quote_id, line_no, target, closes_on)
    values (q.tenant_id, left(v_line ->> 'description', 200), coalesce(v_sizes, array['XS', 'S', 'M', 'L', 'XL', '2XL', '3XL', '4XL']), q.id, (p ->> 'line_no')::integer, (v_line ->> 'quantity')::integer, v_close) returning * into l;
  else
    if v_sizes is null then raise exception 'This product has no sizes to collect.' using errcode = '22023'; end if;
    select id into v_tenant from zil.tenants where is_active and (id::text = p ->> 'tenant_id' or (p ->> 'tenant_id' is null and is_zillions));
    insert into zil.size_lists (tenant_id, title, color, sizes, cart_line, closes_on)
    values (v_tenant, left(coalesce(nullif(trim(p ->> 'title'), ''), 'Team order'), 200), left(coalesce(p ->> 'color', ''), 60), v_sizes, p -> 'cart_line', v_close) returning * into l;
  end if;
  return jsonb_build_object('token', l.token, 'manage_token', l.manage_token);
end $$;

/** What a team member sees: the item, the sizes, and this browser's own entry. Never another person's name. */
create function app.size_list_view(p_token text, p_edit_sha text default null) returns jsonb
language sql stable security definer set search_path = pg_catalog, pg_temp as $$
  select jsonb_build_object('title', l.title, 'color', l.color, 'sizes', to_jsonb(l.sizes), 'open', app.size_list_open(l), 'closes_on', l.closes_on,
      'people', (select count(*) from zil.size_answers a where a.list_id = l.id),
      'mine', (select jsonb_build_object('name', a.name, 'size', a.size, 'quantity', a.quantity) from zil.size_answers a where a.list_id = l.id and a.edit_sha = p_edit_sha))
    from zil.size_lists l where l.token = p_token $$;

create function app.size_list_answer(p_token text, p_edit_sha text, p jsonb) returns jsonb
language plpgsql security definer set search_path = pg_catalog, pg_temp as $$
declare l zil.size_lists; v_name text := left(regexp_replace(trim(coalesce(p ->> 'name', '')), '\s+', ' ', 'g'), 80); v_n integer := coalesce((p ->> 'quantity')::integer, 1);
begin
  select * into l from zil.size_lists where token = p_token for update;
  if not found then raise exception 'This list could not be found. Ask for the link again.' using errcode = 'P0002'; end if;
  if not app.size_list_open(l) then raise exception 'This list is closed. Ask the person who sent it to you.' using errcode = '22023'; end if;
  if v_name = '' then raise exception 'Type your name.' using errcode = '22023'; end if;
  if not coalesce(p ->> 'size', '') = any (l.sizes) then raise exception 'Choose a size.' using errcode = '22023'; end if;
  if v_n not between 1 and 50 then raise exception 'Choose between 1 and 50 pieces.' using errcode = '22023'; end if;
  if coalesce(p_edit_sha, '') !~ '^[0-9a-f]{64}$' then raise exception 'Reload the page and try again.' using errcode = '22023'; end if;
  if not exists (select 1 from zil.size_answers where list_id = l.id and edit_sha = p_edit_sha) and (select count(*) from zil.size_answers where list_id = l.id) >= 2000 then
    raise exception 'This list is full.' using errcode = '22023'; end if;
  insert into zil.size_answers (list_id, name, size, quantity, edit_sha) values (l.id, v_name, p ->> 'size', v_n, p_edit_sha)
  on conflict (list_id, edit_sha) do update set name = excluded.name, size = excluded.size, quantity = excluded.quantity;
  update zil.size_lists set updated_at = now() where id = l.id;
  return app.size_list_view(p_token, p_edit_sha);
end $$;

/** What the organizer sees, by the private link. */
create function app.size_list_manage(p_manage text) returns jsonb
language sql stable security definer set search_path = pg_catalog, pg_temp as $$
  select jsonb_build_object('token', l.token, 'title', l.title, 'color', l.color, 'sizes', to_jsonb(l.sizes), 'status', l.status, 'open', app.size_list_open(l), 'closes_on', l.closes_on, 'target', l.target,
      'cart_line', l.cart_line, 'quote_token', (select q.token from zil.quotes q where q.id = l.quote_id), 'quote_number', (select q.number from zil.quotes q where q.id = l.quote_id),
      'used_at', l.used_at, 'used_sizes', l.used_sizes, 'counts', app.size_list_counts(l.id), 'pieces', (select coalesce(sum(a.quantity), 0) from zil.size_answers a where a.list_id = l.id),
      'answers', (select coalesce(jsonb_agg(jsonb_build_object('id', a.id, 'name', a.name, 'size', a.size, 'quantity', a.quantity, 'at', a.created_at) order by a.created_at desc, a.id), '[]'::jsonb) from zil.size_answers a where a.list_id = l.id))
    from zil.size_lists l where l.manage_token = p_manage and length(p_manage) = 48 $$;

create function app.size_list_do(p_manage text, p_do text, p jsonb default '{}'::jsonb) returns jsonb
language plpgsql security definer set search_path = pg_catalog, pg_temp as $$
declare l zil.size_lists; q zil.quotes; o zil.orders; v_item uuid; v_counts jsonb; v_total integer; v_text text;
begin
  select * into l from zil.size_lists where manage_token = p_manage and length(p_manage) = 48 for update;
  if not found then raise exception 'This list could not be found.' using errcode = 'P0002'; end if;
  if p_do = 'close' then update zil.size_lists set status = 'closed', updated_at = now() where id = l.id;
  elsif p_do = 'open' then update zil.size_lists set status = 'open', closes_on = case when closes_on < (now() at time zone 'America/Toronto')::date then null else closes_on end, updated_at = now() where id = l.id;
  elsif p_do = 'last_day' then
    if nullif(p ->> 'closes_on', '')::date < (now() at time zone 'America/Toronto')::date then raise exception 'Choose a last day that is today or later.' using errcode = '22023'; end if;
    update zil.size_lists set closes_on = nullif(p ->> 'closes_on', '')::date, updated_at = now() where id = l.id;
  elsif p_do = 'remove' then delete from zil.size_answers where list_id = l.id and id::text = p ->> 'id';
  elsif p_do = 'add' then
    if l.status <> 'open' then raise exception 'Open the list again to add a person.' using errcode = '22023'; end if;
    update zil.size_lists set closes_on = null where id = l.id and closes_on < (now() at time zone 'America/Toronto')::date;
    perform app.size_list_answer(l.token, app.sha256_hex(gen_random_uuid()::text), p);
  elsif p_do = 'use' then
    v_counts := app.size_list_counts(l.id);
    select coalesce(sum(value::integer), 0) into v_total from jsonb_each_text(v_counts);
    if v_total = 0 then raise exception 'Nobody has added a size yet.' using errcode = '22023'; end if;
    if l.quote_id is not null then
      select * into q from zil.quotes where id = l.quote_id;
      if v_total <> l.target then
        raise exception 'The quote is for % pieces and the list has %. Change the list, or reply to our email and we change the quote.', l.target, v_total using errcode = '22023'; end if;
      if q.order_id is not null then
        select * into o from zil.orders where id = q.order_id for update;
        if o.status not in ('new', 'paid') then raise exception 'This order is already being made. Write to us to change a size.' using errcode = '22023'; end if;
        if exists (select 1 from zil.fulfilment_jobs j where j.order_id = o.id and j.status <> 'cancelled') then
          raise exception 'A print shop already has this order. Write to us to change a size.' using errcode = '22023'; end if;
        select id into v_item from zil.order_items where order_id = o.id order by created_at, id offset l.line_no limit 1;
        update zil.order_items set sizes = v_counts where id = v_item;
      elsif q.status <> 'sent' or q.expires_at <= now() then raise exception 'This quote is no longer open.' using errcode = '22023';
      end if;
      select string_agg(s || ' x ' || (v_counts ->> s), ', ' order by n) into v_text from unnest(l.sizes) with ordinality t(s, n) where v_counts ? s;
      if o.id is not null then insert into zil.order_events (order_id, kind, note) values (o.id, 'sizes', left('Sizes from the team list for ' || l.title || ': ' || v_text, 2000)); end if;
      insert into zil.lead_notes (lead_id, note) select q.lead_id, left('Sizes from the team list, quote ' || q.number || ', ' || l.title || ': ' || v_text, 2000) where q.lead_id is not null;
      insert into app.alert (staff_id, code, tier, title, body, url, grp)
      select q.created_by, 'quote_sizes', 'normal', 'Sizes in for quote ' || q.number, left(l.title || ': ' || v_text, 300), case when o.id is not null then '/staff/orders/' || o.id else '/staff/quotes/' || q.id end, 'quotes' where q.created_by is not null;
      perform app.live_bump(array['quotes', 'orders', 'alerts']);
    end if;
    update zil.size_lists set status = 'closed', used_at = now(), used_sizes = v_counts, updated_at = now() where id = l.id;
  else raise exception 'That is not something this list can do.' using errcode = '22023';
  end if;
  return app.size_list_manage(p_manage);
end $$;

/** The lists of a quote, for its page: which line has one and how far it is. */
create function app.size_lists_of_quote(p_token text) returns jsonb
language sql stable security definer set search_path = pg_catalog, pg_temp as $$
  select coalesce(jsonb_agg(jsonb_build_object('line_no', l.line_no, 'manage_token', l.manage_token, 'pieces', (select coalesce(sum(a.quantity), 0) from zil.size_answers a where a.list_id = l.id), 'target', l.target, 'used_sizes', l.used_sizes) order by l.line_no), '[]'::jsonb)
    from zil.size_lists l join zil.quotes q on q.id = l.quote_id where q.token = p_token $$;

-- an approved quote carries the sizes its team already confirmed (counts always equal the quoted quantity, checked above)
create function app.size_list_sizes(p_quote uuid, p_line integer) returns jsonb
language sql stable security definer set search_path = pg_catalog, pg_temp as $$
  select coalesce((select used_sizes from zil.size_lists where quote_id = p_quote and line_no = p_line), '{}'::jsonb) $$;
select pg_temp.patch_fn('app.quote_approve(text,jsonb)'::regprocedure, $o$x ->> 'description', '', '{}'::jsonb,$o$, $n$x ->> 'description', '', app.size_list_sizes(q.id, (n - 1)::integer),$n$);

select pg_temp.patch_fn('app.daily_purge()'::regprocedure, $o$  perform app.usage_snapshot();$o$, $n$  delete from zil.size_lists where updated_at < now() - interval '180 days';
  perform app.usage_snapshot();$n$);

do $$
declare f text;
begin
  foreach f in array array['app.size_list_counts(uuid)', 'app.size_list_open(zil.size_lists)', 'app.size_list_make(jsonb)', 'app.size_list_view(text,text)', 'app.size_list_answer(text,text,jsonb)', 'app.size_list_manage(text)',
      'app.size_list_do(text,text,jsonb)', 'app.size_lists_of_quote(text)', 'app.size_list_sizes(uuid,integer)'] loop
    execute format('revoke all on function %s from public, anon, authenticated', f);
    execute format('grant execute on function %s to service_role', f);
  end loop;
end $$;

update app.schema_marker set version = 97, applied_at = now();
