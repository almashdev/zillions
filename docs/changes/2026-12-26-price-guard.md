# A typed price is checked before the customer sees it (REQ-112)

Before: Sales or Support could type 5000 for 50 as the discount of a quote, or take almost a whole order off. It went out at once.

Now (0174): a discount above 30 percent of a quote needs an Admin; above the whole quote it is refused for everyone, as before. On a quote that is already out, a lower price on a line counts as a discount; a line taken off or fewer pieces does not. On an order the discount of its quote and every amount taken off count together, also when an added charge is taken back. What an Admin gave stays when the quote does not get cheaper. The percent is in Settings, Quotes.

Test: `db/tests/99_zzzzzzzzzzz_price_guard.sql`.
