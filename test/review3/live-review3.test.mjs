// Independent FORGE Phase 4 re-review, range b7fa815..e43c72b (validated XRPL account reads).
import { test } from "node:test";
import assert from "node:assert/strict";
import { pilot, XRPL_RPC } from "../../src/live.js";

const isXrpl = (u) => XRPL_RPC.includes(u);
const fakeFetch = (h) => async (url, init) => {
  const out = await h(String(url), JSON.parse(init.body));
  if (out === "throw") throw new Error("down");
  return new Response(JSON.stringify(out), { status: 200 });
};
const kv = () => { const m = new Map(); return { async get(k, t) { const v = m.get(k); return v == null ? null : t === "json" ? JSON.parse(v) : v; }, async put(k, v) { m.set(k, v); } }; };
const evm = (b) => ({ jsonrpc: "2.0", id: 1, result: b.method === "eth_call" ? "0x" + (10n ** 6n).toString(16).padStart(64, "0") : "0x10" });
const GB = (o = {}) => ({ result: { obligations: { AET: "50010" }, ledger_index: 99000001, validated: true, status: "success", ...o } });
const AI = (o = {}) => ({ result: { account_data: { Domain: Buffer.from("unykorn.org").toString("hex"), MintedNFTokens: 1 }, account_flags: { defaultRipple: true }, ledger_index: 99000001, validated: true, status: "success", ...o } });
const run = (h) => pilot({ fetch: fakeFetch((u, b) => (isXrpl(u) ? h(u, b) : evm(b))), kv: kv() });

test("HELD: validated missing/false or non-integer ledger_index on every node => obligations null, never 0", async () => {
  for (const bad of [{ validated: undefined }, { validated: false }, { ledger_index: "99000001" }, { ledger_index: undefined }]) {
    const d = await run((u, b) => (b.method === "gateway_balances" ? GB(bad) : AI()));
    assert.equal(d.xrpl.obligations, null, JSON.stringify(bad));
    assert.ok(d.xrpl.error);
  }
});

test("HELD: one unvalidated node is skipped; the next validated node's answer is used", async () => {
  const d = await run((u, b) => (b.method === "gateway_balances" ? (u === XRPL_RPC[0] ? GB({ validated: false, obligations: { AET: "1" } }) : GB()) : u === XRPL_RPC[0] ? AI({ validated: false }) : AI()));
  assert.equal(d.xrpl.obligations, 50010);
  assert.equal(d.xrpl.domain, "unykorn.org");
  assert.equal(d.xrpl.flags.defaultRipple, true);
});

test("HELD: a validated issuer with no obligations field is a real 0 (not an outage)", async () => {
  const d = await run((u, b) => (b.method === "gateway_balances" ? { result: { ledger_index: 99000001, validated: true, status: "success" } } : AI()));
  assert.equal(d.xrpl.obligations, 0);
  assert.equal(d.xrpl.stale, false);
});

test("HELD: account_info failing everywhere leaves domain/flags null, obligations still live", async () => {
  const d = await run((u, b) => (b.method === "gateway_balances" ? GB() : { result: { account_data: null, validated: true } }));
  assert.equal(d.xrpl.obligations, 50010);
  assert.equal(d.xrpl.flags, null);
  assert.equal(d.xrpl.domain, null);
});
