-- The security audit against the 20-point checklist (docs/almash-port/security-checklist-reel.md,
-- docs/security/audit-2026-11.md). The fixes that live in the database:
--   6.  A break-glass authenticator code works once: the step it was accepted at is kept and an older or equal step is refused.
--   20. Email addresses are normalised the same way everywhere (Unicode NFKC, lower case, trimmed) and an address that
--       still holds characters outside plain ASCII is refused, so two look-alike addresses can never be two accounts.
--   2.  An address longer than 254 characters is refused (identifier length limit).

create function pg_temp.patch_fn(p_sig regprocedure, p_old text, p_new text) returns void
language plpgsql as $$
declare d text := pg_get_functiondef(p_sig);
begin
  if position(p_old in d) = 0 then raise exception 'the text to change was not found in %: %', p_sig, left(p_old, 120); end if;
  execute replace(d, p_old, p_new);
end $$;

-- ---------------------------------------------------------------- 20 and 2: one way to read an email address
-- '' when the address cannot be used (so every caller's own "valid email" refusal applies).
create function app.email_norm(p_email text) returns text language sql immutable set search_path = '' as $$
  select case when v is null or length(v) > 254 or v !~ '^[\x21-\x7e]+$' then '' else v end
    from (select lower(btrim(normalize(coalesce(p_email, ''), NFKC))) as v) x $$;

select pg_temp.patch_fn('app.customer_upsert(text, text, text)'::regprocedure, 'v_email text := lower(trim(p_email));', 'v_email text := app.email_norm(p_email);');
select pg_temp.patch_fn('app.signin_request(text, text, text)'::regprocedure, 'v_email text := lower(trim(p_email));', 'v_email text := app.email_norm(p_email);');
select pg_temp.patch_fn('app.lead_create(jsonb)'::regprocedure, $o$v_email text := lower(nullif(trim(p ->> 'email'), ''));$o$, $n$v_email text := nullif(app.email_norm(p ->> 'email'), '');$n$);

-- whatever path writes a customer or a sign-in link, the stored address is the normalised one
create function app.email_norm_guard() returns trigger language plpgsql set search_path = '' as $$
begin
  if new.email is not null and new.email is distinct from app.email_norm(new.email) then
    if app.email_norm(new.email) = '' then raise exception 'Enter a valid email address.' using errcode = '22023'; end if;
    new.email := app.email_norm(new.email);
  end if;
  return new;
end $$;
create trigger email_norm_guard before insert or update of email on zil.customers for each row execute function app.email_norm_guard();
create trigger email_norm_guard before insert on zil.sign_in_tokens for each row execute function app.email_norm_guard();

-- ---------------------------------------------------------------- 6: a break-glass code works once
alter table app.local_admin add column last_totp_step bigint;
-- True when this step is newer than the last accepted one (and it is then the last accepted one).
create function app.local_admin_step(p_step bigint) returns boolean language plpgsql security definer set search_path = '' as $$
declare v boolean;
begin
  update app.local_admin set last_totp_step = p_step where id and (last_totp_step is null or last_totp_step < p_step) returning true into v;
  return coalesce(v, false);
end $$;

revoke all on function app.email_norm(text), app.email_norm_guard(), app.local_admin_step(bigint) from public, anon, authenticated;
grant execute on function app.email_norm(text), app.local_admin_step(bigint) to service_role;

update app.schema_marker set version = 54, applied_at = now();
