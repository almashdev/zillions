-- 0183 (REQ-051, almash REQ-135): mail that comes back is heard by a person, and the mail watch says what is true.
create function pg_temp.patch_fn(p_sig regprocedure, p_old text, p_new text) returns void language plpgsql as $$
declare d text := pg_get_functiondef(p_sig);
begin
  if position(p_old in d) = 0 then raise exception 'the text to change was not found in %: %', p_sig, left(p_old, 120); end if;
  execute replace(d, p_old, p_new);
end $$;

-- 1. News waits for the morning by rule, so at night it is no fault. The half hour counts from 8:00.
select pg_temp.patch_fn('app.site_watch()'::regprocedure, $o$where status = 'queued' and send_after < now() - interval '30 minutes')$o$,
  $n$where status = 'queued' and send_after < now() - interval '30 minutes'
      and (category <> 'marketing' or (now() at time zone 'America/Toronto')::time between '08:30' and '21:00'
        or exists (select 1 from zil.site_state where problem like 'Emails have been waiting%')))$n$);   -- a real one stays open through the night: no "works again" at 21:00
-- an email about mail that does not go out cannot arrive: every Admin gets an alert too, on the phone and in the portal
select pg_temp.patch_fn('app.site_watch()'::regprocedure, $o$    perform app.email_staff('staff_site_alert',$o$,
  $n$    perform app.heal_alert_admins('site_problem', 'Emails need a look', v_problem);
    perform app.email_staff('staff_site_alert',$n$);

-- 2. A person who only stopped the news still gets the emails about an order
select pg_temp.patch_fn('app.outbox_due(integer)'::regprocedure, $o$from app.email_suppression)$o$, $n$from app.email_suppression where reason <> 'unsubscribe')$n$);
select pg_temp.patch_fn('app.outbox_due(integer)'::regprocedure, $o$    'ses_today',$o$,
  $n$    'unsubscribed', (select coalesce(jsonb_agg(address), '[]'::jsonb) from app.email_suppression where reason = 'unsubscribe'),
    'ses_today',$n$);

-- 3. An address that does not take our mail while something is open: the desk is told once, with the record to open
create function app.mail_back_alert(p_address text) returns integer
language plpgsql security definer set search_path = pg_catalog, pg_temp as $$
declare v_url text; v_what text; v_owner uuid; n integer;
begin
  select x.url, x.what, x.owner_id into v_url, v_what, v_owner from (
    select 1 as pos, '/staff/orders/' || o.id as url, 'order ' || o.number as what, null::uuid as owner_id, o.created_at from zil.orders o join zil.customers c on c.id = o.customer_id
     where lower(c.email) = p_address and o.status in ('new', 'paid', 'in_production', 'shipped')
    union all select 2, '/staff/quotes/' || q.id, 'quote ' || q.number, null, q.created_at from zil.quotes q where lower(q.email) = p_address and q.status = 'sent'
    union all select 3, '/staff/leads/' || l.id, 'a request', l.owner_id, l.created_at from app.lead l where lower(l.email) = p_address and l.status in ('new', 'contacted') and l.kind in ('quote', 'contact', 'supplier', 'partner')) x
   order by x.pos, x.created_at desc limit 1;
  if v_url is null or exists (select 1 from app.alert a where a.code = 'mail_back' and a.url = v_url) then return 0; end if;
  insert into app.alert (staff_id, code, tier, title, body, url, grp)
  select s.id, 'mail_back', 'normal', 'A customer does not get our emails', 'Emails about ' || v_what || ' do not arrive. Call or text them, and ask for another address.', v_url, 'orders'
    from app.staff s where s.active and (s.owner or s.role in ('admin', 'support') or (s.role = 'sales' and (v_owner is null or v_owner = s.id)));   -- a request with an owner is theirs alone
  get diagnostics n = row_count;
  perform app.live_bump(array['alerts']);
  return n;
end $$;
revoke execute on function app.mail_back_alert(text) from public, anon, authenticated, service_role;
select pg_temp.patch_fn('app.email_suppress(text, text)'::regprocedure, $o$  insert into app.email_suppression (address, reason)$o$,
  $n$  if p_reason <> 'unsubscribe' and not exists (select 1 from app.email_suppression x where x.address = v_address and x.reason <> 'unsubscribe') then perform app.mail_back_alert(v_address); end if;
  insert into app.email_suppression (address, reason)$n$);
-- the address bounced earlier and the order came later: the first email about it that is held back tells the desk
select pg_temp.patch_fn('app.outbox_result(uuid, text, text, text, text, timestamp with time zone)'::regprocedure, $o$last_error = left(p_error, 300) where id = p_id;
  end if;$o$, $n$last_error = left(p_error, 300) where id = p_id;
    if p_status = 'suppressed' then perform app.mail_back_alert(lower(btrim(o.to_address))) from app.notification_outbox o where o.id = p_id and o.category <> 'marketing'; end if;
  end if;$n$);
select pg_temp.patch_fn('app.customer_page(uuid)'::regprocedure, $o$'person_only', c.person_only,$o$,
  $n$'person_only', c.person_only, 'mail_back', exists (select 1 from app.email_suppression s where s.address = lower(btrim(c.email)) and s.reason <> 'unsubscribe'),$n$);

-- 4. A post opens with the words people search for
create or replace function app.social_compose(p_seed integer, p_channel text, p_month date) returns jsonb
language plpgsql stable security definer set search_path = '', pg_temp as $$
declare v_i integer := abs(p_seed); v_n integer; v_name text; v_type text; v_w text; v_pillar text; v_cap text; v_path text; v_format text; v_origin text := coalesce(app.setting('site') ->> 'origin', '');
begin
  select count(*) into v_n from (select 1 from zil.products where is_active order by name limit 40) x;
  if v_n > 0 then
    select name, product_type into v_name, v_type from zil.products where is_active order by name, id offset (v_i / 6 + extract(month from p_month)::integer) % v_n limit 1;
  end if;
  v_w := case when v_type like 'hat%' then 'custom hats' when v_type = 't-shirt' then 'custom t-shirts' when v_type = 'hoodie' then 'custom hoodies' when v_type = 'crewneck' then 'custom crewneck sweatshirts'
    when v_type = 'long-sleeve' then 'custom long sleeve shirts' when v_type = 'tote-bag' then 'custom tote bags' else 'custom merch' end;
  v_pillar := (array['Product spotlight', 'How it is made', 'Customer story', 'Tip', 'Behind the scenes', 'Offer'])[1 + v_i % 6];
  case v_pillar
    when 'Product spotlight' then v_format := 'photo'; v_path := '/catalog';
      v_cap := v_w || ' in Toronto with your logo' || coalesce(': the ' || v_name, '') || '. Add your design and see the price before you order: ' || v_origin || '/catalog';
    when 'How it is made' then v_format := 'video'; v_path := null;
      v_cap := v_w || ', from your artwork to the finished piece. You approve a proof before anything is printed.';
    when 'Customer story' then v_format := 'photo'; v_path := null;
      v_cap := v_w || ' for a local team: a recent order. (Staff: add the photo and the customer''s first name only with their permission.)';
    when 'Tip' then v_format := 'carousel'; v_path := '/quote';
      v_cap := v_w || ' print sharpest from vector artwork (AI, EPS, PDF or SVG). Not sure what you have? Send it and we check it for free.';
    when 'Behind the scenes' then v_format := 'carousel'; v_path := null;
      v_cap := v_w || ', checked before they ship: quality check photos on every job.';
    else v_format := 'photo'; v_path := '/quote';
      v_cap := v_w || ' at bulk prices from 12 pieces, with a quote the same business day: ' || v_origin || '/quote';
  end case;
  return jsonb_build_object('pillar', v_pillar, 'format', v_format, 'caption', upper(left(v_cap, 1)) || substr(v_cap, 2), 'path', v_path);
end $$;

-- 5. An answer in the chat to somebody who left: staff read at once where it goes (once for each question of the visitor)
select pg_temp.patch_fn('app.chat_staff_do(uuid, text, jsonb)'::regprocedure, $o$    update app.chat_conversation set status = 'human', assigned_to = p_by, last_message_at = now(), staff_typing_at = null,$o$,
  $n$    if not coalesce(c.visitor_seen_at > now() - interval '45 seconds', false) and not exists (select 1 from app.chat_message m where m.conversation_id = c.id and m.meta ->> 'away' = 'true'
         and m.id > coalesce((select max(v.id) from app.chat_message v where v.conversation_id = c.id and v.sender = 'visitor'), 0)) then
      insert into app.chat_message (conversation_id, sender, staff_id, body, meta) values (c.id, 'system', p_by, case
        when c.email is not null and not exists (select 1 from app.email_suppression s where s.address = lower(btrim(c.email)) and s.reason <> 'unsubscribe') then 'They have left the site. Your answers go to their email.'
        else 'They have left the site and ' || case when c.email is null then 'gave no email. ' else 'their email does not take our mail. ' end
          || case when c.phone is not null then 'Call or text them.' else 'They read this when they open the chat again.' end end, '{"staff_only": true, "away": true}');
    end if;
    update app.chat_conversation set status = 'human', assigned_to = p_by, last_message_at = now(), staff_typing_at = null,$n$);
update app.schema_marker set version = 183, applied_at = now();
