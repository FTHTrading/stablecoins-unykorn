# UnyKorn Stablecoins

![license](https://img.shields.io/badge/license-MIT-blue)
![status](https://img.shields.io/badge/production-LIVE%20(4449efc2)-brightgreen)
![node tests](https://img.shields.io/badge/node%20tests-68%2F68-brightgreen)
![foundry tests](https://img.shields.io/badge/foundry%20tests-58%2F58-brightgreen)
![audit](https://img.shields.io/badge/external%20audit-NONE-red)
![entity](https://img.shields.io/badge/owner-UnyKorn%20LLC%20(Wyoming)-blue)

Source for **stablecoins.unykorn.ai**: a multi-chain stablecoin reference hub, live on-chain proof layer, Settlement Lab (jurisdiction-aware contract generator, Basel SCO60 explorer, ISO 20022 builder) and the published reference contracts. Served by the Cloudflare Worker `xrplstables`.

> **Open-source MIT reference repository** under UnyKorn LLC ([LICENSE](LICENSE)). Forks and pull requests follow [CONTRIBUTING.md](CONTRIBUTING.md); live deployments to `stablecoins.unykorn.ai` remain owner-gated (see [ACCESS.md](ACCESS.md)).
> Regulatory content is a research summary, **not legal advice**.

---

## Table of contents

1. [Status at a glance](#1-status-at-a-glance)
2. [Colour legend](#2-colour-legend)
3. [Architecture](#3-architecture)
4. [How the live proof layer reads the chains](#4-how-the-live-proof-layer-reads-the-chains)
5. [Settlement Lab: jurisdictions, Basel, ISO](#5-settlement-lab-jurisdictions-basel-iso)
6. [Reference contracts and the post-quantum commit-reveal flow](#6-reference-contracts-and-the-post-quantum-commit-reveal-flow)
7. [Repository map](#7-repository-map)
8. [Quick start](#8-quick-start)
9. [Ways to add to the system](#9-ways-to-add-to-the-system)
10. [Change and release process](#10-change-and-release-process)
11. [Access and sharing](#11-access-and-sharing)
12. [Known gaps](#12-known-gaps)
13. [Reference documents](#13-reference-documents)

---

## 1. Status at a glance

| Area | Status | Notes |
|---|---|---|
| Live proof layer (`/api/proof`, `/api/pilot`) | [GREEN] **REAL** | Live since 2026-11-10: 8/8 confirmed, 50,010 AET, read on the edge from Ripple s1/s2, drpc and QuickNode. |
| Market data (`/api/market`) | [GREEN] **TESTED** | Live DefiLlama read, last-good fallback, dated snapshot. |
| Regulatory dataset (`/api/regulation`) | [YELLOW] **TESTED, counsel review pending** | 8 regimes; 13 items UNVERIFIED (founder flag F-7). |
| Settlement Lab | [GREEN] **TESTED** | Verified contract surfaces, SCO60 Basel, ISO 20022, jurisdiction-aware Forge. |
| Reference contracts (QSD, HolyGrail, ISD) | [YELLOW] **TESTED, NOT AUDITED, NOT DEPLOYED** | Three independent review rounds; 58 Foundry tests. |
| Pilot tokens AET / AET-USD | [BLUE] **REAL (pilot)** | Mainnet; not a regulated stablecoin; deployed AET-USD bytecode ≠ published source. |
| Production deploy | [GREEN] **REAL** | Version 4449efc2 (2026-11-10); rollback target dbaab501. See `.forge/ship-receipt.md`. |

## 2. Colour legend

| Colour | Meaning (honesty labels) |
|---|---|
| [GREEN] | REAL or TESTED: running and verified by a test or a served check |
| [YELLOW] | TESTED with an open caveat (review, counsel, audit) |
| [BLUE] | REAL pilot on mainnet, explicitly not a product |
| [ORANGE] | Important gap |
| [RED] | Blocker / NOT DEPLOYED |
| [GREY] | SIMULATED or ILLUSTRATIVE (Lab sandbox, ISO messages, DTIs) |

Flowchart colours: **blue** = our code · **green** = external public data · **amber** = storage · **red** = a gate that needs Kevan.

## 3. Architecture

```mermaid
flowchart LR
  U([Visitor / integrator]) --> W[Cloudflare Worker<br/>xrplstables]
  W --> A[("Static assets<br/>public/")]
  W --> P["/api/proof · /api/pilot<br/>src/live.js"]
  W --> M["/api/market<br/>src/market.js"]
  W --> R["/api/regulation<br/>data/regulation.json"]
  W --> G["/api/register"]
  P --> X1((XRPL nodes<br/>s2/s1.ripple.com · xrpl.ws · xrplcluster · xrpl.link))
  P --> X2((Polygon nodes<br/>drpc · QuickNode · 1rpc · publicnode))
  M --> D((DefiLlama))
  P <--> K[(KV REGISTRY<br/>last-good + tx cache)]
  G --> K
  classDef ours fill:#dbeafe,stroke:#1d4ed8,color:#0b1b33;
  classDef ext fill:#dcfce7,stroke:#15803d,color:#052e16;
  classDef store fill:#fef3c7,stroke:#b45309,color:#451a03;
  class W,P,M,R,G ours;
  class X1,X2,D ext;
  class A,K store;
```

## 4. How the live proof layer reads the chains

```mermaid
flowchart TD
  S[Read requested] --> N1{Node 1 answers<br/>validated & well-formed?}
  N1 -- yes --> OK[Use answer<br/>save last-good ≤ every 15 min<br/>cache confirmed tx once]
  N1 -- busy / error / pruned / malformed --> N2{Node 2?}
  N2 -- yes --> OK
  N2 -- no --> N3{Node 3?}
  N3 -- yes --> OK
  N3 -- no --> C{KV last-good<br/>or confirmed tx?}
  C -- yes --> ST[Show value marked STALE<br/>with lastVerifiedAt]
  C -- no --> UN[Show UNAVAILABLE<br/>never 0, never FAILED]
  classDef good fill:#dcfce7,stroke:#15803d;
  classDef warn fill:#fef3c7,stroke:#b45309;
  classDef bad fill:#fee2e2,stroke:#b91c1c;
  class OK good; class ST warn; class UN bad;
```

Not-found counts only when **every** node says not-found; a transaction already seen confirmed stays confirmed. Healthy responses are edge-cached 60–120 s, degraded ones 15 s. From the Cloudflare edge, Ripple s1/s2 are tried first because the xrpl.ws/xrplcluster/xrpl.link cluster rate-limits Cloudflare's shared IPs.

## 5. Settlement Lab: jurisdictions, Basel, ISO

```mermaid
flowchart LR
  B[Builder picks token settings<br/>+ target jurisdictions] --> AJ["applyJurisdictions<br/>data/regulation.json"]
  AJ -->|"required controls (e.g. GENIUS 4(a)(6)(B): freeze + seize)"| L[Toggles switched on & locked]
  AJ -->|recommended controls off| WN[Warnings]
  L --> SOL[Solidity reference contract<br/>NOT AUDITED]
  AJ --> CL[Compliance checklist<br/>every obligation + source<br/>UNVERIFIED flagged]
  SOL --> BA[Basel SCO60 explorer<br/>Group 1b / 2a / 2b · 1%/2% Tier 1 limits]
  SOL --> ISO[ISO 20022 builder<br/>pacs.008 · camt.053 · LEI MOD 97-10]
  classDef ours fill:#dbeafe,stroke:#1d4ed8;
  classDef gate fill:#fee2e2,stroke:#b91c1c;
  class B,AJ,L,SOL,CL,BA,ISO ours; class WN gate;
```

| Regime | On-chain controls required | Source type |
|---|---|---|
| US — US GENIUS Act | freeze (blacklist) + seize/burn (wipe) | primary |
| EU — EU MiCA (EMT) | none mandated (blacklist, pause recommended) | primary |
| UK — UK FCA | none mandated | primary (details UNVERIFIED) |
| SG — Singapore MAS | none mandated | secondary |
| HK — Hong Kong | none mandated | secondary |
| AE — UAE CBUAE | none mandated | secondary |
| JP — Japan FSA | none mandated | secondary |
| CH — Switzerland FINMA | none mandated | UNVERIFIED |

## 6. Reference contracts and the post-quantum commit-reveal flow

```mermaid
sequenceDiagram
  autonumber
  participant A as Account (ECDSA key)
  participant C as QuantumShieldedDollar
  participant R as Any relayer
  A->>C: commitQuantumTransfer(hash(from,to,amount,preimage,next))
  Note over C: stored per committer, reveals nothing
  Note over A,R: wait ≥ 20 blocks
  R->>C: executeQuantumTransfer(from,to,amount,preimage,next)
  C->>C: check aged commit by `from` + preimage
  C->>C: ALWAYS rotate commitment (never revert after this point)
  alt transfer allowed
    C-->>R: Transfer + QuantumTransferExecuted
  else paused / blacklisted / insufficient
    C-->>R: QuantumTransferSkipped (pre-image still consumed)
  end
```

Both factors are required: the account's signature (commit) and the one-time pre-image (reveal). Master-minter changes take a 48-hour timelock in every contract; owner, master minter and minters are separate keys. Details and limits: [`.forge/review-db2d2dd..e7efe52.md`](.forge/review-db2d2dd..e7efe52.md), [`.forge/founder-flags.md`](.forge/founder-flags.md).

## 7. Repository map

| Path | Colour | What it is |
|---|---|---|
| `src/` | [BLUE] | Worker: `worker.js` (routing), `live.js` (chain reads), `market.js` (market data) |
| `public/` | [BLUE] | Site and Lab served as static assets |
| `public/data/regulation.json` | [YELLOW] | Sourced regulatory dataset (served at `/api/regulation`) |
| `public/contracts/` | [YELLOW] | Reference contracts; `archive/` = originals with first-published hashes; `tests/` = published tests |
| `test/` | [GREEN] | Node tests (live layer, market, worker, content, compliance, reviewer suites) |
| `test-sol/` | [GREEN] | Foundry tests for the current contracts and Forge output |
| `test-sol-v1/` | [GREEN] | Exploit reproductions against the archived originals (`FOUNDRY_PROFILE=v1`) |
| `test-sol-review2/`, `test-sol-review3/`, `review-archive/` | [GREY] | Independent reviewer tests kept as evidence |
| `scripts/` | [BLUE] | Selector checks, sweep, hash table, publish-tests, pre-deploy gate, smoke |
| `docs/` | [DOC] | Evidence, sweep dry run, third-party review |
| `.forge/` | [DOC] | FORGE brief, report, reviews, founder flags, ship receipt |
| `archive/` | [GREY] | Removed assets kept for rollback |

## 8. Quick start

Requires Node 24+, Foundry (solc 0.8.24 is fetched automatically).

```bash
npm run verify                   # one-click: Foundry (current + v1), Node tests, forbidden strings, README check
npm test                         # live layer, market, worker, content, compliance (87 tests)
forge test                       # contracts + Forge output (58 tests)
FOUNDRY_PROFILE=v1 forge test    # exploit reproductions on the original sources (4)
npm run smoke                    # real-node read of the proof layer
npx wrangler@4.90.0 dev --local --compatibility-date 2026-05-01  # local site at http://localhost:8787
node scripts/predeploy-check.mjs # deploy gate (must say READY)
```

## 9. Ways to add to the system

Step-by-step guides are in [CONTRIBUTING.md](CONTRIBUTING.md). Summary:

```mermaid
flowchart LR
  I[Idea / issue] --> CL{What are you adding?}
  CL --> J["Jurisdiction<br/>data/regulation.json"]
  CL --> CH["Chain<br/>src/live.js adapter"]
  CL --> CT["Contract<br/>public/contracts + test-sol"]
  CL --> EP["API endpoint<br/>src/worker.js"]
  CL --> PG["Page / copy<br/>public/*.html"]
  J & CH & CT & EP & PG --> T[Failing test first]
  T --> PR[Pull request<br/>CODEOWNERS review]
  PR --> G{{Kevan gate:<br/>regulated claims · keys · deploy}}
  classDef gate fill:#fee2e2,stroke:#b91c1c;
  class G gate;
```

| To add | Where | Must include |
|---|---|---|
| A jurisdiction | `public/data/regulation.json` | Source URL + `sourceType` per item, or `verified:false`; `forge.required` only if the law mandates the capability |
| A chain | `src/live.js` | Node list with fallback, `accept()` shape check, null-not-zero test |
| A contract | `public/contracts/` | Foundry failure-path tests in `test-sol/`; header says NOT AUDITED |
| An API endpoint | `src/worker.js` | Test in `test/worker.test.mjs`; CORS; cache rule |
| Page copy | `public/` | Passes `test/content.test.mjs` and the ADR-0002 forbidden-strings check |

## 10. Change and release process

```mermaid
flowchart LR
  BR[Branch] --> RED[Failing test] --> GRN[Fix until green] --> RV[Independent review<br/>failure path exercised]
  RV --> FF{{Founder flags resolved<br/>by Kevan}}
  FF --> PD[predeploy-check READY] --> DG{{Kevan: deploy go}}
  DG --> DP[wrangler deploy] --> VS[Verify served URLs<br/>not the repo]
  VS -->|bad| RB[wrangler rollback]
  classDef gate fill:#fee2e2,stroke:#b91c1c;
  class FF,DG gate;
```

## 11. Access and sharing

Source code, the Settlement Lab, and the published reference contracts are publicly licensed under the [MIT License](LICENSE) (UnyKorn LLC). Forks and external pull requests follow [CONTRIBUTING.md](CONTRIBUTING.md) with SSH-signed commits and passing CI. Secrets never enter git ([SECURITY.md](SECURITY.md)), and live deployments to `stablecoins.unykorn.ai` remain owner-gated. See [ACCESS.md](ACCESS.md).

## 12. Known gaps

The full outside-in assessment is in [docs/THIRD-PARTY-REVIEW.md](docs/THIRD-PARTY-REVIEW.md). Top items: production deploy path, deployed AET-USD source verification, independent audit, counsel review of the regulatory dataset, monitoring and runbooks.

## 13. Reference documents

| Document | Purpose |
|---|---|
| [ACCESS.md](ACCESS.md) | Public MIT licensing, contribution rules, and deployment gating |
| [CONTRIBUTING.md](CONTRIBUTING.md) | How to add jurisdictions, chains, contracts, endpoints, copy |
| [SECURITY.md](SECURITY.md) | Reporting vulnerabilities; secrets rules |
| [docs/THIRD-PARTY-REVIEW.md](docs/THIRD-PARTY-REVIEW.md) | What an outside team finds missing |
| [.forge/](.forge/) | Brief, report, reviews, founder flags, ship receipt |
| [public/contracts/tests/README.txt](public/contracts/tests/README.txt) | How to run the published contract tests |

---
© 2026 UnyKorn LLC (Wyoming). Licensed under the [MIT License](LICENSE).
