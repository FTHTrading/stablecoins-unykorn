# Ship receipt — stablecoins.unykorn.ai

Status: **DEPLOYED 2026-11-10** on Kevan's go in chat ("awesome can you deploy to main siter").

| Version | Time (UTC) | What | Served check |
|---|---|---|---|
| dbaab501-89dc-4906-8a2a-6b63fe085340 | 2026-09-18 23:13 | Previous production (ROLLBACK TARGET) | — |
| 36bdcb58-2b6d-4091-ac27-f2f39ff0225e | 2026-11-10 ~05:42 | All fixes | Site, Lab, /api/regulation OK; XRPL reads unavailable on the edge (cluster quota) — shown as "unavailable", not 0 |
| f71dd1d4-433f-4949-9d41-c28f5fa7cce4 | 2026-11-10 ~05:51 | Ripple s1/s2 + QuickNode first | 8/8 confirmed; obligations null (s1/s2 omit `validated`) |
| 4449efc2-ae61-46ee-85f7-b2b45d59e5d1 | 2026-11-10 ~05:55 | Accept validated-ledger hash answers | **8/8 confirmed, 50,010 AET, unykorn.org, 1 NFT, supply 50,010, bytecode 8,535/2,143/3,592 B** (two reads 25 s apart); browser: /proof 8/8, / four live numbers + market $293.8B / 84.0%, site.js?v=20261110a |
| 2eee452e-4f01-44ce-989e-dac0d242dfda | 2026-11-10 ~06:20 | Insights (5 articles, hub, homepage, sitemap, SEO/JSON-LD), UnyKorn systems band + verified listings. Go: "Publish now" | 5 articles 200 with Article+Breadcrumb JSON-LD and og-card; hub title; sitemap +5; homepage Organization JSON-LD; band renders 6 systems + 5 badges in browser; /proof still 8/8, 50,010 AET |

Root cause found on the edge (probe with `wrangler dev --remote`): xrpl.ws, xrplcluster.com and xrpl.link share a per-IP hourly quota that Cloudflare's shared egress exhausts ("units quota 500000 per 3600s"); that is also why the old site showed 0/8.

Rollback: `npx wrangler@4.90.0 rollback dbaab501-89dc-4906-8a2a-6b63fe085340 --name xrplstables`

## What goes where
- Cloudflare Worker `xrplstables` (existing script, updated in place), serving `stablecoins.unykorn.ai` and `xrplstables.unykorn.ai`.
- Code: `src/worker.js`, `src/live.js`, `src/market.js`. Static assets: `public/` (47 mirrored files + og-card.png, contracts/archive, contracts/tests).
- Bindings kept: `ASSETS`, `REGISTRY` (KV, id must be filled from the live binding — F-4), secret `ADMIN_TOKEN` (untouched; secrets are not part of a deploy).
- Surface: PUBLIC.

## Pre-conditions (all enforced by `node scripts/predeploy-check.mjs`)
1. F-1 approved and `node scripts/sitewide-sweep.mjs --apply` run and committed.
2. F-4: REGISTRY KV id set in `wrangler.jsonc`.
3. Node tests and Foundry tests green; working tree clean.
4. Independent review (`.forge/review-db2d2dd..HEAD.md`) has no open Critical/Important finding.

## Deploy (from the Operator session, which drives the Cloudflare account)
```
npx wrangler@4.90.0 login
npx wrangler@4.90.0 deployments list --name xrplstables     # record the current version id for rollback
node scripts/predeploy-check.mjs
npx wrangler@4.90.0 deploy
```

## Rollback
`npx wrangler@4.90.0 rollback <previous-version-id>` restores the exact prior Worker version (code + assets). The pre-change state is also preserved as git commit `db2d2dd` (asset mirror).

## Verify served, not repo (run after deploy, from a clean client)
```
curl -s https://stablecoins.unykorn.ai/api/proof | jq '.summary, .accounts.xrpl.obligations, .accounts.polygon.code'
   # expect confirmed 8, unavailable 0; 50010; token 8535 / oracle 2143 / vault 3592
curl -s https://stablecoins.unykorn.ai/api/health | jq .service      # "UnyKorn Stablecoins API"
curl -s https://stablecoins.unykorn.ai/assets/site.js | grep -c "live-unavailable"   # 1+
curl -s https://stablecoins.unykorn.ai/lab/js/contracts-database.js | grep -c 0xdAC17F958D2ee523a2206206994597C13D831ec7   # 1
curl -sI https://stablecoins.unykorn.ai/contracts/archive/QuantumShieldedDollar.v1-2026-09-17.sol | head -1   # 200
curl -s https://stablecoins.unykorn.ai/api/regulation | jq '.regimes | length'   # 8
curl -s https://stablecoins.unykorn.ai/lab/js/forge-generator.js | grep -c applyJurisdictions   # 1+
```
Then open /proof, /, /lab/ in a browser and confirm 8/8, live numbers and the Lab addresses.

## Local verification already done (2026-11-10, `wrangler dev --local`)
- `/api/proof`: 8/8 confirmed, obligations 50,010, domain unykorn.org, bytecode 8,535 / 2,143 / 3,592 B.
- `/`: all four live widgets filled (incl. ledgerIndex), market $293.7B / 84.0% read live.
- `/lab/`: all six contract addresses render the verified values.
