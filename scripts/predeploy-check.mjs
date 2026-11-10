// Pre-deploy gate (FORGE Phase 6). Exits non-zero if anything that must be true before a
// production deploy is not. Run: node scripts/predeploy-check.mjs
import { readFileSync, existsSync } from "node:fs";
import { execSync } from "node:child_process";

const fails = [];
const ok = (m) => console.log("  ok   " + m);
const bad = (m) => { fails.push(m); console.log("  FAIL " + m); };

const cfg = readFileSync("wrangler.jsonc", "utf8");
const kv = (cfg.match(/"binding":\s*"REGISTRY",\s*"id":\s*"([^"]+)"/) || [])[1];
/^[0-9a-f]{32}$/.test(kv || "") ? ok("REGISTRY KV id is a real namespace id") : bad("REGISTRY KV id is not set to the live binding (wrangler.jsonc)");
/"name":\s*"xrplstables"/.test(cfg) ? ok("deploys in place to the existing xrplstables script") : bad("script name changed: would create a new Worker");

try { execSync("node --test \"test/**/*.test.mjs\"", { stdio: "pipe" }); ok("node tests pass"); } catch { bad("node tests failing"); }
try { execSync("forge test", { stdio: "pipe" }); ok("forge tests pass"); } catch { bad("forge tests failing"); }

const html = readFileSync("public/index.html", "utf8");
/\?v=20261110a/.test(html) ? ok("cache-buster bumped (sweep applied)") : bad("site-wide sweep not applied: browsers would keep the old site.js (run scripts/sitewide-sweep.mjs --apply after approval)");
/cdn-cgi\/content\?id=/.test(html) ? bad("Cloudflare-injected anchors still in mirrored HTML") : ok("no stale Cloudflare-injected anchors");

const status = execSync("git status --porcelain", { encoding: "utf8" }).trim();
status ? bad("uncommitted changes; deploy only from a clean commit") : ok("working tree clean");
existsSync(".forge/ship-receipt.md") ? ok("ship receipt present") : bad("no .forge/ship-receipt.md");

console.log(fails.length ? `\nBLOCKED: ${fails.length} check(s) failed.` : "\nREADY: all pre-deploy checks pass. Deploy needs Kevan's explicit go.");
process.exit(fails.length ? 1 : 0);
