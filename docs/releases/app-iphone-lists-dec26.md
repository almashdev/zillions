# The iPhone app: every staff page opens again, and an opened Duo shows Back

Built 2026-12-26 (REQ-037, platform REQ-120). No migration.

- On an iPhone, each opened page with a list said "This page did not open": the shared bar used a part that iPhone builds leave out. Kit 0.95.1 has it built in, and a page never fails because of the bar. The web preview had not shown it.
- iPhone Duo, closed or open: the black strip beside the page covered the bar's Back and menu buttons. The strip is now part of each page, under the bar.
- A store build compiles the bar's library itself, never Expo's ready-made copy.
- The Simulator walk fails when the app reports an error on any page, and names the error. Its test server gives the visitors map its files.

Guide: none, no button, step or word changed.

What's new: none, the app with this bar has not reached a store.

Roles: Admin, every staff role and print shops in the app. The website does not change.
