// Content regression tests: the errors found in the 2026-11-09 external review must not return.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync, readdirSync, statSync } from "node:fs";
import { join } from "node:path";
import vm from "node:vm";

const root = new URL("../public/", import.meta.url).pathname.replace(/^\/([A-Za-z]:)/, "$1");
const load = (rel, name) => { const ctx = { module: { exports: {} } }; vm.runInNewContext(readFileSync(join(root, rel), "utf8") + `\nmodule.exports.__v = ${name};`, ctx); return ctx.module.exports.__v; };
function walk(dir) { return readdirSync(dir).flatMap((f) => { const p = join(dir, f); return statSync(p).isDirectory() ? walk(p) : [p]; }); }
const textFiles = walk(root).filter((p) => /\.(html|js|sol|xml|txt|css)$/.test(p));
const corpus = textFiles.map((p) => [p.slice(root.length), readFileSync(p, "utf8")]);
const hits = (re) => corpus.filter(([, t]) => re.test(t)).map(([p]) => p);

// Verified 2026-11-10 against live Ethereum bytecode (docs/evidence/token-selectors-2026-11-10.jsonl).
const VERIFIED = {
  usdt: "0xdAC17F958D2ee523a2206206994597C13D831ec7",
  usdc: "0xA0b86991c6218b36c1d19D4a2e9Eb0cE3606eB48",
  pyusd: "0x6c3ea9036406852006290770BEdFcAbA0e23A0e8",
  usds: "0xdC035D45d973E3EC169d2276DDab16f1e407384F",
  usde: "0x4c9EDD5852cd905f086C759E8383e09bff1E68B3",
  buidl: "0x7712c34205737192402172409a8F7ccef8aA2AEc",
};

test("Lab contract addresses are the verified on-chain ones", () => {
  const db = load("lab/js/contracts-database.js", "CONTRACTS_DATABASE");
  assert.equal(db.length, Object.keys(VERIFIED).length);
  for (const c of db) assert.equal(c.address, VERIFIED[c.id], c.id);
});

test("fabricated addresses appear nowhere on the site", () => {
  for (const bad of ["0xdAC17F9d812651e6CE756040495aef5775c94291", "0x7712c342057371f54070a3cb98e3b363bbfaebf1", "0xdC035D45d973E3EC169d2276DDab1ED01e2b3571"]) {
    assert.deepEqual(hits(new RegExp(bad, "i")), [], bad);
  }
});

test("function names that do not exist in live contracts are not cited as real", () => {
  const db = JSON.stringify(load("lab/js/contracts-database.js", "CONTRACTS_DATABASE"));
  assert.doesNotMatch(db, /function wipeAccount|function wipeBlacklistedAccount|function freeze\(address usr\)/);
  assert.match(db, /wipeFrozenAddress/);
  assert.match(db, /destroyBlackFunds/);
  assert.doesNotMatch(db, /Reentrancy/);
  const usde = load("lab/js/contracts-database.js", "CONTRACTS_DATABASE").find((c) => c.id === "usde");
  assert.match(usde.proxyType, /Not upgradeable/);
});

test("jurisdiction badges have balanced parentheses and corrected facts", () => {
  const j = load("lab/js/jurisdictions.js", "JURISDICTIONS_DATA");
  for (const x of j) {
    const badge = x.status.split("/")[0];
    assert.equal((badge.match(/\(/g) || []).length, (badge.match(/\)/g) || []).length, x.id + ": " + badge);
  }
  const all = JSON.stringify(j);
  for (const bad of [/S\$5,000,000/, /Clarity for Payment Stablecoins/, /1-2 banking business days/, /receiver status/, /Circular 2019\/7/, /operates across BVI/, /Enacted Statutory Regime/]) assert.doesNotMatch(all, bad);
});

test("known-wrong claims are gone from every page", () => {
  const banned = [
    [/McHenry-Waters/, "2022 draft bill, not the law"],
    [/criminali[sz]es the hypothecation/, "GENIUS prohibits, does not criminalize"],
    [/cause of action to redeem at par within 1.2/, "not in GENIUS"],
    [/Treasuries\s*(≤|<=)\s*90 days/, "GENIUS says 93 days"],
    [/USDC and PYUSD have[^.]*wipe/i, "USDC has no wipe function"],
    [/"blockNumber":\s*76543210/, "made-up example block"],
    [/Deploy the UUPS upgradeable contract/, "published suite is Transparent proxy + ProxyAdmin"],
    [/On each chain, 10 units are backed/, "10 aUSDC backing is on Polygon only"],
    [/FINMA Circular 2019\/7/, "it is FINMA Guidance 02/2019"],
    [/Apex Institutional USD|"AUSD"|value="AUSD"/, "AUSD is Agora's live ticker"],
    [/God-Mode|Insider Intel|Hidden Secrets|Decompiled Contracts/, "tone"],
  ];
  for (const [re, why] of banned) assert.deepEqual(hits(re), [], why);
});

test("simulated settlement address is labelled as simulated, not executed on-chain", () => {
  const iso = readFileSync(join(root, "lab/js/iso-generator.js"), "utf8");
  assert.doesNotMatch(iso, /On-chain settlement executed via HGUSD/);
});
