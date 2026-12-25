select test.suite('99 uploads sent in the background');
\set key 0f8fad5b-d9cb-469f-a165-70867728950e
select test.eq('the first try stores', app.upload_claim('cust-a', 'claim-photo', :'key') ->> 'state', 'new');
select test.eq('a second try at the same time waits', app.upload_claim('cust-a', 'claim-photo', :'key') ->> 'state', 'busy');
select test.eq('nothing is given out before it is stored', app.upload_answers('cust-a', 'claim-photo', array[:'key']::uuid[]), '[]'::jsonb);
select app.upload_done('cust-a', 'claim-photo', :'key', '{"key":"claims/one.jpg"}');
select test.eq('a retry gets the first answer', app.upload_claim('cust-a', 'claim-photo', :'key') -> 'answer' ->> 'key', 'claims/one.jpg');
select test.eq('its owner can use it in the report', app.upload_answers('cust-a', 'claim-photo', array[:'key']::uuid[]), '[{"key":"claims/one.jpg"}]'::jsonb);
select test.eq('another account gets nothing for the same key', app.upload_answers('cust-b', 'claim-photo', array[:'key']::uuid[]), '[]'::jsonb);
select test.eq('and another place gets nothing', app.upload_answers('cust-a', 'qc', array[:'key']::uuid[]), '[]'::jsonb);
select test.eq('another account that sends the same key starts its own', app.upload_claim('cust-b', 'claim-photo', :'key') ->> 'state', 'new');
-- photos of a report nobody sent leave after 8 days; one that a report holds stays
select test.eq('a new photo is left alone', jsonb_array_length(app.claim_photos_unused()), 0);
update app.upload_receipt set created_at = now() - interval '9 days' where place = 'claim-photo' and owner = 'cust-a';
select test.eq('an unused photo is named after 8 days', app.claim_photos_unused() -> 0 ->> 'key', 'claims/one.jpg');
select app.claim_photos_dropped(array[:'key']::uuid[]);
select test.eq('and its line is gone once the file is', jsonb_array_length(app.claim_photos_unused()), 0);
select test.eq('another account''s newer line stays', (select count(*) from app.upload_receipt where place = 'claim-photo' and owner = 'cust-b'), 1::bigint);
