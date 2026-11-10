// Live-proof layer: a failed chain read must never be reported as 0 or as a failed transaction.
import { test } from "node:test";
import assert from "node:assert/strict";
import { xrplCall, evmCall, pilot, proof, XRPL_RPC, POLYGON_RPC, TXS } from "../src/live.js";

// ---- fake network -------------------------------------------------------
// handler(url, body) -> object to return as JSON | "throw" | {status:n}
function fakeFetch(handler) {
  const calls = [];
  const f = async (url, init) => {
    const body = JSON.parse(init.body);
    calls.push({ url, method: body.method });
    const out = await handler(url, body);
    if (out === "throw") throw new Error("network down");
    if (out && out.__status) return new Response("err", { status: out.__status });
    return new Response(JSON.stringify(out), { status: 200, headers: { "content-type": "application/json" } });
  };
  f.calls = calls;
  return f;
}
const busy = { result: { error: "slowDown", status: "error" } };
const isXrpl = (u) => XRPL_RPC.includes(u);
const ISSUER_OK = {
  gateway_balances: { result: { obligations: { AET: "50010" }, ledger_index: 99000001, validated: true, status: "success" } },
  account_info: { result: { account_data: { Domain: Buffer.from("unykorn.org").toString("hex").toUpperCase(), MintedNFTokens: 1 }, account_flags: { defaultRipple: true, requireAuthorization: false, allowTrustLineClawback: false, globalFreeze: false, noFreeze: false, disableMasterKey: false }, ledger_index: 99000001, validated: true, status: "success" } },
};
function memKV(init = {}) {
  const m = new Map(Object.entries(init));
  return {
    m,
    puts: [],
    async get(k, type) { const v = m.get(k); if (v == null) return null; return type === "json" ? JSON.parse(v) : v; },
    async put(k, v) { this.puts.push(k); m.set(k, v); },
  };
}
const evmOk = (body) => {
  if (body.method === "eth_call") return { jsonrpc: "2.0", id: 1, result: "0x" + (50010n * 10n ** 6n).toString(16).padStart(64, "0") };
  if (body.method === "eth_blockNumber") return { jsonrpc: "2.0", id: 1, result: "0x5c8e36d" };
  if (body.method === "eth_getCode") return { jsonrpc: "2.0", id: 1, result: "0x" + "ab".repeat(100) };
  if (body.method === "eth_getTransactionReceipt") return { jsonrpc: "2.0", id: 1, result: { status: "0x1", blockNumber: "0x599972d" } };
  if (body.method === "eth_getBlockByNumber") return { jsonrpc: "2.0", id: 1, result: { timestamp: "0x68cab000" } };
  return { jsonrpc: "2.0", id: 1, error: { code: -32601, message: "nope" } };
};
const xrplTxOk = { result: { TransactionType: "Payment", meta: { TransactionResult: "tesSUCCESS" }, validated: true, ledger_index: 98000000, date: 811000000 } };

// ---- rpc fallback -------------------------------------------------------
test("xrplCall skips a rate-limited node and uses the next one", async () => {
  const f = fakeFetch((u) => (u === XRPL_RPC[0] ? busy : ISSUER_OK.gateway_balances));
  const r = await xrplCall("gateway_balances", { account: "r" }, { fetch: f });
  assert.equal(r.obligations.AET, "50010");
  assert.equal(f.calls.length, 2);
});

test("xrplCall returns null when every node is busy, down or erroring", async () => {
  let i = 0;
  const f = fakeFetch(() => [busy, "throw", { __status: 503 }, { result: { error: "tooBusy" } }, busy][i++ % 5]);
  assert.equal(await xrplCall("gateway_balances", { account: "r" }, { fetch: f }), null);
});

test("xrplCall retries txnNotFound on the next node (non-full-history) and returns NOT_FOUND only when all agree", async () => {
  const nf = { result: { error: "txnNotFound", status: "error" } };
  const f1 = fakeFetch((u) => (u === XRPL_RPC[0] ? nf : xrplTxOk));
  const r1 = await xrplCall("tx", { transaction: "AB" }, { fetch: f1 });
  assert.equal(r1.meta.TransactionResult, "tesSUCCESS");
  const f2 = fakeFetch(() => nf);
  const r2 = await xrplCall("tx", { transaction: "AB" }, { fetch: f2 });
  assert.deepEqual(r2, { error: "txnNotFound", notFoundEverywhere: true });
});

test("evmCall treats a null receipt (pruned node) as 'try next', and dead tenants as failures", async () => {
  const f = fakeFetch((u, b) => {
    if (u === POLYGON_RPC[0]) return { jsonrpc: "2.0", id: 1, error: { code: -32051, message: "API key disabled, tenant disabled" } };
    if (u === POLYGON_RPC[1]) return { jsonrpc: "2.0", id: 1, result: null };
    return evmOk(b);
  });
  const r = await evmCall("eth_getTransactionReceipt", ["0xabc"], { fetch: f });
  assert.equal(r.status, "0x1");
});

test("evmCall returns null when every node fails", async () => {
  const f = fakeFetch(() => ({ jsonrpc: "2.0", id: 1, error: { code: -32000, message: "Unauthorized" } }));
  assert.equal(await evmCall("eth_blockNumber", [], { fetch: f }), null);
});

// ---- /api/pilot ---------------------------------------------------------
test("pilot: XRPL outage yields obligations=null with an error, never 0", async () => {
  const f = fakeFetch((u, b) => (isXrpl(u) ? busy : evmOk(b)));
  const p = await pilot({ fetch: f, kv: memKV(), now: () => Date.parse("2026-11-10T00:00:00Z") });
  assert.equal(p.xrpl.obligations, null);
  assert.ok(p.xrpl.error);
  assert.equal(p.polygon.totalSupply, 50010);
});

test("pilot: Polygon outage yields totalSupply=null with an error", async () => {
  const f = fakeFetch((u, b) => (isXrpl(u) ? ISSUER_OK[b.method] : { jsonrpc: "2.0", id: 1, error: { code: -32000, message: "down" } }));
  const p = await pilot({ fetch: f, kv: memKV(), now: () => 0 });
  assert.equal(p.polygon.totalSupply, null);
  assert.equal(p.polygon.blockNumber, null);
  assert.ok(p.polygon.error);
  assert.equal(p.xrpl.obligations, 50010);
});

test("pilot: healthy read returns ledgerIndex, flags, blockNumber and a genuine zero stays zero", async () => {
  const zero = { result: { ledger_index: 5, validated: true, status: "success" } };
  const f = fakeFetch((u, b) => (isXrpl(u) ? (b.method === "gateway_balances" ? zero : ISSUER_OK.account_info) : evmOk(b)));
  const p = await pilot({ fetch: f, kv: memKV(), now: () => 0 });
  assert.equal(p.xrpl.obligations, 0);
  assert.equal(p.xrpl.ledgerIndex, 5);
  assert.equal(p.xrpl.flags.defaultRipple, true);
  assert.equal(p.polygon.blockNumber, 0x5c8e36d);
});

test("pilot: on outage, serves the last good reading marked stale with its timestamp", async () => {
  const kv = memKV({ "cache:pilot:xrpl": JSON.stringify({ at: "2026-11-09T12:00:00.000Z", data: { obligations: 50010, ledgerIndex: 98999999, domain: "unykorn.org" } }) });
  const f = fakeFetch((u, b) => (isXrpl(u) ? busy : evmOk(b)));
  const p = await pilot({ fetch: f, kv, now: () => Date.parse("2026-11-10T00:00:00Z") });
  assert.equal(p.xrpl.obligations, 50010);
  assert.equal(p.xrpl.stale, true);
  assert.equal(p.xrpl.lastVerifiedAt, "2026-11-09T12:00:00.000Z");
  assert.ok(p.xrpl.error);
});

test("pilot: writes last-good at most every 15 minutes", async () => {
  const kv = memKV();
  const f = fakeFetch((u, b) => (isXrpl(u) ? ISSUER_OK[b.method] : evmOk(b)));
  let t = Date.parse("2026-11-10T00:00:00Z");
  await pilot({ fetch: f, kv, now: () => t });
  const first = kv.puts.length;
  assert.ok(first >= 1);
  t += 5 * 60e3;
  await pilot({ fetch: f, kv, now: () => t });
  assert.equal(kv.puts.length, first);
  t += 11 * 60e3;
  await pilot({ fetch: f, kv, now: () => t });
  assert.ok(kv.puts.length > first);
});

// ---- /api/proof ---------------------------------------------------------
test("proof: total outage reports every tx as UNAVAILABLE with success=null (unknown), not failed", async () => {
  const f = fakeFetch(() => "throw");
  const d = await proof({ fetch: f, kv: memKV(), now: () => 0 });
  assert.equal(d.transactions.length, TXS.length);
  for (const t of d.transactions) {
    assert.equal(t.success, null);
    assert.equal(t.status, "UNAVAILABLE");
  }
  assert.equal(d.summary.confirmed, 0);
  assert.equal(d.summary.unavailable, TXS.length);
  assert.equal(d.accounts.xrpl.obligations, null);
  assert.equal(d.accounts.polygon.code.oracle, null);
});

test("proof: confirmed txs are cached once (finality) and served from cache during an outage", async () => {
  const kv = memKV();
  const ok = fakeFetch((u, b) => (isXrpl(u) ? (b.method === "tx" ? xrplTxOk : ISSUER_OK[b.method]) : evmOk(b)));
  const d1 = await proof({ fetch: ok, kv, now: () => Date.parse("2026-11-10T00:00:00Z") });
  assert.equal(d1.summary.confirmed, TXS.length);
  assert.ok(d1.transactions.every((t) => t.success === true && t.status === "CONFIRMED" && !t.stale));
  const txPuts = kv.puts.filter((k) => k.startsWith("cache:tx:")).length;
  assert.equal(txPuts, TXS.length);

  await proof({ fetch: ok, kv, now: () => Date.parse("2026-11-10T01:00:00Z") });
  assert.equal(kv.puts.filter((k) => k.startsWith("cache:tx:")).length, txPuts, "no rewrite of final txs");

  const down = fakeFetch(() => "throw");
  const d2 = await proof({ fetch: down, kv, now: () => Date.parse("2026-11-10T02:00:00Z") });
  assert.equal(d2.summary.confirmed, TXS.length);
  for (const t of d2.transactions) {
    assert.equal(t.success, true);
    assert.equal(t.stale, true);
    assert.equal(t.verifiedAt, "2026-11-10T00:00:00.000Z");
  }
});

test("proof: a reverted or tec result is reported as FAILED with success=false", async () => {
  const f = fakeFetch((u, b) => {
    if (isXrpl(u)) return b.method === "tx" ? { result: { meta: { TransactionResult: "tecNO_LINE" }, validated: true, ledger_index: 1 } } : ISSUER_OK[b.method];
    if (b.method === "eth_getTransactionReceipt") return { jsonrpc: "2.0", id: 1, result: { status: "0x0", blockNumber: "0x1" } };
    return evmOk(b);
  });
  const d = await proof({ fetch: f, kv: memKV(), now: () => 0 });
  assert.ok(d.transactions.every((t) => t.success === false && t.status === "FAILED"));
});

test("proof: exposes issuer domain and bytecode sizes when nodes answer", async () => {
  const f = fakeFetch((u, b) => (isXrpl(u) ? (b.method === "tx" ? xrplTxOk : ISSUER_OK[b.method]) : evmOk(b)));
  const d = await proof({ fetch: f, kv: memKV(), now: () => 0 });
  assert.equal(d.accounts.xrpl.domain, "unykorn.org");
  assert.equal(d.accounts.xrpl.obligations, 50010);
  assert.equal(d.accounts.polygon.code.oracle, 100);
});

test("evmCall rejects malformed answers (wrong type) and moves to the next node", async () => {
  const f = fakeFetch((u, b) => (u === POLYGON_RPC[0] ? { jsonrpc: "2.0", id: 1, result: { error: "slowDown" } } : u === POLYGON_RPC[1] ? { jsonrpc: "2.0", id: 1, result: "not-hex" } : evmOk(b)));
  assert.equal(await evmCall("eth_blockNumber", [], { fetch: f }), "0x5c8e36d");
  const g = fakeFetch(() => ({ jsonrpc: "2.0", id: 1, result: "0xzz" }));
  assert.equal(await evmCall("eth_call", [{}, "latest"], { fetch: g }), null);
  const h = fakeFetch(() => ({ jsonrpc: "2.0", id: 1, result: "0x1" }));
  assert.equal(await evmCall("eth_getTransactionReceipt", ["0xabc"], { fetch: h }), null, "receipt must be an object");
});

test("pilot: accepts Ripple s1/s2 gateway_balances shape (no `validated`, has ledger_hash) and still rejects unvalidated answers", async () => {
  const rippleGB = { result: { obligations: { AET: "50010" }, account: "r", ledger_index: 108233191, ledger_hash: "A".repeat(64), status: "success" } };
  const f = fakeFetch((u, b) => (isXrpl(u) ? (b.method === "gateway_balances" ? rippleGB : ISSUER_OK.account_info) : evmOk(b)));
  const p = await pilot({ fetch: f, kv: memKV(), now: () => 0 });
  assert.equal(p.xrpl.obligations, 50010);
  const g = fakeFetch((u, b) => (isXrpl(u) ? (b.method === "gateway_balances" ? { result: { ...rippleGB.result, validated: false } } : ISSUER_OK.account_info) : evmOk(b)));
  assert.equal((await pilot({ fetch: g, kv: memKV(), now: () => 0 })).xrpl.obligations, null);
  const h = fakeFetch((u, b) => (isXrpl(u) ? (b.method === "gateway_balances" ? { result: { ...rippleGB.result, ledger_hash: undefined } } : ISSUER_OK.account_info) : evmOk(b)));
  assert.equal((await pilot({ fetch: h, kv: memKV(), now: () => 0 })).xrpl.obligations, null);
});
