# 0228 A chat of a signed-in customer is theirs by itself

Platform REQ-150. Before, each chat was only suggested to staff ("Is this ...?"), also when the customer was signed in and we knew who it was.

- `app.chat_conversation.customer_id`: who was signed in, from the session. What somebody types in a chat never sets it.
- `app.chat_mine(token, customer)`: the website and the app call it when a signed-in customer opens a chat or writes in it, so a chat begun before they signed in becomes theirs too. A chat that is somebody's stays theirs.
- The inbox reads it as certain. **Not theirs** still takes the chat out. An email from that conversation goes to the address of the account, not to one typed in the chat.
- `app.customer_remove` deletes these chats too, also one without an address.

Tests: `db/tests/99_zzzzzzzzzzzzzzzzzzzzzzzzzzzz_inbox.sql`, `tests/unit/chat-customer.test.ts`.
