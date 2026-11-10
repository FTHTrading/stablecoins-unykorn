# FORGE Phase 4 review — db2d2dd..e7efe52 (independent failure-path reviewer, 2026-11-10)

Saved verbatim in substance from the reviewer's report (the reviewer may not write report files). Tests it added: `test-sol-review/QsdReview.t.sol` (15), `test-sol-review/IsdHolyGrailReview.t.sol` (3), `test/review/live-review.test.mjs` (10), `test/review/forge-generator-review.test.mjs` (3).

**Verdict: BLOCK** (C-1 and the Important contract findings; the Worker alone would be merge-with-fixes).

Suites at review time: forge default 28/28 at e7efe52 (did not compile at b591cdf because published test copies sat in `src`; fixed in e7efe52); v1 profile 4/4; npm 26/26 on existing files.

## Critical
- **C-1** `QuantumShieldedDollar.sol` `transferWithQuantumProof` / `rotateQuantumCommitment`: the one-time pre-image is not bound to `to`/`amount`/`nextCommitment`. An attacker holding the broken ECDSA key (the stated threat model) sees Alice's reveal in the mempool and replaces it (same nonce) with `transferWithQuantumProof(attacker, all, P, attackerCommit)`: drains the account and takes over the commitment; the same on rotation is a permanent lockout. Public copy claiming mempool pre-images "cannot be used to front-run" was true only for the owner override. Tests: `test_FINDING_C1_*`, `test_FINDING_C1b_*`.

## Important
- **I-1** `burn()` lacks `notQuantumProtected`: ECDSA-only attacker burns the protected balance to 0. Test `test_FINDING_I1_*`.
- **I-2** Quota rule is cosmetic: owner/master minter can `configureMinter(self, huge)` then mint (QSD unbounded; ISD up to reserve cap). Tests `test_FINDING_I2_*`, `I2b`, `I2c`.
- **I-3** Partial node outage (node0 throws, node1 503, node2 non-full-history `txnNotFound`) reports all XRPL txs NOT_FOUND/failed, overrides a cached CONFIRMED, and the response is classed healthy and edge-cached 120 s. Tests `FINDING I-3a/b/c`.
- **I-4** `eth_call` answering `"0x"` crashed `/api/pilot` and `/api/proof` at b591cdf; fixed by response-shape checks in 7871706.
- **I-5** Forge generator: 8 of 32 feature combinations do not compile (wipe without blacklist references `isBlacklisted`). Test `FINDING I-5`.

## Minor
- QSD emergency override leaves attacker-installed roles and minters in place.
- QSD accepts a zero next commitment (silently drops protection).
- `initialize()` unguarded on direct deploy (QSD, HolyGrail); no `_disableInitializers`.
- Published test copies under `public/contracts/tests/` do not compile (imports), yet copy cites them.
- EVM receipt without `status` reads as FAILED; `validated:false` from the first XRPL node stops the walk.
- Money values via `Number()` (precision above 2^53 base units; UNVERIFIED that any value is near that).
- Last-good comment says "changed value triggers a write"; code does not.
- Single-node trust + write-once tx cache can pin one bad CONFIRMED answer (UNPROVEN).
- Generator emits setters for disabled roles; name/symbol not escaped (`*/` injection, digit-leading symbol).
- Build/dev artifacts committed: `out-v1/` (28 files), `.wrangler/` (7 files; KV sqlite holds 0 rows; no secrets).

## Held
Protected-account plain transfer/approve/transferFrom revert; commitments not overwritable; no owner setter for anyone's commitment; owner override commit-reveal holds against copied commits, leaked pre-images in reverted reveals, and pre-rotation commits; all role setters owner-only with two-step ownership (QSD, ISD, HolyGrail); ISD reserve gate binds; compliance-only seizure; live layer all-down → 8 unavailable, nulls; lgrNotFound everywhere → null; KV write throttling and write-once tx keys; degraded /api/proof cached 15 s; generated samples match regeneration; 24/32 generator combos compile; forbidden-strings grep 0 hits.

## Not verified by reviewer
Real nodes' history depth; real mempool (C-1 simulated with vm.prank); Cloudflare runtime (mocked); 7871706 only via I-4; 8edb18b not reviewed.

---
## Fix log (implementer, appended)
_(see below; each finding marked FIXED with the test that now passes, or ACCEPTED with reason)_

### Fix log — 2026-11-10 (round 2)
| Finding | Status | Proof |
|---|---|---|
| C-1 mempool pre-image reuse (transfer) | FIXED — single-tx reveal removed; protected-account transfers are commit-reveal (`commitQuantumTransfer` / `executeQuantumTransfer`), commitment binds from/to/amount/preimage/next, 20-block delay, reveal submittable by any address | `test_reviewC1_mempoolPreimageCannotRedirectFunds` |
| C-1b rotation hijack | FIXED — rotation is a commit-reveal transfer with amount 0 | `test_reviewC1b_rotationCannotBeHijacked` |
| I-1 burn of protected balance | FIXED — `burn` has `notQuantumProtected` | `test_reviewI1_protectedAccountCannotBeBurned` |
| I-2 / I-2b / I-2c self-granted quota | FIXED — separation of duties in QSD, HolyGrail, ISD and Forge output: only the master minter configures minters; master minter ≠ owner (enforced at init, setMasterMinter, acceptOwnership); neither can be a minter. Residual: the master-minter key is the supply authority (as in USDC); should be a multisig | `test_reviewI2_*`, `test_reviewI2b_*`, `test_reviewI2c_*`, `test_noKeyCanGrantItselfAQuota`, `test_minterQuotaEnforcedAndNoSelfGrant` |
| I-3a/b/c partial outage | FIXED — not-found only when every node says so; cached CONFIRMED wins over not-found; `failed>0` responses cached 15 s | reviewer tests `FINDING I-3a/b/c` (now in `test/review/`) pass |
| I-4 `"0x"` crash | FIXED in 7871706 | `FINDING I-4` |
| I-5 generator combos | FIXED — wipe is only emitted with blacklist | `FINDING I-5`: 32/32 combinations compile |
| M override leaves attacker roles | FIXED — override resets master minter (to none), compliance and pauser (to new owner), invalidates all minters (epoch), pauses | `test_reviewM_overrideResetsAttackerRolesAndMinters` |
| M zero next commitment | FIXED | `test_reviewM_zeroNextCommitmentRejected` |
| M unguarded `initialize()` | FIXED — implementations locked in constructor (QSD, HolyGrail, Forge output); all tests deploy through the published TransparentUpgradeableProxy with atomic init | `test_reviewM_implementationCannotBeInitializedDirectly`, `test_implementationLocked`, `test_proxyCannotBeReinitialized` |
| M published tests don't compile | FIXED — `scripts/publish-tests.mjs` rewrites imports for the served layout; verified: 41/41 pass from a copy of `/contracts` | `public/contracts/tests/README.txt` |
| M receipt without status; validated:false stops walk | FIXED | `FINDING M-a`, `FINDING M-b` |
| M last-good comment | FIXED (comment now matches code) | — |
| M setters for disabled roles; unescaped name/symbol | FIXED — conditional setters; whitelist sanitiser; identifier prefixed if digit-leading | `FINDING M-c`, `FINDING M-d` |
| M build artifacts committed | FIXED — `out-v1/`, `.wrangler/` untracked and ignored | git |
| M `Number()` for money | ACCEPTED — current values are ≤ 5.001e10 base units, far below 2^53 ≈ 9.0e15; display-only | — |
| M single-node trust, write-once cache | PARTLY ADDRESSED — only `validated:true` XRPL answers and receipts with an explicit status are accepted; a single node's CONFIRMED is still trusted (cross-node quorum not implemented) | UNPROVEN residual |

Suites after round 2: `npm test` 39/39 (incl. reviewer's 13), `forge test` 45/45, `FOUNDRY_PROFILE=v1 forge test` 4/4. Reviewer's original Solidity tests targeted the removed single-tx API; preserved in `review-archive/` and restated in `test-sol/`.

### Review round 2 (e7efe52..b7fa815): BLOCK — findings and fixes (round 3, 2026-11-10)
| Finding | Status | Proof |
|---|---|---|
| R2-A (Critical) reverted reveal leaks pre-image → keyless takeover (pause / blacklist / typo mid-delay) | FIXED — after commitment + pre-image verify, reveal never reverts: pre-image always consumed (rotation), failed transfer recorded as `QuantumTransferSkipped`; zero next → `QUANTUM_LOCKED`. Residual (documented in header): a reveal failing the commitment checks still exposes calldata; clients must only reveal aged commitments | `test_reviewR2A_pauseMidDelay_noKeylessTakeover`, `..._recipientBlacklistedMidDelay_...`, `..._insufficientBalance_...` |
| R2-B pre-image alone moves funds | FIXED — commitments keyed by (hash, committer); only the account's own commitment counts (ECDSA factor) | `test_reviewR2B_preimageAloneCannotMoveFunds` |
| R2-C owner key alone controls supply via instant setMasterMinter | FIXED — `setMasterMinter` replaced by `proposeMasterMinter` + `executeMasterMinterChange` with 48 h timelock in QSD, HolyGrail, ISD, Forge template. Residual: owner can still change the master minter after 48 h of public notice (monitoring required) | `test_reviewR2C_*` (QSD, HG, ISD, Forge) |
| R2-D premature public claim of passing review | FIXED — sentence removed from /proof; copy now states tests exist per finding, no pass claim | content |
| R2-M minter can become owner / master minter | FIXED — `acceptOwnership` and master-minter proposal/execution reject minters (all 4) | `test_reviewR2M_*` |
| R2-M-L1 malformed XRPL answer renders obligations 0 | FIXED — gateway_balances/account_info require `validated:true` (+ index/account_data) | `test/review2/live-review2.test.mjs` `R2-M-L1` passes; real-node smoke 8/8, 50,010 |
| R2-M one real FAILED tx caps cache at 15 s | ACCEPTED — no tx is failed today; revisit if one is added | — |
| R2-M commitments never expire; commit spam | ACCEPTED — per-committer keys make spam self-only; no exploit found | — |

Suites after round 3: `npm test` 48/48 (incl. reviewer rounds 1+2), `forge test` 55/55, v1 4/4, published copies 51/51 from the served layout.

### Review round 3 (b7fa815..e43c72b): MERGE-WITH-FIXES — fixes (2026-11-10)
| Finding | Status | Proof |
|---|---|---|
| M-1 rotation to the same commitment leaves the public pre-image live | FIXED — unchanged next commitment locks (QUANTUM_LOCKED) | reviewer `test_FINDING_M_rotationToSameCommitmentLeavesPublicPreimageLive` passes; `test_reviewR3M1_sameCommitmentRotationLocks` |
| M-2 lock sentinel accepted as registration | FIXED — rejected | reviewer `test_FINDING_M_registerAcceptsLockSentinel`; `test_reviewR3M2_*` |
| M-3 pending master-minter proposal survives ownership handover | FIXED in QSD, HolyGrail, ISD, Forge template — `acceptOwnership` clears it | reviewer tests (3 files) pass; `test_reviewR3M3_*` |
| Reviewer HELD tests `test_HELD_pendingMasterMinterBecomesOwnerOrMinter_executeReverts`, `test_HELD_reproposeAndMinterOrOwnerTargets_hgAndIsd` | Still hold; now revert earlier with "No pending master minter" (proposal cleared on handover) instead of the expected reason string | expected-reason mismatch only |
| Design limits (liveness under ECDSA compromise; no override in HG/ISD; owner can seize instantly; timelock is a delay) | OPEN for Kevan — founder flag F-8 | — |
