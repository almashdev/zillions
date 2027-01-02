-- the hub's admin bridge (0057): catalogue, door calls, approvals
select test.suite('29_hub_bridge');
insert into app.staff (id, email, name, role, owner) values (test.id('staff:hubowner'), 'hubowner@example.test', 'Hana Owner', 'admin', true) on conflict (id) do nothing;

select test.ok('the catalogue lists what the hub may call', jsonb_array_length(app.hub_catalog()) > 0);
select test.eq('no money, price, message or consent writes are on the list', (select count(*) from app.hub_door_allow
  where call like '%\_do' and name ~ '(refund|payout|payment|ledger|price|rate_set|promo|charge|commission|invoice|text_send|email_send|consent|unsubscribe|setting_set|staff_active|pay_)'), 0::bigint);
select test.eq('no bulk export read is on the list', (select count(*) from app.hub_door_allow where name ~ 'export'), 0::bigint);
select test.throws('a name off the list is refused', $$select app.hub_door(test.id('staff:hubowner'), 'admin_do', 'setting_set', '{}')$$, 'portal');
select test.throws('a stranger cannot call the door', $$select app.hub_door('00000000-0000-0000-0000-00000000dead', (select call from app.hub_door_allow where call like '%\_read' limit 1), (select name from app.hub_door_allow where call like '%\_read' limit 1), '{}')$$);

-- every read on the list answers the owner, or refuses in words (a detail read without an id); never a broken name
do $$
declare r record; v_state text; v_msg text; v_bad text := '';
begin
  for r in select call, name from app.hub_door_allow where call like '%\_read' order by name loop
    begin
      perform app.hub_door(test.id('staff:hubowner'), r.call, r.name, '{}');
    exception when others then
      get stacked diagnostics v_state = returned_sqlstate, v_msg = message_text;
      if v_state in ('42883', '42703', '42P01', '42804', '42725', 'XX000') or v_msg like 'That action is not available%' then v_bad := v_bad || r.name || ' (' || v_state || ': ' || left(v_msg, 80) || '); '; end if;
    end;
  end loop;
  perform test.eq('every catalogued read is wired', v_bad, '');
end $$;

select test.ok('every approval has the bridge shape', not exists (select 1 from jsonb_array_elements(app.internal_approvals()) a
  where not (a ? 'id' and a ? 'kind' and a ? 'title' and a ? 'url' and a ? 'raised_at' and a ? 'money' and a ? 'decide')));
select test.ok('a money approval is never decided in the hub', not exists (select 1 from jsonb_array_elements(app.internal_approvals()) a
  where (a ->> 'money')::boolean and a ->> 'decide' <> 'portal'));
select test.throws('an unknown approval is refused', $$select app.internal_approval_decide(test.id('staff:hubowner'), 'nothing:00000000-0000-0000-0000-000000000000', true, null)$$, 'not found');

-- Zillions: social posts are decided in the hub; problem reports and held payouts stay in the portal
-- an earlier suite's monthly plan may already hold today's Instagram slot (the test then failed on some days)
delete from app.social_plan_post where channel = 'instagram' and day = app.today();
insert into app.social_plan_post (month, channel, day, pillar, format, caption) values (date_trunc('month', app.today())::date, 'instagram', app.today(), 'Hub check', 'photo', 'Merch that ships in days, not weeks.');
select test.ok('a draft post waits for approval', exists (select 1 from jsonb_array_elements(app.internal_approvals()) a where a ->> 'kind' = 'social_post' and a ->> 'decide' = 'hub'));
select test.throws('a decline needs a reason', $$select app.internal_approval_decide(test.id('staff:hubowner'), 'social_post:' || (select id from app.social_plan_post where pillar = 'Hub check'), false, null)$$, 'why');
select test.eq('declining from the hub rejects it with the reason', (select app.internal_approval_decide(test.id('staff:hubowner'), 'social_post:' || (select id from app.social_plan_post where pillar = 'Hub check'), false, 'Off brand colours') ->> 'ok'), 'true');
select test.eq('the post is rejected with the note', (select status || ':' || note from app.social_plan_post where pillar = 'Hub check'), 'rejected:Off brand colours');
select test.ok('the decision is in the audit log as from the hub', exists (select 1 from app.audit_log where action = 'hub_decline' and detail ->> 'via' = 'hub'));
select test.throws('a payout is decided in the portal', $$select app.internal_approval_decide(test.id('staff:hubowner'), 'payout:' || gen_random_uuid(), true, null)$$, 'portal');
select test.throws('a problem report is decided in the portal', $$select app.internal_approval_decide(test.id('staff:hubowner'), 'claim:' || gen_random_uuid(), true, null)$$, 'Zillions');

-- 0232: the shared phone number stands on Zillions' own shop, never on a white-label shop
select test.eq('Zillions shows the shared line', (select contact_phone from zil.tenants where is_zillions), '+1-647-575-3377');
select test.eq('no white-label shop was given it', (select count(*) from zil.tenants where not is_zillions and contact_phone = '+1-647-575-3377'), 0::bigint);

-- 0232: pages the hub could not show yet
select test.eq('the hub lists the pages of 0232', (select count(*)::int from app.hub_door_allow where call like '%\_read' and name in ('reports', 'reviews')), 2);
