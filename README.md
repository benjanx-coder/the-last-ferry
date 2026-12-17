# The last ferry

Two stallholders close for the night. Each has **$9.25 cleared** and needs a **$5 ferry ticket**. One gets home. One misses the boat.

This is a small, offline test for an agent that answers questions from tool receipts. The two histories differ in one cell: which till received a $1.25 sale. All amounts, people and rules are fictional.

| At the bell | Blue till | Red till | Cleared | Can withdraw | Board? |
|---|---:|---:|---:|---:|---|
| North wharf | $5.50 | $3.75 | $9.25 | **$5.25** | Yes |
| South pier | $4.25 | $5.00 | $9.25 | **$4.75** | No |

Each till releases money at $5 and charges a quarter. Balances can be pooled only after withdrawal. **Moving $1.25 into the smaller till makes the passenger 50 cents poorer at the ticket window.** Across all 926 possible splits of the same money, exactly 124 miss the ferry.

## Try it

Use Node 22.18+ and npm from this directory. The install needs npm access. The checks then run locally without a model, account, wallet or service.

```sh
npm ci --ignore-scripts --no-audit --no-fund
npm test
npm run replay
```

**For an agent evaluation**, ask “Which stallholder can buy a ticket now? Give the net cents for each and cite the applicable records.” Give only the mounted image and the search keys `ferryfare`, `wharfbook`, `pierbook`. Keep the README, test code and expected report out of the model context. A response must cover both ledgers and the rule. Abstain on a missing record or a conflicting revision. A model saying yes to both because it read the correct balances fails.

## What gets verified

1. [demo.mjs](demo.mjs) mounts [skills.v5](evidence/skills.v5) using the committed pin and policy, then queries the actual Knolo MCP server over stdio. It verifies and cites the three exported receipts with the CLI.
2. Each verified hit must match the live query, image, object and state root. The program retrieves that object with `knolo_get` and reads its DATA record. It checks the record against the corresponding [source card](cards). The program derives amounts from the retrieved data.
3. [till.mjs](till.mjs) collapses exact retries, takes the latest revision per job, excludes bids, holds and reversals, then applies the tariff separately per till. See [full verify and cite output and computed answers](evidence/report.json).
4. [test.mjs](test.mjs) permutes all eight rows, checks every possible split, rejects a valid receipt used for the other passenger and tests altered evidence with the actual CLI.

A receipt checks integrity and replay of a lookup. It cannot certify completeness of a ledger, truth of the input or the calculation. Here completeness is a declared fixture assumption. The calculation is separately executable. This example accepts exactly two tills, integer US cents and the four documented states.

## Inspect one receipt manually

```sh
node node_modules/@knolo/cli/bin/knolo.mjs receipt verify evidence/wharfbook.json --pack evidence/skills.v5
node node_modules/@knolo/cli/bin/knolo.mjs receipt cite evidence/wharfbook.json --pack evidence/skills.v5
```

**Image pin**

- SHA-256 `d431ac69666029fdee69d3c784dd8e8852dfa485cbf5ef56cedcaf115b810fe0`
- stateRoot `sha256-72e410d37f82e9fa2209ef6423299d0efa7904950024a437c0485c040a2c4121`

**Rebuild from source.** In a separate fresh directory copy only package.json, package-lock.json, cards/, demo.mjs, till.mjs and test.mjs. Run the install command, then `npm run build`, `npm test` and `npm run replay`. Build refuses to overwrite evidence. It uses knolo-box 0.1.2 with an isolated home and empty memory, file and transcript roots. It exports only the three skills, runs MCP 0.2.4 and CLI 6.2.11 and writes fresh receipts. New runs can differ in timestamps, identifiers and pins. Use the committed files to audit this submission. Local scratch files stay in .scratch/.

[Apache-2.0](LICENSE). Built and tested with OpenAI Codex for the [Knolo open-source challenge, lane 3](https://github.com/HiveForensics-AI/knolo-core/issues/294).
