-- 0076: "What's new" marks. Each staff member has their own list; the release name is checked.
select test.suite('43 whats new');
do $t$
declare a uuid := test.id('staff:wn_a'); b uuid := test.id('staff:wn_b');
begin
  insert into app.staff (id, email, name, role) values (a, 'wn-a@example.test', 'Wen A', 'sales'), (b, 'wn-b@example.test', 'Wen B', 'sales');
  perform test.eq('a new person has seen nothing', app.staff_release_seen_list(a), '[]'::jsonb);
  perform app.staff_release_seen_mark(a, 'p2026-12-07'); perform app.staff_release_seen_mark(a, 'p2026-12-07');
  perform test.eq('marking twice keeps one mark', app.staff_release_seen_list(a), '["p2026-12-07"]'::jsonb);
  perform test.eq('another person is not marked', app.staff_release_seen_list(b), '[]'::jsonb);
  perform test.throws('a bad release name is refused', format($q$select app.staff_release_seen_mark(%L, 'No Good!')$q$, a), 'not valid');
  perform test.throws('an unknown person is refused', $q$select app.staff_release_seen_mark('00000000-0000-0000-0000-000000000009', 'p2026-12-07')$q$, 'do not have access');
  perform test.eq('a browser role cannot run the functions', has_function_privilege('anon', 'app.staff_release_seen_list(uuid)', 'execute') or has_function_privilege('authenticated', 'app.staff_release_seen_mark(uuid,text)', 'execute'), false);
  perform test.eq('the server role can', has_function_privilege('service_role', 'app.staff_release_seen_mark(uuid,text)', 'execute'), true);
  perform test.eq('no role reads the table', has_table_privilege('anon', 'app.staff_release_seen', 'select') or has_table_privilege('authenticated', 'app.staff_release_seen', 'select') or has_table_privilege('service_role', 'app.staff_release_seen', 'select'), false);
end $t$;
