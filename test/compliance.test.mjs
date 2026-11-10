// Jurisdiction, Basel and ISO awareness: the regulatory dataset, the jurisdiction-aware Forge,
// the SCO60-aligned Basel engine and the ISO 20022 generator.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import vm from "node:vm";

const root = new URL("../public/", import.meta.url);
const DATA = JSON.parse(readFileSync(new URL("data/regulation.json", root), "utf8"));
const load = (rel, name) => { const ctx = { module: { exports: {} } }; vm.runInNewContext(readFileSync(new URL(rel, root), "utf8") + `\nmodule.exports.__v = ${name};`, ctx); return ctx.module.exports.__v; };
const Forge = load("lab/js/forge-generator.js", "StablecoinForge");
const Basel = load("lab/js/basel-calculator.js", "BaselCalculator");
const Iso = load("lab/js/iso-generator.js", "IsoStandardsEngine");

// ---------------- dataset integrity ----------------

test("every regulatory item is either sourced or explicitly unverified", () => {
  for (const r of DATA.regimes) {
    assert.ok(r.id && r.name && r.status && r.instrument, r.id);
    for (const o of [...r.obligations, r.forge]) {
      if (o.verified) assert.match(String(o.source), /^https:\/\//, `${r.id}: verified item without a source`);
      else { assert.equal(o.source, null, `${r.id}: unverified item must not carry a source`); assert.equal(o.sourceType, "none"); }
      assert.ok(["primary", "secondary", "none"].includes(o.sourceType), r.id);
    }
    for (const c of [...r.forge.required, ...r.forge.recommended]) assert.ok(DATA.controls[c], `${r.id}: unknown control ${c}`);
  }
  assert.match(DATA.notice, /not legal advice/i);
});

test("GENIUS requires the lawful-order controls (freeze + seize/burn)", () => {
  const us = DATA.regimes.find((r) => r.id === "us-genius");
  assert.deepEqual([...us.forge.required].sort(), ["blacklist", "wipe"]);
  assert.match(us.forge.basis, /4\(a\)\(6\)\(B\)/);
});

// ---------------- jurisdiction-aware Forge ----------------

test("Forge enforces a regime's required controls even if the builder switched them off", () => {
  const cfg = Forge.applyJurisdictions({ name: "Ref", symbol: "REF", enableBlacklist: false, enableWipe: false, regimes: ["us-genius"] }, DATA);
  assert.equal(cfg.enableBlacklist, true);
  assert.equal(cfg.enableWipe, true);
  assert.deepEqual([...cfg.enforced].sort(), ["enableBlacklist", "enableWipe"]);
  const code = Forge.generateSolidityContract(cfg);
  assert.match(code, /function wipeBlacklistedAccount/);
  assert.match(code, /function blacklist\(/);
  assert.match(code, /Target regimes: United States — GENIUS Act/);
});

test("Forge leaves toggles free for regimes with no on-chain mandate, but lists recommendations", () => {
  const cfg = Forge.applyJurisdictions({ name: "Ref", symbol: "REF", enablePause: false, regimes: ["eu-mica-emt"] }, DATA);
  assert.equal(cfg.enablePause, false);
  assert.equal(cfg.enforced.length, 0);
  assert.ok(cfg.warnings.some((w) => /pause/i.test(w) && /recommended/i.test(w)));
});

test("unknown regime ids are rejected, not silently ignored", () => {
  assert.throws(() => Forge.applyJurisdictions({ regimes: ["xx-nowhere"] }, DATA), /Unknown regime/);
});

test("compliance checklist lists every obligation with its source and flags unverified items", () => {
  const md = Forge.generateComplianceChecklist({ name: "Ref", symbol: "REF", regimes: ["us-genius", "uk-fca"] }, DATA);
  assert.match(md, /not legal advice/i);
  assert.match(md, /GENIUS Act/);
  assert.match(md, /4\(a\)\(6\)\(B\)/);
  assert.match(md, /UNVERIFIED/);
  const us = DATA.regimes.find((r) => r.id === "us-genius");
  for (const o of us.obligations) assert.ok(md.includes(o.text), "missing obligation: " + o.text.slice(0, 40));
  assert.match(md, /\[ \]/, "checklist items are checkboxes");
});

test("generated contracts never claim compliance", () => {
  const code = Forge.generateSolidityContract(Forge.applyJurisdictions({ name: "Ref", symbol: "REF", regimes: ["us-genius", "eu-mica-emt"] }, DATA));
  assert.doesNotMatch(code, /Compliant with|compliant with/);
  assert.match(code, /NOT AUDITED/);
});

// ---------------- Basel (SCO60) ----------------

const ok1b = { issuerSupervisedWithPrudentialRules: true, reservesMeetRedemptionRiskTest: true, reserveAssetsMinimalRisk: true, rightsLegallyEnforceable: true, networkRisksMitigated: true, intermediariesRegulated: true, algorithmicStabilization: false, meetsHedgingRecognition: false };

test("Basel: a stablecoin meeting every SCO60 condition is Group 1b", () => {
  const r = new Basel().classify(ok1b);
  assert.equal(r.group, "1b");
  assert.equal(r.failures.length, 0);
});

test("Basel: failing any condition drops to Group 2 (2a with hedging recognition, else 2b)", () => {
  const b = new Basel();
  const r2b = b.classify({ ...ok1b, issuerSupervisedWithPrudentialRules: false });
  assert.equal(r2b.group, "2b");
  assert.ok(r2b.failures.some((f) => /supervised/i.test(f)));
  assert.equal(b.classify({ ...ok1b, reservesMeetRedemptionRiskTest: false, meetsHedgingRecognition: true }).group, "2a");
  assert.equal(b.classify({ ...ok1b, algorithmicStabilization: true }).group, "2b");
});

test("Basel: no peg-deviation (basis risk) test is applied", () => {
  const src = readFileSync(new URL("lab/js/basel-calculator.js", root), "utf8");
  assert.doesNotMatch(src, /breachCount|pegThresholdBps|maxBreachesAllowed/);
});

test("Basel: Group 2b capital is 1250% RW; the 1%/2% Tier 1 limits are applied", () => {
  const b = new Basel();
  const c = b.capital({ group: "2b", exposure: 10e6, tier1: 2e9, otherGroup2: 0 });
  assert.equal(c.riskWeightedAssets, 125e6);
  assert.equal(c.capitalAt8pct, 10e6);
  assert.equal(c.limitStatus, "below 1%");
  assert.equal(b.capital({ group: "2a", exposure: 30e6, tier1: 2e9, otherGroup2: 0 }).limitStatus, "above 1% (excess treated as Group 2b)");
  const over = b.capital({ group: "2a", exposure: 50e6, tier1: 2e9, otherGroup2: 0 });
  assert.equal(over.limitStatus, "above 2% (all Group 2 exposures treated as Group 2b)");
  assert.equal(over.effectiveGroup, "2b");
  const g1 = b.capital({ group: "1b", exposure: 10e6, tier1: 2e9, otherGroup2: 0 });
  assert.equal(g1.riskWeightedAssets, null, "1b follows the reserve assets; not estimated as a flat number");
});

// ---------------- ISO 20022 / 17442 / 24165 ----------------

test("ISO 17442: LEI validation checks the MOD 97-10 check digits", () => {
  const iso = new Iso();
  assert.equal(iso.validateLEI("506700GE1G29325QX363"), true); // GLEIF's own LEI
  assert.equal(iso.validateLEI("506700GE1G29325QX364"), false); // wrong check digits
  assert.equal(iso.validateLEI("000000DEMODEBTOR0001"), false);
  assert.equal(iso.validateLEI(iso.makeTestLEI("DEMODEBTOR01")).valueOf(), true);
});

function wellFormed(xml) {
  const body = xml.replace(/<\?xml[^>]*\?>/, "").replace(/<!--[\s\S]*?-->/g, "");
  const stack = [];
  for (const m of body.matchAll(/<(\/?)([A-Za-z][\w.:-]*)([^>]*?)(\/?)>/g)) {
    if (m[4] === "/") continue;
    if (m[1] === "/") { if (stack.pop() !== m[2]) return false; } else stack.push(m[2]);
  }
  return stack.length === 0;
}
const has = (xml, path) => new RegExp(path.split("/").map((t) => `<${t}[^>]*>`).join("[\\s\\S]*?")).test(xml);

test("ISO 20022 pacs.008: well-formed with the mandatory elements", () => {
  const xml = new Iso().generatePacs008({ amount: 1250.5 });
  assert.ok(wellFormed(xml), "not well-formed");
  for (const p of ["GrpHdr/MsgId", "GrpHdr/CreDtTm", "GrpHdr/NbOfTxs", "GrpHdr/SttlmInf/SttlmMtd", "CdtTrfTxInf/PmtId/EndToEndId", "CdtTrfTxInf/PmtId/UETR", "CdtTrfTxInf/IntrBkSttlmAmt", "CdtTrfTxInf/ChrgBr", "CdtTrfTxInf/Dbtr", "CdtTrfTxInf/DbtrAgt/FinInstnId", "CdtTrfTxInf/CdtrAgt/FinInstnId", "CdtTrfTxInf/Cdtr"]) assert.ok(has(xml, p), "missing " + p);
  assert.match(xml, /<UETR>[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}<\/UETR>/);
  assert.match(xml, /<IntrBkSttlmAmt Ccy="USD">1250.50<\/IntrBkSttlmAmt>/);
  for (const lei of xml.match(/<LEI>([A-Z0-9]{20})<\/LEI>/g).map((s) => s.slice(5, 25))) assert.ok(new Iso().validateLEI(lei), "example LEI fails checksum: " + lei);
  assert.match(xml, /SIMULATED/);
});

test("ISO 20022: user-supplied text is XML-escaped", () => {
  const xml = new Iso().generatePacs008({ debtorName: "Acme <Evil> & Co", creditorName: "</Nm><Injected/>" });
  assert.ok(wellFormed(xml));
  assert.match(xml, /Acme &lt;Evil&gt; &amp; Co/);
  assert.doesNotMatch(xml, /<Injected\/>/);
});

test("ISO 20022 camt.053: well-formed, statement creation time and balance date present", () => {
  const xml = new Iso().generateCamt053({});
  assert.ok(wellFormed(xml));
  for (const p of ["GrpHdr/MsgId", "GrpHdr/CreDtTm", "Stmt/Id", "Stmt/CreDtTm", "Stmt/Acct", "Stmt/Bal/Tp", "Stmt/Bal/Amt", "Stmt/Bal/CdtDbtInd", "Stmt/Bal/Dt"]) assert.ok(has(xml, p), "missing " + p);
  assert.doesNotMatch(xml, /Depository Depository|UnyKorn Settlement Rails LLC/);
});
