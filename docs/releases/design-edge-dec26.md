# A design stops at the edge of its print

Built 2026-12-26 (REQ-037). No migration.

- In the designer a picture, words or clipart can no longer be moved past the dashed box, so nothing is cut off without a word. The website and the phone app follow one rule (`holdIn` in src/lib/garments).
- A design that is larger than the box can still be used, for example for a print up to every edge. The designer then says: "Larger than the box: a part will not be printed".
- The five stars of a review in the app stand in one row.
- The box "If ordered today" on a city page shows its dates in one line on a phone.
- On the app's visitors map the circle of a group has its colour again on an iPhone (kit 0.112.1, in the next app build).

Investor update: what a customer sees in the designer is what gets printed, on the website and in the app.

Guide: none, no step changed and the designer says it on the screen itself.
What's new: none, nothing changes in what staff do.
