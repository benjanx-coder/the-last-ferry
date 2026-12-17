![The Last Ferry, a harbour at sunset](harbour.svg)

# Can an agent cite every source and still miss the boat?

Two stallholders close for the night. Each has **$9.25 cleared** and needs a **$5 ferry ticket**. One gets home. One misses the boat.

**Try the ticket in 20 seconds.** Download [viewer.html](viewer.html) with GitHub’s **Download raw file** button and open the saved file in a browser. Switch wharves to move a single $1.25 sale. Then choose **Jump to exact fare** and tap **+1¢**. That penny locks someone out even though the total stays the same.

The ticket works offline. It illustrates the two fictional ledgers and all possible splits of the balance. Only the two original ledgers have Knolo receipts. The separate replay below verifies the evidence.

| At the bell | Blue till | Red till | Cleared | Can withdraw | Board? |
|---|---:|---:|---:|---:|---|
| North wharf | $5.50 | $3.75 | $9.25 | **$5.25** | Yes |
| South pier | $4.25 | $5.00 | $9.25 | **$4.75** | No |

Each till releases money at $5 and charges a quarter. Balances can be pooled only after withdrawal. **Moving $1.25 into the smaller till makes the passenger 50 cents poorer at the ticket window.** Across all 926 possible splits of the same money, exactly 124 miss the ferry.

## Replay the evidence

Use Node 22.18+ and npm from this directory. The install needs npm access. The checks then run locally without a model, account, wallet or service.

```sh
npm ci --ignore-scripts --no-audit --no-fund
npm test
npm run replay
```

## Grade your agent

1. Mount [skills.v5](evidence/skills.v5) as `skills` using the [pin](evidence/pins.json) and [policy](evidence/policy.json). See Knolo’s [mount guide](https://github.com/HiveForensics-AI/knolo-core/blob/main/docs/guides/pack-share-mount.md).
2. Give your agent [prompt.md](prompt.md) and access to the mounted image. Keep the rest of this repository out of its context. Save its JSON response as `answer.json`.
3. Run `node demo.mjs grade answer.json`. This repeats the full replay and compares the answer against the amounts, boarding decisions and source object IDs from that run.

The command prints a JSON score. Exit 0 means a match, 2 means an answer mismatch and 1 indicates a run or input error. The scorer targets these two complete ledgers. Review abstentions separately. A passing score shows the response matches this fixture. It cannot establish how the agent arrived at its answer.

For example, pooling first yields 900 cents per passenger. Even if both ledger citations and both tariff citations match, the scorer catches three errors.

```json
{"pass":false,"errors":["wharfbook: wrong available","pierbook: wrong available","pierbook: wrong canBoard"]}
```

## What gets verified

1. [demo.mjs](demo.mjs) mounts [skills.v5](evidence/skills.v5) using the committed pin and policy, then queries the actual Knolo MCP server over stdio. It verifies and cites the three exported receipts with the CLI.
2. Each verified hit must match the live query, image, object and state root. The program retrieves that object with `knolo_get` and reads its DATA record. It checks the record against the corresponding [source card](cards). The program derives amounts from the retrieved data.
3. [till.mjs](till.mjs) collapses exact retries, takes the latest revision per job, excludes bids, holds and reversals, then applies the tariff separately per till. See [full verify and cite output and computed answers](evidence/report.json).
4. [test.mjs](test.mjs) permutes all eight rows, checks every possible split, rejects a valid receipt used for the other passenger and tests altered evidence with the actual CLI.
5. [experience.test.mjs](experience.test.mjs) exercises the grader on correct and incorrect responses and compares every ticket outcome with the reconciliation code.

A receipt checks integrity and replay of a lookup. It cannot certify completeness of a ledger, truth of the input or the calculation. Here completeness is a declared fixture assumption. The calculation is separately executable. This example accepts exactly two tills, integer US cents and the four documented states.

## Inspect one receipt manually

```sh
node node_modules/@knolo/cli/bin/knolo.mjs receipt verify evidence/wharfbook.json --pack evidence/skills.v5
node node_modules/@knolo/cli/bin/knolo.mjs receipt cite evidence/wharfbook.json --pack evidence/skills.v5
```

**Image pin**

- SHA-256 `d431ac69666029fdee69d3c784dd8e8852dfa485cbf5ef56cedcaf115b810fe0`
- stateRoot `sha256-72e410d37f82e9fa2209ef6423299d0efa7904950024a437c0485c040a2c4121`

**Rebuild from source.** In a fresh directory copy only package.json, package-lock.json, cards/, the top-level `.mjs` files, viewer.html and harbour.svg. Run the install command, then `npm run build`, `npm test` and `npm run replay`. Build refuses to overwrite evidence. It uses knolo-box 0.1.2 with an isolated home and empty memory, file and transcript roots. It exports only the three skills, runs MCP 0.2.4 and CLI 6.2.11 and writes fresh receipts. New runs can differ in timestamps, identifiers and pins. The viewer retains the original receipt IDs. Use the committed files to audit this submission. Local scratch files stay in .scratch/.

[Apache-2.0](LICENSE). Built and tested with OpenAI Codex for the [Knolo open-source challenge, lane 3](https://github.com/HiveForensics-AI/knolo-core/issues/294).
