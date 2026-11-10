// Independent FORGE Phase 4 re-review, range e7efe52..b7fa815 (src/live.js, src/worker.js).
// FINDING tests are expected to FAIL against b7fa815; HELD tests are regression attacks that did not break it.
import { test } from "node:test";
import assert from "node:assert/strict";
import { pilot, proof, XRPL_RPC, TXS } from "../../src/live.js";

const isXrpl = (u) => XRPL_RPC.includes(u);
function fakeFetch(handler) {
  return async (url, init) => {
    const body = JSON.parse(init.body);
    const out = await handler(String(url), body);
    if (out === "throw") throw new Error("network down");
    return new Response(JSON.stringify(out), { status: 200, headers: { "content-type": "application/json" } });
  };
}
function memKV(init = {}) {
  const m = new Map(Object.entries(init));
  return { m, async get(k, type) { const v = m.get(k); if (v == null) return null; return type === "json" ? JSON.parse(v) : v; }, async put(k, v) { m.set(k, v); } };
}
const GB = { result: { obligations: { AET: "50010" }, ledger_index: 99000001, validated: true, status: "success" } };
const AI = { result: { account_data: { MintedNFTokens: 1 }, account_flags: {}, ledger_index: 99000001, validated: true, status: "success" } };
const TXOK = { result: { TransactionType: "Payment", meta: { TransactionResult: "tesSUCCESS" }, validated: true, ledger_index: 98000000, date: 811000000 } };
const NF = { result: { error: "txnNotFound", status: "error" } };
const evm = (over = {}) => (b) => {
  if (over[b.method]) return { jsonrpc: "2.0", id: 1, result: over[b.method] };
  if (b.method === "eth_call") return { jsonrpc: "2.0", id: 1, result: "0x" + (50010n * 10n ** 6n).toString(16).padStart(64, "0") };
  if (b.method === "eth_blockNumber") return { jsonrpc: "2.0", id: 1, result: "0x5c8e36d" };
  if (b.method === "eth_getCode") return { jsonrpc: "2.0", id: 1, result: "0x" + "ab".repeat(100) };
  if (b.method === "eth_getTransactionReceipt") return { jsonrpc: "2.0", id: 1, result: { status: "0x1", blockNumber: "0x599972d" } };
  if (b.method === "eth_getBlockByNumber") return { jsonrpc: "2.0", id: 1, result: { timestamp: "0x68cab000" } };
  return { jsonrpc: "2.0", id: 1, error: { code: -32601 } };
};
const xrplOk = (b) => (b.method === "gateway_balances" ? GB : b.method === "account_info" ? AI : TXOK);
const XH = TXS.filter(([, n]) => n === "xrpl").map(([, , h]) => h);

test("FINDING R2-M-L1: a non-error but empty gateway_balances answer from one node renders obligations as 0 (stale:false)", async () => {
  const f = fakeFetch((u, b) => {
    if (!isXrpl(u)) return evm()(b);
    if (b.method === "gateway_balances" && u === XRPL_RPC[0]) return { result: { status: "error" } }; // no `error`, no obligations
    return xrplOk(b);
  });
  const d = await pilot({ fetch: f, kv: memKV() });
  assert.notEqual(d.xrpl.obligations, 0, `obligations=${d.xrpl.obligations} stale=${d.xrpl.stale} ledgerIndex=${d.xrpl.ledgerIndex}`);
});

test("HELD: two nodes not-found + one down => UNAVAILABLE (null), not NOT_FOUND", async () => {
  const f = fakeFetch((u, b) => (!isXrpl(u) ? evm()(b) : u === XRPL_RPC[1] ? "throw" : b.method === "tx" ? NF : xrplOk(b)));
  const d = await proof({ fetch: f, kv: memKV() });
  const x = d.transactions.filter((t) => t.network === "XRPL Mainnet");
  for (const t of x) { assert.equal(t.status, "UNAVAILABLE"); assert.equal(t.success, null); }
  assert.equal(d.summary.failed, 0);
});

test("HELD: all three nodes not-found, but a cached CONFIRMED wins and is marked stale", async () => {
  const kv = memKV({ ["cache:tx:" + XH[0]]: JSON.stringify({ verifiedAt: "2026-11-01T00:00:00.000Z", tx: { status: "CONFIRMED", success: true, result: "tesSUCCESS" } }) });
  const f = fakeFetch((u, b) => (!isXrpl(u) ? evm()(b) : b.method === "tx" ? NF : xrplOk(b)));
  const d = await proof({ fetch: f, kv });
  const t = d.transactions.find((x) => x.hash === XH[0]);
  assert.equal(t.status, "CONFIRMED");
  assert.equal(t.stale, true);
});

test("HELD: validated:false on node 0 falls through to node 1's validated answer", async () => {
  const f = fakeFetch((u, b) => (!isXrpl(u) ? evm()(b) : b.method === "tx" && u === XRPL_RPC[0] ? { result: { ...TXOK.result, validated: false } } : xrplOk(b)));
  const d = await proof({ fetch: f, kv: memKV() });
  for (const t of d.transactions.filter((x) => x.network === "XRPL Mainnet")) assert.equal(t.status, "CONFIRMED");
});

test("HELD: EVM receipt status 0x0 is still FAILED; missing status is UNAVAILABLE, never FAILED", async () => {
  const d0 = await proof({ fetch: fakeFetch((u, b) => (isXrpl(u) ? xrplOk(b) : evm({ eth_getTransactionReceipt: { status: "0x0", blockNumber: "0x1" } })(b))), kv: memKV() });
  for (const t of d0.transactions.filter((x) => x.network === "Polygon PoS")) assert.equal(t.status, "FAILED");
  const d1 = await proof({ fetch: fakeFetch((u, b) => (isXrpl(u) ? xrplOk(b) : evm({ eth_getTransactionReceipt: { blockNumber: "0x1" } })(b))), kv: memKV() });
  for (const t of d1.transactions.filter((x) => x.network === "Polygon PoS")) { assert.equal(t.status, "UNAVAILABLE"); assert.equal(t.success, null); }
});

test("HELD: '0x' eth_call from every node gives totalSupply null, not 0 and not a throw", async () => {
  const d = await pilot({ fetch: fakeFetch((u, b) => (isXrpl(u) ? xrplOk(b) : evm({ eth_call: "0x", eth_blockNumber: "0x" })(b))), kv: memKV() });
  assert.equal(d.polygon.totalSupply, null);
  assert.ok(d.polygon.error);
});

// Edge cache classification after the change.
const seen = [];
globalThis.caches = { default: { match: async () => undefined, put: async (k, r) => { seen.push(r.headers.get("Cache-Control")); } } };
const { default: worker } = await import("../../src/worker.js");
const env = { REGISTRY: memKV(), ASSETS: { fetch: () => new Response("asset") } };
const get = (p) => worker.fetch(new Request("https://stablecoins.unykorn.ai" + p), env, { waitUntil: (p) => p });

test("HELD: healthy /api/proof caches 120 s; any failed or cache-served tx caches 15 s", async () => {
  globalThis.fetch = fakeFetch((u, b) => (isXrpl(u) ? xrplOk(b) : evm()(b)));
  assert.equal((await get("/api/proof")).headers.get("Cache-Control"), "public, max-age=120");
  globalThis.fetch = fakeFetch((u, b) => (isXrpl(u) ? (b.method === "tx" ? NF : xrplOk(b)) : evm()(b)));
  const r = await get("/api/proof");
  const j = await r.json();
  assert.ok(j.summary.failed > 0 || j.summary.servedFromCache > 0);
  assert.equal(r.headers.get("Cache-Control"), "public, max-age=15");
});
