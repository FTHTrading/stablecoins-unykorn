// Site-wide sweep (HEARTH Rule 2: >3 files needs an approved dry run).
//   node scripts/sitewide-sweep.mjs            -> dry run: writes docs/sweep-dry-run.md, changes nothing
//   node scripts/sitewide-sweep.mjs --apply    -> applies exactly the listed replacements
// Replacements are token-level; no line is deleted.
import { readFileSync, writeFileSync, readdirSync, statSync } from "node:fs";
import { join, relative } from "node:path";

const ROOT = new URL("../public/", import.meta.url).pathname.replace(/^\/([A-Za-z]:)/, "$1");
const APPLY = process.argv.includes("--apply");
const VER = "20261110a";

const RULES = [
  { id: "R1 brand small-caps", re: /<small([^>]*)>XRPL STABLES<\/small>/g, to: "<small$1>STABLECOINS</small>" },
  { id: "R2 title suffix", re: /\| UnyKorn XRPL Stables/g, to: "| UnyKorn Stablecoins" },
  { id: "R3 title suffix", re: /\| XRPL Stables/g, to: "| UnyKorn Stablecoins" },
  { id: "R4 site name", re: /XRPL Stables — Stablecoin Infrastructure \| UnyKorn/g, to: "UnyKorn Stablecoins — Multi-Chain Stablecoin Infrastructure" },
  { id: "R5 back link", re: /← Back to XRPL Stables/g, to: "← Back to UnyKorn Stablecoins" },
  { id: "R6 cloudflare-injected anchor (re-injected at serve time)", re: /<a href="https:\/\/stablecoins\.unykorn\.ai\/cdn-cgi\/content\?id=[^"]*" aria-hidden="true" rel="nofollow noopener" style="display: none !important; visibility: hidden !important"><\/a>/g, to: "" },
  { id: "R7 cache-buster (site.js/site.css/glass changed)", re: /\?v=20260917c/g, to: `?v=${VER}` },
];

function walk(d) { return readdirSync(d).flatMap((f) => { const p = join(d, f); return statSync(p).isDirectory() ? walk(p) : [p]; }); }
const files = walk(ROOT).filter((p) => /\.(html|js)$/.test(p));
const out = ["# Site-wide sweep — dry run", "", `Generated ${new Date().toISOString()}. Mode: ${APPLY ? "APPLY" : "DRY RUN (nothing changed)"}.`, "", "| File | Line | Rule | Before | After |", "|---|---|---|---|---|"];
let total = 0;
const perRule = Object.fromEntries(RULES.map((r) => [r.id, 0]));
for (const f of files) {
  const src = readFileSync(f, "utf8");
  let next = src;
  const lines = src.split("\n");
  lines.forEach((line, i) => {
    for (const r of RULES) {
      for (const m of line.matchAll(r.re)) {
        const after = m[0].replace(new RegExp(r.re.source), r.to);
        const cut = (s) => (s.length > 90 ? s.slice(0, 87) + "…" : s).replace(/\|/g, "\\|");
        out.push(`| ${relative(ROOT, f).replace(/\\/g, "/")} | ${i + 1} | ${r.id} | \`${cut(m[0])}\` | \`${cut(after) || "(removed)"}\` |`);
        perRule[r.id]++; total++;
      }
    }
  });
  for (const r of RULES) next = next.replace(r.re, r.to);
  if (APPLY && next !== src) writeFileSync(f, next);
}
out.push("", `**Total replacements: ${total}** across ${files.length} scanned files.`, "", "Per rule:", ...Object.entries(perRule).map(([k, v]) => `- ${k}: ${v}`));
if (!APPLY) writeFileSync(new URL("../docs/sweep-dry-run.md", import.meta.url), out.join("\n") + "\n");
console.log("%s: %d replacements %o", APPLY ? "Applied" : "Dry run", total, perRule);
