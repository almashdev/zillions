# 0089: cookie jar game (almash REQ-111, CarmaCars REQ-1250)

- A sixth discount game: guess how many cookies are in the jar (three guesses, the count runs up). The prize is still the one the database drew; every play wins. Built on kit 0.45 `games/play` (`jarRound`, `jarVerdict`, `jarCookies`); the look is this brand's own (`src/features/games/games/Jar.tsx`).
- `zil.game_plays.kind` accepts `jar`; `app.game_start` may draw it; the `game` setting's `kinds` list includes it (an Admin can switch it off by removing it).
- Backward compatible: the old image never receives `jar` while it is not in a play it knows; rollback leaves the setting valid.
- Test: db/tests/07_r1_finish.sql (six games, jar drawn). Schema marker 0089.

## For customers
- A new game, "Guess the cookies", joins the discount game pop-up. Every guess still wins a discount.
