# 0141: Support answers every part of a message (almash REQ-050)

In a test chat the automatic answer covered the production time and left "what do you need from us to start" open. The Support agent then only passed the chat to a person. Its brief now says: find every open question, answer each part the shop facts and prices cover, then name the part a person takes. It also lists what an order needs to start.

Changed: `docs/agents/support.md`, seeded again. Test: the agents suite in `db/tests`, and the same chat on the live site. Undo: a new migration with the old brief.
