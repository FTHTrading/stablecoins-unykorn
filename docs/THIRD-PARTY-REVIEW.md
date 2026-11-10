# Third-party review: what an outside team finds missing

Perspective: a bank, issuer, auditor or integrator who receives this repository and tries to run, verify and build on it with no help from us. Performed 2026-11-10 from a fresh clone (Node 24, Foundry 1.6 nightly, solc 0.8.24).

**Legend:** 🔴 blocks a third party · 🟠 important gap · 🟡 should add · 🟢 already in place

## What worked from a fresh clone

| | Item | Evidence |
|---|---|---|
| 🟢 | `npm test`: 68/68 pass | fresh clone, 2026-11-10 |
| 🟢 | `forge test`: 58/58 pass; `FOUNDRY_PROFILE=v1 forge test`: 4/4 exploit reproductions | fresh clone |
| 🟢 | Live chain reads reproduce: 8/8 confirmed, 50,010 AET, bytecode 8,535 / 2,143 / 3,592 B | `npm run smoke` |
| 🟢 | Token addresses and function names in the Lab are checkable | `scripts/check-token-selectors.mjs`, `scripts/check-cited-functions.mjs` |
| 🟢 | Every regulatory statement is sourced or marked UNVERIFIED | `public/data/regulation.json`, `test/compliance.test.mjs` |
| 🟢 | Pre-deploy gate refuses an unsafe deploy | `scripts/predeploy-check.mjs` |

## Gaps

### 1. Run and reproduce
| | Gap | Why a third party cares | Add |
|---|---|---|---|
| 🔴 | No README, setup guide or architecture overview (before this commit) | Cannot tell what the system is or how to run it | `README.md` with TOC, flowcharts and quick start (added in this commit) |
| 🟠 | Toolchain not pinned (Node, Foundry, solc, wrangler) | Results drift between machines | `.nvmrc`, `foundry.toml` solc pin (present), wrangler as a pinned devDependency + lockfile |
| 🟠 | No CI | No independent signal that `main` is green | GitHub Actions running Node, Foundry and content tests (added in this commit) |
| 🟡 | `lib/forge-std` vendored rather than a pinned submodule | Supply-chain provenance | Convert to a submodule pinned to a tag, or record its commit hash |
| 🟡 | Generator compile test silently skips without `forge` on PATH | A green run can hide an uncompiled generator | Make CI fail if `forge` is missing |

### 2. Proof and verifiability
| | Gap | Why | Add |
|---|---|---|---|
| 🔴 | Deployed AET-USD bytecode does not match any published source | A diligence team cannot verify the live token's behaviour | Publish the exact deployed source + compiler settings, or redeploy from the published source and verify on Polygonscan |
| 🔴 | Vault (`0xC0f7…`) source not published | Same | Publish and verify, or remove from the proof page |
| 🟠 | Legacy 14/14 suite (`adversarial_institutional_test.js`) not available | A cited result that cannot be rerun | Publish it or drop the citation |
| 🟠 | Live layer trusts the first valid node answer | One lying node can fake a confirmation | Quorum of 2 independent nodes for CONFIRMED, plus signed-response archives |
| 🟡 | Proof results are not anchored | Cannot prove what the page showed at a given time | Hash `/api/proof` daily and anchor it (record protocol) |

### 3. Contracts and security
| | Gap | Why | Add |
|---|---|---|---|
| 🔴 | No independent audit | Required by any institution before use | External audit of QSD, ISD, HolyGrail and the Forge template |
| 🟠 | No static analysis or fuzzing in CI | Regressions slip in | Slither + Foundry invariant/fuzz runs in CI |
| 🟠 | Design limits accepted but not mitigated (see `.forge/founder-flags.md` F-8) | Owner can seize instantly; HG/ISD lack emergency override | Timelock or multisig on seize; add override to HG/ISD or document the governance answer |
| 🟠 | Deployment scripts assume single keys | Production needs multisig owners and master minter | Safe-based deploy scripts; role setup checklist |
| 🟡 | No formal threat model document | Reviewers re-derive it | `docs/THREAT-MODEL.md` (STRIDE per trust boundary) |

### 4. Compliance and regulation
| | Gap | Why | Add |
|---|---|---|---|
| 🟠 | Regulatory dataset not reviewed by counsel (F-7); 13 items UNVERIFIED | Regulated claims | Counsel sign-off per regime; record reviewer and date in the dataset |
| 🟠 | No change log or staleness alarm on the dataset | Law changes; pages silently age | `asOf` per item, CI warning when older than 90 days, CHANGELOG |
| 🟠 | No Travel Rule message support (IVMS 101) | Required for transfers between VASPs | IVMS 101 payload builder next to the ISO 20022 one |
| 🟡 | ISO 20022 output not validated against XSD or CBPR+/FedNow usage guidelines | "Well-formed" is not "valid" | XSD validation in CI with the official schemas |
| 🟡 | DTIs are placeholders | Real messages need registered DTIs | Look up and store DTIs from the DTI Foundation registry |
| 🟡 | No sanctions-screening integration point | Blacklist is manual | Webhook/adapter interface for a screening provider (vendor chosen under contract) |

### 5. Multi-chain scope ("the system for all of them")
| | Gap | Why | Add |
|---|---|---|---|
| 🟠 | Live proof covers XRPL and Polygon only | Multi-chain claim | Chain adapters for Ethereum, Base, Solana, Stellar with the same null-not-zero rules |
| 🟠 | Forge generates EVM only | XRPL issuance (trust lines, clawback, MPT) is documented but not generated | XRPL issuance config builder in the Forge |
| 🟡 | Market data tracks USD-pegged only | EUR/other pegs matter under MiCA | Include non-USD pegs from the same source |

### 6. Operations
| | Gap | Why | Add |
|---|---|---|---|
| 🟠 | Deploy depends on one person's local Cloudflare login (worked on 2026-11-10 after refresh) | Nobody else can ship or roll back | Scoped Cloudflare API token in CI secrets; deploy job gated on manual approval |
| 🟠 | No monitoring or alerting | An RPC outage or 0/8 regression goes unnoticed | Uptime + `/api/proof` summary probe with alerts; DORA metrics |
| 🟠 | No runbooks | Incident response is ad hoc | Runbooks: RPC outage, wrong data on /proof, key compromise, rollback |
| 🟡 | No API versioning or OpenAPI spec | Integrators need a stable contract | `/api/v1/*`, `openapi.yaml` |

### 7. Data and privacy
| | Gap | Why | Add |
|---|---|---|---|
| 🟠 | `/register` stores names, emails, phone numbers with no published privacy notice or retention period | GDPR/CCPA exposure | Privacy notice, retention policy, deletion endpoint |
| 🟡 | Admin listing uses a single bearer token | Weak access control for PII | Cloudflare Access in front of `/api/admin/*` |

### 8. Access and sharing
| | Gap | Why | Add |
|---|---|---|---|
| 🔴 | Code lived only in a temporary session folder | Loss of work | Private repository (this commit) |
| 🟠 | No access policy | Uncontrolled sharing | `ACCESS.md`: private by default, read-only grants by Kevan only, time-boxed, logged (added) |

## Priority order
1. Private repo, README, CI, access policy (done in this commit).
2. Deploy path: scoped token + gated deploy job; then ship the pending fixes.
3. Verifiability: publish or redeploy AET-USD and the vault from verified source.
4. Independent audit; Slither and fuzzing in CI.
5. Counsel review of the regulatory dataset; staleness alarm.
6. Monitoring and runbooks.
7. Multi-chain adapters and the XRPL issuance builder; IVMS 101.
