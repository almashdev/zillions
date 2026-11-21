select test.suite('27 security audit');
-- 20: look-alike addresses are one address or are refused
select test.eq('full-width letters fold to plain ones', app.email_norm('  Ｓam@Example.TEST '), 'sam@example.test');
select test.eq('a Cyrillic look-alike is refused', app.email_norm('s' || U&'\0430' || 'm@example.test'), '');
select test.eq('a 255 character address is refused', app.email_norm(repeat('a', 243) || '@example.test'), '');
do $$
declare a uuid; b uuid;
begin
  a := app.customer_upsert('audit.sam@example.test', 'Sam Audit');
  b := app.customer_upsert(U&'\FF21' || 'udit.sam@example.test', 'Sam Audit');
  perform test.eq('the look-alike is the same account, not a second one', a, b);
  perform test.throws('a confusable address cannot make an account', format('select app.customer_upsert(%L, ''X'')', 'audit.s' || U&'\0430' || 'm@example.test'), 'valid email');
  perform test.eq('a sign-in link for a confusable address is not made', app.signin_request('audit.s' || U&'\0430' || 'm@example.test', repeat('a', 64)) ->> 'ok', 'false');
  perform test.throws('a direct write of a confusable address is refused', format('insert into zil.customers (email) values (%L)', 'audit.s' || U&'\0430' || 'm2@example.test'), 'valid email');
  insert into zil.customers (email) values ('  Audit.Trim@Example.TEST');
  perform test.ok('a direct write is stored normalised', exists (select 1 from zil.customers where email = 'audit.trim@example.test'));
  perform test.eq('a lead with a confusable address asks for a valid one', app.lead_create(jsonb_build_object('kind', 'contact', 'name', 'A B', 'email', 's' || U&'\0430' || 'm@example.test', 'message', 'Hello there')) ->> 'ok', 'false');
end $$;
-- 6: a break-glass code works once
insert into app.local_admin (id, enabled) values (true, false) on conflict (id) do nothing;
update app.local_admin set last_totp_step = null where id;
select test.ok('a code is accepted at its step', app.local_admin_step(59000001));
select test.ok('the same step again is refused (replay)', not app.local_admin_step(59000001));
select test.ok('an older step is refused', not app.local_admin_step(59000000));
select test.ok('a newer step is accepted', app.local_admin_step(59000002));
-- 12: no view can read past row security; every definer function is pinned and closed (also 02_security)
select test.eq('views without security_invoker', (select count(*) from pg_class c join pg_namespace n on n.oid = c.relnamespace where c.relkind in ('v', 'm') and n.nspname in ('app', 'zil', 'public')
  and not coalesce(c.reloptions @> array['security_invoker=true'], false)), 0::bigint);
select test.eq('definer functions a browser role may call', (select count(*) from pg_proc p join pg_namespace n on n.oid = p.pronamespace where n.nspname in ('app', 'zil') and p.prosecdef
  and (has_function_privilege('anon', p.oid, 'execute') or has_function_privilege('authenticated', p.oid, 'execute'))), 0::bigint);
-- 13: tokens and codes made in the database come from the cryptographic generator
select test.eq('functions that make a token or code with random()', (select count(*) from pg_proc p join pg_namespace n on n.oid = p.pronamespace where n.nspname = 'app'
  and p.prosrc ~* '\mrandom\(\)' and p.prosrc ~* '(token|code|secret|key)' and p.proname !~ '^game_'), 0::bigint);
-- 15: no cipher in CBC mode anywhere in the database code
select test.eq('functions using a CBC cipher', (select count(*) from pg_proc p join pg_namespace n on n.oid = p.pronamespace where n.nspname = 'app' and p.prosrc ~* '(encrypt|decrypt)\s*\(' and p.prosrc ~* 'cbc'), 0::bigint);
-- 2: identifiers have length limits (the notification key, the listing code, settings keys)
select test.throws('an overlong notification key is refused', format('insert into zil.notify_profile (who) values (%L)', 'customer:' || repeat('a', 400)), 'check');
-- 12 (full pass): definer functions in every schema we own, and no role that could plant an object on their path
select test.eq('security definer functions without a fixed search_path in any schema',
  (select count(*) from pg_proc p join pg_namespace n on n.oid = p.pronamespace
    where n.nspname not in ('pg_catalog', 'information_schema', 'test') and p.prosecdef
      and not exists (select 1 from unnest(coalesce(p.proconfig, '{}')) c where c like 'search_path=%')), 0::bigint);
select test.eq('functions in zil executable by anon or authenticated',
  (select count(*) from pg_proc p where p.pronamespace = 'zil'::regnamespace and (has_function_privilege('anon', p.oid, 'execute') or has_function_privilege('authenticated', p.oid, 'execute'))), 0::bigint);
select test.eq('roles that may create objects in app, zil or public (definer functions name app on their path)',
  (select count(*) from pg_namespace n, unnest(array['anon', 'authenticated', 'service_role', 'zil_app']) r
    where n.nspname in ('app', 'zil', 'public') and has_schema_privilege(r, n.oid, 'create')), 0::bigint);
