# Task 1 report — stablecoins.unykorn.ai fixes (2026-11-10)

Status labels: code changes **TESTED (local)**; production **NOT DEPLOYED**.

## Built
| Area | Change | Evidence |
|---|---|---|
| Live proof (P0) | Multi-node XRPL (xrpl.ws, xrplcluster, xrpl.link) and Polygon (drpc, 1rpc, publicnode) fallback; rate-limit/null/malformed answers skipped; failure = null + error, never 0; confirmed txs cached once in KV; account state last-good every ≥15 min; degraded responses cached 15 s; cache failure never 500s | `test/live.test.mjs` (15), `test/worker.test.mjs` (2); local `/api/proof` 8/8 |
| Live widgets | One `/api/pilot` read per page; "unavailable"/stale states; ledgerIndex now returned | Browser check on `/` |
| Market | `/api/market` reads DefiLlama live; homepage KPIs hydrate from it | `test/market.test.mjs` (3) |
| Lab contracts | 3 fabricated addresses fixed (USDT, BUIDL, **and USDS**, which the review had marked correct); 4 non-existent functions removed; every cited function verified in live bytecode | `scripts/check-*.mjs`, `docs/evidence/*.jsonl`, `test/content.test.mjs` |
| Content | All P1 items in both review passes; plus: fabricated ISO DTI codes, "Group 1b Compliant" ISO output, "guaranteed" claims, implied licensed-issuer partnerships, forbidden vendor name on /industry | `test/content.test.mjs` |
| Contracts | QSD: transfer bypass, commitment overwrite (new finding), mempool front-run, owner quota; HolyGrail: did not compile (new finding), frozen roles; ISD: owner quota bypass; Forge template: frozen roles | 28 Foundry tests green; 4 exploit tests prove the attacks worked on v1 |
| Provenance | v1 sources archived with original hashes (match /proof's published hashes); hash table rebuilt; tests published | `public/contracts/archive/`, `public/contracts/tests/` |

## Deviations from the review
- USDS address was also fabricated (review said correct). Verified via CoinGecko + bytecode.
- The FTH band is on all 20 pages, not only /lab; left unchanged (F-2).
- Market: DefiLlama shows $293.7B, below both the old $302.1B and the review's $313–322B; used the live source with method note (F-5).
- UK BoE text kept non-numeric; the review's 40/60 split was itself hedged.

## Open (not done)
- Site-wide rename/cache-buster sweep: dry run only (F-1).
- Deploy: blocked on F-1 and F-4 (REGISTRY KV id; wrangler login expired).
- Independent failure-path review: see `.forge/review-db2d2dd..HEAD.md`.
- 14/14 legacy suite unpublished (F-6).
- `initialize()` on QSD/HolyGrail is unprotected if a proxy is deployed without atomic init (reference designs; noted for any future deploy).

## Not claimed
No audit. No contract was deployed or changed on-chain. The live site is unchanged.
