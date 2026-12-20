-- REQ-035: the notification matrix. Every email template (emails/templates.ts, read here as it is in the repo) has a
-- recipient (app.notify_class: who gets it and the topic of their email choices) and leaves on a channel the outbox
-- sends, so a new event with no recipient or channel fails here. docs/notifications/registry.md is checked against the
-- same catalogue by almash-check-notification-registry (CI).
select test.suite('86 notification matrix');
\set cat `cat emails/templates.ts`
create temp table cat as
  select substring(c from '^([a-z][a-z0-9_]+): \{') as code, substring(c from '\mcategory: ''([a-z]+)''') as category
    from regexp_split_to_table(split_part(:'cat', 'export const TEMPLATES', 2), E'\n  (?=[a-z][a-z0-9_]+: \\{)') c
   where c ~ '^[a-z][a-z0-9_]+: \{';
select test.ok('the catalogue is read', (select count(*) from cat) > 100);
select test.eq('every email has a recipient and a topic', (select string_agg(code, ', ') from cat where (select topic from app.notify_class(cat.code)) is null or (select audience from app.notify_class(cat.code)) is null), null::text);
select test.eq('every email leaves on a channel the outbox sends', (select string_agg(code || ' (' || coalesce(category, 'none') || ')', ', ') from cat
  where category is null or position(quote_literal(category) in (select pg_get_constraintdef(oid) from pg_constraint where conrelid = 'zil.email_jobs'::regclass and pg_get_constraintdef(oid) like '%category%')) = 0), null::text);
select test.eq('staff emails are only staff mail', (select string_agg(code, ', ') from cat where ((select audience from app.notify_class(cat.code)) = 'staff') <> (category = 'staff')), null::text);
select test.eq('each code is listed once', (select (count(*) - count(distinct code))::int from cat), 0);
