# Task 1 — Fix the stablecoins.unykorn.ai proof layer and content after the 2026-11-09 external review

```
FORGE-CLASS: entity=UnyKorn LLC
             sec=HIGH
             claims=REGULATED
             custody=NONE
             hearth=NONE
             chain=READ
             surface=PUBLIC
```
Routing: FULL FORGE (sec=HIGH, claims=REGULATED, surface=PUBLIC). Brief written retroactively on 2026-11-10 from Kevan's instruction "proceed" on the two-pass review; the source did not exist on disk, so the work began by mirroring the live site.

## What / why
The site's pitch is "verify us", but /proof showed 0/8 confirmed and 0 AET because rate-limited/dead RPC nodes were reported as zero or failed. A second pass found fabricated token addresses, wrong function names, security holes in the published reference contracts, and regulatory misstatements. Kevan also asked to drop the XRPL-only framing: the system is for all stablecoins.

## In scope
Worker live reads (`/api/proof`, `/api/pilot`, `/api/market`), front-end live widgets, Lab content (contracts, jurisdictions, codex, Basel, ISO, Forge), page copy errors, published reference contracts (QSD, HolyGrail, ISD, Forge template), branding rename (dry run only, needs approval).

## Out of scope
Redeploying any on-chain contract; changing the deployed AET-USD/oracle/vault; the FTH co-brand decision; genesis402 / btc402 / chain.unykorn.ai (separate session).

## Acceptance criteria
1. A chain read that fails on every node shows "unavailable" (or last-verified value with timestamp), never 0 or "failed".
2. /proof reads 8/8 and 50,010 AET against real nodes.
3. Every token address and function name in the Lab matches live Ethereum bytecode (scripted check, evidence saved).
4. Every review finding is fixed or explicitly flagged; regression tests cover them.
5. Contract fixes proven by tests that fail on v1 and pass on v2; v1 sources stay published with their original hashes.
6. No forbidden ADR-0002 string on any page.
7. Nothing deploys without Kevan's explicit go.

## Security properties (each exercised by a test)
- QSD: protected account cannot transfer/transferFrom/approve without pre-image; commitment cannot be overwritten; override cannot be front-run; owner cannot mint outside quota; roles rotatable; two-step ownership.
- HolyGrail / Forge output: all roles rotatable only by owner; two-step ownership; compiles.
- ISD: owner and master minter cannot mint outside quota; reserve gate still applies.
- Worker: outage never renders as 0; cache failure never 500s; malformed node answers skipped.

## Claims touched
"8/8 confirmed", "50,010 AET", market supply $293.7B (DefiLlama, 10 Nov 2026), "28 published Foundry tests", "14 self-reported", "unaudited", "not deployed".
