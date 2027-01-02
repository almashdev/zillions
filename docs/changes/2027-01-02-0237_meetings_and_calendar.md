# 0237 Calls by appointment, and a calendar for each staff member (REQ-055, platform REQ-001)

Now:

- Each staff member sets the hours of their week and the days they are away (`zil.meeting_hours`, `zil.meeting_days_off`). From a lead or a print shop they email one private link (`zil.meeting_links`, 14 days).
- That person picks a time, in their own time zone with Toronto time beside it, and can move or cancel it with the same link up to the start. A unique index and a check of overlaps per staff member mean that two people never get the same time.
- Emails: the link, the booking, a move, a reminder the day before, and the cancellation. The booking and the cancellation carry a calendar file: the same event id, a number that goes up, REQUEST and CANCEL. The staff member gets the same.
- A call of a person who left becomes one To do: somebody takes it over, and the visitor is told who calls. When an Admin takes the call of a colleague who is here, that colleague gets the event cancelled. A person who left gets no email.
- Each staff member can make one private calendar address (`zil.calendar_feeds`) for their own calendar app: their calls, the follow-up days of their leads and, for Admin and Production, the print and ship days of open jobs. It holds first names and links. The topic and the next step stay here, as staff can type a number or an address in them. A new address closes the old one, and so does leaving.

Settings: `meetings` (minutes, hours ahead, days ahead, days a link works).

Test: `db/tests/99_zzzzzzzzzzzzzzzzzzzzzzzzzzzzzc_meetings.sql`, `tests/unit/shop-terms.test.ts`, `tests/e2e/shop-terms.spec.ts`.
