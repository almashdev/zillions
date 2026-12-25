# What the walk of the live site found

Built 2026-12-25. Schema marker `0118`. Change record: `docs/changes/2026-12-25-0118_guides_and_disputes.md`.

## For visitors
- The discount game starts as one small line with a Play button. It opens only when asked, and every game fits a small phone and a phone held sideways.
- The blog has four guides: artwork, sizes, an event date, screen printing or DTF.
- A missing page keeps the menu, the search and the footer.
- Price, method and place pages fill each row on a wide screen (kit 0.60.4). The notes pages stand in the middle again.

## For staff
- Finance: a card dispute now gives a To do and an email 7, 3 and 1 day before the answer is due. Airwallex uses another word for it than the desk knew.
- The counts on Alerts lead to the unread list only from the full list. On the unread list they were buttons that did nothing.
- Print shops: every tab name of the app shows whole in large text.

## Under the hood
- Product page: the designer's place is kept while it loads, so the page no longer jumps on a laptop. Text at 200% wraps on the home page, the product page, the quote form and the header. Colour buttons stand apart.
- Kit 0.61.1: a page that keeps failing no longer reloads itself in a loop; an open page says that the site was just updated, with a Refresh button.
- The Android release build of the app builds the app only. The libraries' own resource check failed on the Firebase messaging manifest and stopped the build.

Guide: none, the steps in the guides are the same: the dispute To do is already written there, and the discount game asks before it opens.
