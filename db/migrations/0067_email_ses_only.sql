-- 0067 every email category goes through Amazon SES (kit 0.3.0, owner decision Dec 5 2026: no Resend). Marketing may now be
-- sent by SES, so the constraint that refused it is dropped. The unsubscribe-link rule stays. Rows already sent by
-- Resend keep the value 'resend' (the provider check still allows it).
alter table app.notification_outbox drop constraint if exists notification_outbox_marketing_not_ses;
update app.schema_marker set version = 67, applied_at = now();
