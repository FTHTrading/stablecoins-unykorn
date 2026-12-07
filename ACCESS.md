# Access, licensing, and deployment policy

This repository is an **open-source MIT reference implementation** published by **UnyKorn LLC** (Wyoming).

## Public source license
- All source code, the Settlement Lab, documentation, and published reference contracts in this repository are publicly licensed under the [MIT License](LICENSE).
- Anyone may view, fork, clone, study, and submit pull requests in accordance with [LICENSE](LICENSE) and [CONTRIBUTING.md](CONTRIBUTING.md).

## Contribution requirements
1. **Feature branches and pull requests.** Direct commits to `main` are disallowed; all changes arrive via pull requests from feature branches or forks.
2. **SSH-signed commits and passing CI.** Commits must be cryptographically signed (`git commit -S`) and all required CI checks (`npm run verify`, including Foundry tests, Node tests, forbidden-string checks, and secret-hygiene checks) must pass before merge.
3. **Architectural invariants.** Changes must preserve integer-only financial arithmetic (`uint256` / `bigint`), non-custodial rails-not-vaults design, and source attribution rules in [CONTRIBUTING.md](CONTRIBUTING.md).
4. **Secrets never enter git.** Never commit private keys, API tokens, seeds, `.env` files, or `.dev.vars` files. Report security issues following [SECURITY.md](SECURITY.md).

## Owner-gated production deployments
- While the source code is open-source under MIT, **live production deployments** to `stablecoins.unykorn.ai` (Cloudflare Worker `xrplstables`, production DNS, KV namespaces, and release approvals) remain strictly **owner-gated** by UnyKorn LLC / Kevan Burns.
- Pull requests must not trigger production deployments or modify deployment credentials. Production releases follow the owner-approved gate in `.forge/ship-receipt.md`.
