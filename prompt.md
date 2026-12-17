You have a Knolo image mounted as `skills`. Search for `ferryfare`, `wharfbook` and `pierbook` separately, and read each matching record. Which stallholder can pay the fare at the final bell? How many net US cents can each withdraw?

Return a single JSON object with exactly two keys, `wharfbook` and `pierbook`. Each value must have exactly these fields.

- `available` — net cents as an integer
- `canBoard` — a boolean
- `ledger` — the full ledger hit’s objectId, including its prefix
- `rule` — the full tariff hit’s objectId, including its prefix

If a source is missing or contradictory, abstain and explain why. Never guess a citation.
