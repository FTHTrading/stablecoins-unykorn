// Independent FORGE Phase 4 review, range db2d2dd..b591cdf (src/live.js, src/worker.js).
// "FINDING" tests assert the claimed property and are expected to FAIL against b591cdf.
// "HELD" tests are attacks on the claimed property that did not break it.
import { test } from "node:test";
import assert from "node:assert/strict";
import { pilot, proof, XRPL_RPC, POLYGON_RPC, TXS } from "../../src/live.js";

const isXrpl = (u) => XRPL_RPC.includes(u);
function fakeFetch(handler) {
  return async (url, init) => {
    const body = JSON.parse(init.body);
    const out = await handler(String(url), body);
    if (out === "throw") throw new Error("network down");
    if (out && out.__status) return new Response("err", { status: out.__status });
    return new Response(JSON.stringify(out), { status: 200, headers: { "content-type": "application/json" } });
  };
}
function memKV(init = {}) {
  const m = new Map(Object.entries(init));
  return { m, puts: [], async get(k, type) { const v = m.get(k); if (v == null) return null; return type === "json" ? JSON.parse(v) : v; }, async put(k, v) { this.puts.push(k); m.set(k, v); } };
}
const GB = { result: { obligations: { AET: "50010" }, ledger_index: 99000001, validated: true, status: "success" } };
const AI = { result: { account_data: { MintedNFTokens: 1 }, account_flags: {}, ledger_index: 99000001, validated: true, status: "success" } };
const TXOK = { result: { TransactionType: "Payment", meta: { TransactionResult: "tesSUCCESS" }, validated: true, ledger_index: 98000000, date: 811000000 } };
const NF = { result: { error: "txnNotFound", status: "error" } };
const evmOk = (b) => {
  if (b.method === "eth_call") return { jsonrpc: "2.0", id: 1, result: "0x" + (50010n * 10n ** 6n).toString(16).padStart(64, "0") };
  if (b.method === "eth_blockNumber") return { jsonrpc: "2.0", id: 1, result: "0x5c8e36d" };
  if (b.method === "eth_getCode") return { jsonrpc: "2.0", id: 1, result: "0x" + "ab".repeat(100) };
  if (b.method === "eth_getTransactionReceipt") return { jsonrpc: "2.0", id: 1, result: { status: "0x1", blockNumber: "0x599972d" } };
  if (b.method === "eth_getBlockByNumber") return { jsonrpc: "2.0", id: 1, result: { timestamp: "0x68cab000" } };
  return { jsonrpc: "2.0", id: 1, error: { code: -32601, message: "nope" } };
};
const xrplOk = (b) => (b.method === "gateway_balances" ? GB : b.method === "account_info" ? AI : TXOK);
const XRPL_HASHES = TXS.filter(([, n]) => n === "xrpl").map(([, , h]) => h);

// Partial outage: the two full-history nodes are down, the third (non-full-history) node answers
// txnNotFound for every tx. Nothing is known about the txs, yet they come back as success:false.
const partialOutage = (u, b) => {
  if (!isXrpl(u)) return evmOk(b);
  if (u === XRPL_RPC[0]) return "throw";
  if (u === XRPL_RPC[1]) return { __status: 503 };
  return b.method === "tx" ? NF : xrplOk(b);
};

test("FINDING I-3a: partial outage (2 nodes down, 1 pruned node says txnNotFound) must not count XRPL txs as failed", async () => {
  const d = await proof({ fetch: fakeFetch(partialOutage), kv: memKV(), now: () => Date.parse("2026-11-10T12:00:00Z") });
  const x = d.transactions.filter((t) => t.network === "XRPL Mainnet");
  assert.equal(d.summary.failed, 0, `summary.failed=${d.summary.failed}; statuses=${x.map((t) => t.status).join(",")}`);
  for (const t of x) assert.notEqual(t.success, false, `${t.label}: ${t.status} success=${t.success}`);
});

test("FINDING I-3b: a cached CONFIRMED tx is overridden by one pruned node's txnNotFound during a partial outage", async () => {
  const h = XRPL_HASHES[0];
  const kv = memKV({ ["cache:tx:" + h]: JSON.stringify({ verifiedAt: "2026-11-01T00:00:00.000Z", tx: { status: "CONFIRMED", success: true, result: "tesSUCCESS", ledger: 98000000 } }) });
  const d = await proof({ fetch: fakeFetch(partialOutage), kv, now: () => Date.parse("2026-11-10T12:00:00Z") });
  const t = d.transactions.find((x) => x.hash === h);
  assert.equal(t.status, "CONFIRMED", `cached finality ignored: got ${t.status} success=${t.success}`);
});

test("FINDING I-4: one node answering eth_call with '0x' crashes pilot() instead of falling through to the next node", async () => {
  const f = fakeFetch((u, b) => {
    if (isXrpl(u)) return xrplOk(b);
    if (u === POLYGON_RPC[0] && (b.method === "eth_call" || b.method === "eth_blockNumber")) return { jsonrpc: "2.0", id: 1, result: "0x" };
    return evmOk(b);
  });
  let d, err;
  try { d = await pilot({ fetch: f, kv: memKV() }); } catch (e) { err = e; }
  assert.equal(err, undefined, `pilot() threw: ${err}`);
  assert.equal(d.polygon.totalSupply, 50010);
});

test("FINDING M-a: an EVM receipt without a status field is reported as FAILED/reverted (unknown, not failed)", async () => {
  const f = fakeFetch((u, b) => {
    if (isXrpl(u)) return xrplOk(b);
    if (b.method === "eth_getTransactionReceipt") return { jsonrpc: "2.0", id: 1, result: { blockNumber: "0x599972d", transactionHash: "0x00" } };
    return evmOk(b);
  });
  const d = await proof({ fetch: f, kv: memKV() });
  const p = d.transactions.filter((t) => t.network === "Polygon PoS");
  for (const t of p) assert.notEqual(t.status, "FAILED", `${t.label}: ${t.status}/${t.result}`);
});

test("FINDING M-b: validated:false from the first XRPL node stops the walk; a later node's validated answer is never asked", async () => {
  const f = fakeFetch((u, b) => {
    if (!isXrpl(u)) return evmOk(b);
    if (b.method === "tx" && u === XRPL_RPC[0]) return { result: { ...TXOK.result, validated: false } };
    return xrplOk(b);
  });
  const d = await proof({ fetch: f, kv: memKV() });
  const x = d.transactions.filter((t) => t.network === "XRPL Mainnet");
  for (const t of x) assert.equal(t.status, "CONFIRMED", `${t.label}: ${t.status}`);
});

// ---------------- held ----------------

test("HELD: total outage of every node never renders 0 or FAILED", async () => {
  const d = await proof({ fetch: fakeFetch(() => "throw"), kv: memKV() });
  assert.equal(d.summary.failed, 0);
  assert.equal(d.summary.unavailable, TXS.length);
  assert.equal(d.accounts.xrpl.obligations, null);
  assert.equal(d.accounts.polygon.totalSupply, null);
  assert.equal(d.accounts.polygon.code.token, null);
});

test("HELD: lgrNotFound / unknown XRPL errors on every node give null, not 0", async () => {
  const d = await pilot({ fetch: fakeFetch((u, b) => (isXrpl(u) ? { result: { error: "lgrNotFound", status: "error" } } : evmOk(b))), kv: memKV() });
  assert.equal(d.xrpl.obligations, null);
  assert.ok(d.xrpl.error);
});

test("HELD: last-good KV write throttled to 15 min; confirmed tx written once", async () => {
  const kv = memKV();
  const f = fakeFetch((u, b) => (isXrpl(u) ? xrplOk(b) : evmOk(b)));
  const t0 = Date.parse("2026-11-10T12:00:00Z");
  await proof({ fetch: f, kv, now: () => t0 });
  const first = kv.puts.length;
  await proof({ fetch: f, kv, now: () => t0 + 60e3 });
  assert.equal(kv.puts.length, first, "second read inside 15 min wrote to KV");
  await proof({ fetch: f, kv, now: () => t0 + 16 * 60e3 });
  const late = kv.puts.slice(first);
  assert.deepEqual([...new Set(late)].sort(), ["cache:pilot:polygon", "cache:pilot:xrpl"], "only last-good keys rewritten; tx keys write-once");
});

// Worker edge cache: degraded => 15 s. Partial-outage NOT_FOUND is treated as healthy (120 s).
const puts = [];
globalThis.caches = { default: { match: async () => undefined, put: async (k, r) => { puts.push(r.headers.get("Cache-Control")); } } };
const { default: worker } = await import("../../src/worker.js");
const ctx = { waitUntil: (p) => p };
const env = { REGISTRY: memKV(), ASSETS: { fetch: () => new Response("asset") } };

test("HELD: degraded /api/proof is edge-cached 15 s", async () => {
  globalThis.fetch = fakeFetch(() => "throw");
  const r = await worker.fetch(new Request("https://stablecoins.unykorn.ai/api/proof"), env, ctx);
  assert.equal(r.headers.get("Cache-Control"), "public, max-age=15");
});

test("FINDING I-3c: the partial-outage NOT_FOUND response is classed healthy and edge-cached for 120 s", async () => {
  globalThis.fetch = fakeFetch(partialOutage);
  const r = await worker.fetch(new Request("https://stablecoins.unykorn.ai/api/proof"), env, ctx);
  const j = await r.json();
  assert.ok(j.summary.failed > 0 || j.summary.unavailable > 0, "precondition");
  assert.equal(r.headers.get("Cache-Control"), "public, max-age=15", `failed=${j.summary.failed}`);
});
