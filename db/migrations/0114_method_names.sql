-- 0114 The print method in emails, proofs, print shop agreements and jobs reads as its name (screen printing, embroidery, DTF transfers,
-- DTG), never as its code. The customer's own profile also carries where the last paid order went, so a signed-in
-- checkout opens filled in. Only a paid one: anyone can start an order with somebody else's email address.

create function pg_temp.patch_fn(p_sig regprocedure, p_old text, p_new text) returns void language plpgsql as $$
declare d text := pg_get_functiondef(p_sig);
begin
  if position(p_old in d) = 0 then raise exception 'the text to change was not found in %: %', p_sig, left(p_old, 120); end if;
  execute replace(d, p_old, p_new);
end $$;

-- The same names as src/features/shop/labels.ts METHOD, written for the middle of a sentence.
create function app.method_name(p text) returns text language sql immutable set search_path = pg_catalog, pg_temp as $$
  select case p when 'screen_print' then 'screen printing' when 'dtf' then 'DTF transfers' when 'dtg' then 'DTG' else replace(p, '_', ' ') end $$;
revoke all on function app.method_name(text) from public, anon, authenticated;
grant execute on function app.method_name(text) to service_role;

select pg_temp.patch_fn('app.order_email_vars(zil.orders)'::regprocedure, $o$replace(i.print_method, '_', ' ')$o$, 'app.method_name(i.print_method)');
select pg_temp.patch_fn('app.quote_email_vars(zil.quotes)'::regprocedure, $o$replace(x ->> 'print_method', '_', ' ')$o$, $n$app.method_name(x ->> 'print_method')$n$);
select pg_temp.patch_fn('app.job_route(uuid,uuid,text,uuid,uuid)'::regprocedure, $o$replace(i.print_method, '_', ' ')$o$, 'app.method_name(i.print_method)');
select pg_temp.patch_fn('app.lead_create(jsonb)'::regprocedure, $o$replace(p #>> '{detail,method}', '_', ' ')$o$, $n$app.method_name(p #>> '{detail,method}')$n$);
select pg_temp.patch_fn('app.proof_fields(zil.order_proofs)'::regprocedure, $o$replace(i.print_method, '_', ' ')$o$, 'app.method_name(i.print_method)');
select pg_temp.patch_fn('app.job_item_text(zil.order_items)'::regprocedure, $o$replace(i.print_method, '_', ' ')$o$, 'app.method_name(i.print_method)');
select pg_temp.patch_fn('app.shop_agreement_fields(uuid)'::regprocedure, $o$replace(r.method, '_', ' ')$o$, 'app.method_name(r.method)');

create or replace function app.customer_profile(p_customer uuid) returns jsonb
language sql stable security definer set search_path = pg_catalog, pg_temp as $$
  select jsonb_build_object('email', c.email, 'name', c.name, 'phone', c.phone, 'deletion_requested_at', c.deletion_requested_at,
    'address', (select o.shipping_address from zil.orders o where o.customer_id = c.id and o.paid_cents > 0 order by o.created_at desc, o.id desc limit 1))
  from zil.customers c where c.id = p_customer and c.deleted_at is null $$;
update app.schema_marker set version = 114, applied_at = now();
