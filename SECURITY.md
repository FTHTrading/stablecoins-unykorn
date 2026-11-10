# Security

## Reporting
Report suspected vulnerabilities privately to Kevan Burns (repository owner). Do not open a public issue, and do not share details outside this repository.

## Secrets
- Never commit keys, seeds, mnemonics, API tokens, `.env` files, wallet files or personal data.
- Cloudflare secrets (for example `ADMIN_TOKEN`) live only in Cloudflare (`wrangler secret put`), never in `wrangler.jsonc`.
- If a secret is committed by mistake: rotate it first, then remove it from history, then record the incident.

## Scope and status
- Reference contracts are **NOT AUDITED** and **NOT DEPLOYED**. Their tested properties and known limits are listed in `.forge/` and the contract headers.
- The live pilot tokens (AET, AET-USD) are proof-of-concept deployments, not a regulated stablecoin.
