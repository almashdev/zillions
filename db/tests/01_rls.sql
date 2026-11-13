select test.suite('01 rls');
-- Every table in app and zil has row level security on and nothing granted to browser roles.
select test.eq('tables without row level security', (select count(*) from pg_class c join pg_namespace n on n.oid = c.relnamespace where n.nspname in ('app', 'zil') and c.relkind = 'r' and not c.relrowsecurity), 0::bigint);
select test.eq('table grants to anon, authenticated or public',
  (select count(*) from information_schema.role_table_grants where table_schema in ('app', 'zil') and grantee in ('anon', 'authenticated', 'PUBLIC')), 0::bigint);
select test.eq('table grants to service_role (the site reaches tables only through functions)',
  (select count(*) from information_schema.role_table_grants where table_schema in ('app', 'zil') and grantee = 'service_role'), 0::bigint);
select test.eq('policies for anon or public', (select count(*) from pg_policies where schemaname in ('app', 'zil') and (roles && array['anon', 'public']::name[])), 0::bigint);
select test.ok('the audit log refuses changes', (select count(*) from pg_trigger where tgrelid = 'app.audit_log'::regclass and not tgisinternal) >= 1);
