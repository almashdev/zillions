select test.suite('02 security');
-- No function in app is executable by a browser role; the pinned callable list is empty in R1.
select test.eq('functions executable by anon, authenticated or public',
  (select count(*) from pg_proc p join pg_namespace n on n.oid = p.pronamespace
    where n.nspname = 'app' and (has_function_privilege('anon', p.oid, 'execute') or has_function_privilege('authenticated', p.oid, 'execute'))), 0::bigint);
select test.eq('security definer functions without a fixed search_path',
  (select count(*) from pg_proc p join pg_namespace n on n.oid = p.pronamespace where n.nspname = 'app' and p.prosecdef and not exists (select 1 from unnest(coalesce(p.proconfig, '{}')) c where c like 'search_path=%')), 0::bigint);
select test.ok('the server role may call the door', has_function_privilege('service_role', 'app.door(uuid, text, text, text, jsonb)', 'execute'));
-- Every foreign key column set has an index that starts with it.
select test.eq('foreign keys without an index',
  (select count(*) from pg_constraint c join pg_namespace n on n.oid = c.connamespace
    where c.contype = 'f' and n.nspname in ('app', 'zil')
      and not exists (select 1 from pg_index i where i.indrelid = c.conrelid and (i.indkey::smallint[])[0:cardinality(c.conkey) - 1] @> c.conkey)), 0::bigint);
select test.eq('schema marker equals the newest migration', (select version from app.schema_marker), (select max(number) from app.schema_migrations));
select test.throws('the audit log refuses truncate', 'truncate app.audit_log', 'cannot be changed');
select test.ok('the audit trigger function is closed to browser roles', not has_function_privilege('anon', 'app.audit_log_no_change()', 'execute'));
