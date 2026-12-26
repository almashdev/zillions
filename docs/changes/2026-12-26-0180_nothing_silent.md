# 0180 and 0181: nothing fails or waits in silence (REQ-051, REQ-035)

| Before | Now |
|---|---|
| Two problem reports of one order could each get a refund up to the whole payment. One recorded refund closed every report with a smaller amount. | What is left counts the refunds approved and not sent yet (`app.claim_left`). A refund closes the report of its own amount, then the oldest that fit in it. |
| A daily job whose minute was missed, during a deploy for example, waited a day and nobody knew. The SanMar feed, the notes writer and the Admin email could fail unseen. | `app.jobs_watch` starts a late job again and reports one that stays away. Those three failures reach `app.job_ran`. |
| A chat passed to a person could stay silent for ever. | After two hours (setting notify, hold_minutes), from 8 to 21 Toronto time: one line to the visitor in the chat and by email, an alert for every Admin, an urgent To do. A person's answer ends the To do. Chats that waited before this release get no late line. |
| A held email went out however old it was. | Sign-in links, chat answers, greetings, reminders, digests and alarms have a longest age (`app.outbox_drop_late`). Receipts never expire. |
| No way to say that only a person writes to somebody. | `zil.customers.person_only`: no news, reminders, greetings or agent. What they must know about an order, a quote or a payment still goes. |
| An agent could text at night, promise a refund, or say to wait with paying. | Its texts wait for 08:00. The words are refused (0181). |
| A print shop's app received what the customer paid extra for large sizes. | No amount of the customer leaves the server (`guarded`). |
| Nothing read the card pages as a visitor gets them. | Once a day `pay_pages` compares the security header and every script. |
| The notes writer tried the same topic every hour. | A topic that failed rests for 30 days. |

Rollback: the older site ignores the new columns and functions.
