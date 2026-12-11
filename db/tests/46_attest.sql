select test.suite('46 attest');
select test.eq('no key yet', app.attest_key_get('key-one-aaaa'), null::jsonb);
select app.attest_key_put('key-one-aaaa', repeat('P', 60), 0);
select test.eq('the key is kept', app.attest_key_get('key-one-aaaa') ->> 'counter', '0');
select app.attest_key_put('key-one-aaaa', repeat('Q', 60), 0);
select test.eq('a second registration keeps the first key', app.attest_key_get('key-one-aaaa') ->> 'public_key_pem', repeat('P', 60));
select app.attest_key_counter('key-one-aaaa', 3);
select test.eq('the counter rose', app.attest_key_get('key-one-aaaa') ->> 'counter', '3');
select test.throws('the same counter cannot pass twice', $$select app.attest_key_counter('key-one-aaaa', 3)$$, 'did not rise');
select test.throws('a lower counter cannot pass', $$select app.attest_key_counter('key-one-aaaa', 2)$$, 'did not rise');
select test.throws('an unknown key cannot advance', $$select app.attest_key_counter('key-none-aaaa', 1)$$, 'did not rise');

select test.eq('a challenge is new the first time', app.attest_first_use('challenge-id-1'), true);
select test.eq('and used the second', app.attest_first_use('challenge-id-1'), false);
insert into zil.attest_seen (id, seen_at) values ('challenge-old-1', now() - interval '2 hours');
select app.attest_first_use('challenge-id-2');
select test.eq('old challenge ids are cleared', (select count(*) from zil.attest_seen where id = 'challenge-old-1'), 0::bigint);

select app.attest_count('ios', 'ok');
select app.attest_count('ios', 'ok');
select app.attest_count('none', 'missing');
select test.eq('verdicts are counted by day, platform and outcome', (select n from zil.attest_verdict where platform = 'ios' and outcome = 'ok'), 2);
select test.throws('a bad platform is refused', $$select app.attest_count('web', 'ok')$$, 'check constraint');

select test.eq('the default mode is log', app.setting('attest') ->> 'mode', 'log');
select test.ok('the setting is private', not (select public from zil.settings where key = 'attest'));
select test.ok('only the server may call them', not has_function_privilege('anon', 'app.attest_first_use(text)', 'execute') and not has_function_privilege('authenticated', 'app.attest_key_get(text)', 'execute') and has_function_privilege('service_role', 'app.attest_count(text, text)', 'execute'));
select test.ok('no table is reachable by a browser role', not has_table_privilege('anon', 'zil.attest_key', 'select') and not has_table_privilege('authenticated', 'zil.attest_seen', 'select'));
