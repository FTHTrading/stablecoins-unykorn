# Founder Flags — Kevan sign-off required (stablecoins.unykorn.ai, task 1)

Never edit a flag's text; append the decision under it, dated and initialled.

## OPEN

### F-1 (BLOCKS: deploy) — Approve the site-wide sweep
**Question:** Apply `scripts/sitewide-sweep.mjs --apply` (124 token-level replacements across 19 files)?
**What it does:** rename "XRPL Stables" → "UnyKorn Stablecoins" in titles and logo small-caps (45), remove 19 stale Cloudflare-injected hidden anchors that were captured by the mirror, bump the asset cache-buster `?v=20260917c` → `?v=20261110a` (57) so browsers load the fixed `site.js`.
**Evidence:** every file, line, before and after in `docs/sweep-dry-run.md`. HEARTH Rule 2 requires your approval of this dry run.
**Recommendation:** approve. Without the cache-buster, returning visitors keep the old `site.js` for up to an hour.

### F-2 (does not block) — FTH Trading co-brand footer
**Question:** Keep the "Brought to you by FTH Trading, a product of FutureTech Holding Company" band on all 20 pages, or make the site UnyKorn LLC only?
**Why it matters:** the reviewer read it as inconsistent branding; the insights describe FTH Trading as the capital partner, so it may be intentional. It is an entity-boundary decision (FORGE founder flag).
**Recommendation:** your call. Nothing was changed.

### F-3 (does not block) — Lab voice briefing removed
**What changed:** the "Play Voice Briefing" control was removed for tone. The audio (362,592 B, sha256 `e7ffeea6…0623`) was never reviewed by us or the reviewer and is saved at `archive/removed-2026-11-10/intro_briefing.mp3`. Reversible.

### F-4 (BLOCKS: deploy) — Deploy go and the REGISTRY KV id
**Question:** Go to redeploy the `xrplstables` Worker (see `.forge/ship-receipt.md`)?
**Blocker:** the local wrangler login expired (2026-03-25), so the id of the live REGISTRY KV namespace could not be read. `scripts/predeploy-check.mjs` refuses to deploy until it is set, so `/register` data can't be cut off. Per the operating model, the Cloudflare write should run from the Operator session.

### F-5 (does not block) — Market figure source
The homepage headline changes from $302.1B (Stablecoinbeat, 16 Sep) to $293.7B (DefiLlama, read live). Trackers differ by method; the review cited $313–322B from other trackers. The page now states the source and that trackers differ. Confirm DefiLlama as the single live source.

### F-6 (does not block) — The 14/14 adversarial suite
`test/adversarial_institutional_test.js` is cited on /proof but was not found on disk or on the site. /proof now labels the 14 results "self-reported until published" and leads with the 28 published Foundry tests. Publish the original file if you have it.

## RESOLVED

### F-1 — Approve the site-wide sweep
Resolution 2026-11-10 (Kevan, in chat): "i approve proceed". Applied `node scripts/sitewide-sweep.mjs --apply`: 124 replacements, identical to the dry run (`docs/sweep-dry-run.md`).
