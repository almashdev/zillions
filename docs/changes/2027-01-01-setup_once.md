# 0205: a setup is paid once

- The pages said digitizing is a one-time fee and a repeat order uses the stitch file again. The price charged it on every order line.
- Now the server takes it off when the same artwork goes in the same place at the same size and stitch count, on a line above in the cart or on a paid order before (`app.stitched_before`). The print price per piece does not change.
- Screens are made for one order. Two lines of one cart with the same screen print share them, and a repeat order pays them again. The pages say so now.
- The same file sent again keeps its first key (`app.file_same`, by its SHA-256), so a logo uploaded twice is one design. A file that was changed or exported anew is a new design and pays. Files stored before this release are matched by key, so **Order again** is the sure way.
- A line whose setup was not charged keeps its artwork on the order page, and so does the line that paid for it: a new design needs its own setup. Other lines can still be swapped.
- Known and rare: two people who send the very same file share its key. If one of them has their account removed, the other's cart can ask for the file again.
- The cart and the order say "Same design" where the setup is not charged, on the site and in the app. The line keeps the places in `specs.setup_done`.
- Example: 2 places at 8,000 stitches pay 2 x $180. With one place made before: $180. With both: $0.

Tests: `tests/unit/setup-once.test.ts`, `db/tests/99_setup_once.sql`, `tests/e2e/customer.spec.ts`. REQ-052. Requested by the owner.
