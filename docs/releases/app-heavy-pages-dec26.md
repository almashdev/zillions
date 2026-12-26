# The app's heaviest pages show their first words at once (REQ-037)

Built 2026-12-26. No migration. Kit 0.85.1.

- The 166 pictures from a real iPhone build were looked at one by one. Two pages were still empty when they were taken: Visitors (the street map starts) and Apparel brands (more than a hundred rows).
- Visitors now shows its count and list first and starts the map after the page has slid in. Apparel brands shows its first letters first and the rest right after.
- The picture walk waits until a page stands still before it keeps a picture, says how long that took, and can be asked for a few pages only. Widget pictures run on an Apple silicon Mac.

Guide: none, no step or label changed.
What's new: none, the pages look the same, they only show sooner.
