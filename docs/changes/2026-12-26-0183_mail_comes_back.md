# 0183: mail that comes back is heard by a person (REQ-051, REQ-035)

| Before | Now |
|---|---|
| An address that refused our mail was put on the stop list and nobody heard it. A customer with an open order got nothing more. | Admin, Sales and Support get one alert with the order, quote or request to open (`app.mail_back_alert`), and the customer's page says it, on the site and in the app. The alert carries no address. |
| "Emails are not going out" was told by email only. | Every Admin also gets an urgent alert, in the portal and on the phone. |
| News waiting for 8 in the morning counted as stuck mail after 30 minutes. | News counts only from 8:30 to 21:00 Toronto time. |
| Quiet hours of news used a fixed winter offset, one hour wrong in summer. | They follow the clock of Toronto. |
| A stop of the news alone would also have held order emails. No such row exists today. | `app.outbox_due` lists the two kinds apart. |
| An answer to a visitor who left was emailed once in ten minutes: a second answer was not sent, and staff read "Sent" also with no address. | Each answer is emailed. A staff-only line in the chat says where it goes: by email, call or text them, or it waits until they open the chat again. |
| Posts of the monthly plan opened with a product name and said "we print". | They open with the words people search for. Posts already in the plan stay as they are. |

No migration: kit 0.104.2, Next.js 16.5.3, the pictures of a bug report in the app (`bug_picture`), and the look of the app beside the site.

Rollback: the older site ignores the new keys.
