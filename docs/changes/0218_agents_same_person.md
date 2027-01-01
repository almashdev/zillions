# An agent is silent about a booking when a colleague just wrote to that person (platform REQ-142, REQ-145)

Before: an agent did not write to a lead for two hours after a colleague wrote to them. About a record of the same person it still could, because the record's id was not matched to the person.

Now (0218):

- The record's id leads to its person, and a text conversation leads to the leads with that number. A colleague's message counts for all of them, until the person writes again.
- A note for the team is no message, so it stays possible.
- A follow-up goes only while our last message is less than a week old. Switching the agents off and on sends nobody a late one.
- An email from somebody a colleague already talks to stays with that colleague for an hour, with a To do on their own list. Without an answer an agent answers it. It stays when somebody else took it, and when the colleague answered this person on an older lead. A question to the privacy desk gets no follow-up.
- The Admin's daily list does not count the To dos an Admin agent itself left for a person.

Test: `db/tests/*_follow_ups.sql` and `db/tests/*_agents_learn.sql`.
