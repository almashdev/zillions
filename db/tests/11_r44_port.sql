select test.suite('11 release 44 port');
-- Sales read their own leads and the open pool, never a lead another person owns; they take a lead only for themselves;
-- the hub list follows the rule; a Call reads the number on the server for the owner.
do $$
declare a uuid := test.mk_staff('Rhea', 'sales'); b uuid := test.mk_staff('Remi', 'sales'); adm uuid := test.mk_staff('Ada44', 'admin'); pool uuid; held uuid;
begin
  pool := (app.lead_create('{"kind":"contact","name":"Pool Person","email":"pool44@example.test","phone":"4165550144","message":"Hello there team"}') ->> 'id')::uuid;
  held := (app.lead_create('{"kind":"contact","name":"Held Person","email":"held44@example.test","phone":"4165550145","message":"Hello there team"}') ->> 'id')::uuid;
  update app.lead set owner_id = b where id = held;
  perform test.ok('Sales sees the open pool', app.door(a, 'aal2', 'staff_read', 'leads', '{}')::text like '%Pool Person%');
  perform test.ok('but not a lead another person owns', app.door(a, 'aal2', 'staff_read', 'leads', '{}')::text not like '%Held Person%');
  perform test.ok('the lead does not open for them', app.door(a, 'aal2', 'staff_read', 'lead', jsonb_build_object('id', held)) is null);
  perform test.throws('nor takes a note', format($f$select app.door(%L, 'aal2', 'staff_do', 'lead_note', '{"id":"%s","note":"x"}')$f$, a, held), 'does not exist');
  perform test.throws('nor a status', format($f$select app.door(%L, 'aal2', 'staff_do', 'lead_status', '{"id":"%s","status":"won"}')$f$, a, held), 'does not exist');
  perform test.throws('Sales cannot take another person''s lead', format($f$select app.door(%L, 'aal2', 'staff_do', 'lead_assign', '{"id":"%s","owner":"%s"}')$f$, a, held, a), 'for themselves');
  perform test.throws('nor give a lead to someone else', format($f$select app.door(%L, 'aal2', 'staff_do', 'lead_assign', '{"id":"%s","owner":"%s"}')$f$, a, pool, b), 'for themselves');
  perform test.throws('a Call needs the lead taken', format($f$select app.door(%L, 'aal2', 'staff_read', 'lead_call', '{"id":"%s"}')$f$, a, pool), 'Take the lead');
  perform app.door(a, 'aal2', 'staff_do', 'lead_assign', jsonb_build_object('id', pool, 'owner', a));
  perform test.eq('once taken, the Call reads the number on the server', app.door(a, 'aal2', 'staff_read', 'lead_call', jsonb_build_object('id', pool)) ->> 'phone', '+14165550144');
  perform test.ok('an Admin sees every lead', app.door(adm, 'aal2', 'staff_read', 'leads', '{}')::text like '%Held Person%');
  perform test.ok('the hub list for a Sales actor leaves out other people''s leads', app.internal_leads_for(200, null, null, a)::text not like '%Held Person%');
  perform test.ok('and lists everything without one', app.internal_leads_for(200, null, null, null)::text like '%Held Person%');
end $$;
