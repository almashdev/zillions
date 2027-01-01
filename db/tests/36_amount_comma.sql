-- An amount is read the same however it is typed (0222): a comma with one or two digits after it is a decimal comma.
select test.suite('typed amounts');
select test.eq('typed ' || coalesce(quote_literal(t), 'nothing'), app.amount_text(t), v) from (values
  ('12.50', '12.50'), ('12,50', '12.50'), ('12,5', '12.5'), (' 12,50 ', '12.50'), ('$12,50', '12.50'), ('1250', '1250'), ('1,250', '1250'), ('$1,250', '1250'),
  ('1,250.50', '1250.50'), ('1 250,50', '1250.50'), ('1,234,567.89', '1234567.89'), ('1.250,00', '1250.00'), (',50', '.50'), ('-5', '-5'), ('-12,50', '-12.50'), ('1,2,3', '12.3'), ('twelve', 'twelve'), ('', ''), (null, '')) x(t, v);
-- a new function that takes the commas out of a typed field by itself brings the fault back
select test.eq('every typed amount goes through app.amount_text', (select string_agg(p.oid::regprocedure::text, ', ') from pg_proc p join pg_namespace n on n.oid = p.pronamespace
  where n.nspname in ('app', 'zil') and p.prokind = 'f' and pg_get_functiondef(p.oid) ~ 'replace\([^;]{0,60}p ->> ''\w+''[^;]{0,24}\)+, '','', ''''\)'), null::text);
