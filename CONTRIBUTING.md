# Adding to the system

Every change follows the same rules: **failing test first**, **every fact sourced or labelled UNVERIFIED**, **nothing deployed without Kevan's go**. See [ACCESS.md](ACCESS.md) for MIT licensing and live-deployment gating.

## Contents
1. [Add or update a jurisdiction](#1-add-or-update-a-jurisdiction)
2. [Add a chain to the live proof layer](#2-add-a-chain-to-the-live-proof-layer)
3. [Add or change a contract](#3-add-or-change-a-contract)
4. [Add an API endpoint](#4-add-an-api-endpoint)
5. [Change page copy or Lab content](#5-change-page-copy-or-lab-content)
6. [Add a token to the Lab's contract analysis](#6-add-a-token-to-the-labs-contract-analysis)
7. [Pull request checklist](#7-pull-request-checklist)

## 1. Add or update a jurisdiction
File: `public/data/regulation.json` (served at `/api/regulation`, used by the Lab and the Forge).

1. Add a regime object with `id` (`<country>-<regime>`), `name`, `jurisdiction`, `instrument`, `status`, `regulators`.
2. `forge.required` lists only controls the **law mandates** (as GENIUS §4(a)(6)(B) does for freeze and seize). Everything else goes in `forge.recommended`.
3. Each obligation: `area`, `text`, `source` (https URL), `sourceType` (`primary` or `secondary`), `verified: true`. If you cannot source it: `source: null`, `sourceType: "none"`, `verified: false`. It then shows as UNVERIFIED.
4. Add the regime id to `REGIME_IDS` in `public/lab/js/app.js` and a checkbox in `public/lab/index.html` (Forge section), and map it in `J_TO_REGIME` if it has a Lab jurisdiction card.
5. Run `npm test`. `test/compliance.test.mjs` enforces the sourcing rules.
6. Regulated content: note the counsel review in `.forge/founder-flags.md` (F-7).

## 2. Add a chain to the live proof layer
File: `src/live.js`.

1. Add a node list (at least two independent public nodes) and a call helper modelled on `xrplCall` / `evmCall`: skip rate-limit errors, malformed answers and unfinalised answers; return `null` when every node fails.
2. Add transactions to `TXS` and account reads to `pilot()` with the same null-not-zero and last-good rules.
3. Tests in `test/live.test.mjs`: total outage → `null`/UNAVAILABLE; partial outage → next node; malformed answer → skipped.
4. Check against real nodes with `npm run smoke` before opening the PR.

## 3. Add or change a contract
Folder: `public/contracts/`. Tests: `test-sol/`.

1. Write a Foundry test that exercises the **failure path** (the attack must fail) before changing code.
2. Header must state `NOT AUDITED`, what changed, and where the properties are tested.
3. If you change a contract whose hash was already published, copy the old file to `public/contracts/archive/<name>.vN-<date>.sol` first (hashes must keep verifying), then rebuild the table with `python scripts/build-hash-table.py`.
4. Republish tests: `node scripts/publish-tests.mjs`.
5. `sec ≥ HIGH` changes need an independent failure-path review (see `.forge/`).

## 4. Add an API endpoint
File: `src/worker.js`.

1. Add the route; JSON responses use `json()` (adds CORS). Decide the cache rule: healthy vs degraded.
2. Test in `test/worker.test.mjs`, including a failure case. A cache failure must never cause a 500.
3. Document it in `public/docs/index.html` and the README architecture chart.

## 5. Change page copy or Lab content
1. Every factual sentence needs a source or the word UNVERIFIED (public posting gate).
2. No forbidden strings (ADR-0002). `test/content.test.mjs` checks the known ones.
3. Bulk edits across more than 3 files: write a dry-run script first (see `scripts/sitewide-sweep.mjs`) and get approval.

## 6. Add a token to the Lab's contract analysis
File: `public/lab/js/contracts-database.js`.

1. Get the address from two independent sources, then confirm bytecode exists: add it to `scripts/check-token-selectors.mjs`.
2. Cite only functions present in live bytecode: add them to `scripts/check-cited-functions.mjs` and save the output under `docs/evidence/`.
3. Add the address to `VERIFIED` in `test/content.test.mjs`.

## 7. Pull request checklist
- [ ] Feature branch used (never commit directly to `main`); commits are SSH-signed (`git commit -S`)
- [ ] Non-custodial architecture (rails, not vaults) and integer-only financial math (`uint256` / `bigint`, zero floats) preserved
- [ ] Failing test written first; `npm test` and `forge test` green (`npm run verify`)
- [ ] Facts sourced or labelled UNVERIFIED; no forbidden strings
- [ ] No secrets, keys, seeds or personal data committed ([SECURITY.md](SECURITY.md))
- [ ] Docs updated (README charts, docs page, CONTRIBUTING if a new pattern)
- [ ] Founder flags added for anything Kevan must decide
- [ ] No deploy in the PR; deploys follow `.forge/ship-receipt.md`
