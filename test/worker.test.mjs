// Worker routing: a broken edge cache must never turn a live read into a 500.
import { test } from "node:test";
import assert from "node:assert/strict";

const llama = { peggedAssets: [{ symbol: "USDT", pegType: "peggedUSD", circulating: { peggedUSD: 1e9 } }] };
globalThis.fetch = async (url) => new Response(JSON.stringify(String(url).includes("llama") ? llama : { result: { error: "slowDown" } }), { status: 200 });
globalThis.caches = { default: { match: async () => { throw new Error("internal error"); }, put: async () => { throw new Error("internal error"); } } };
const { default: worker } = await import("../src/worker.js");
const ctx = { waitUntil: (p) => p.catch(() => {}) };
const env = { REGISTRY: null, ASSETS: { fetch: () => new Response("asset") } };

test("cache failures fall through to a live response instead of a 500", async () => {
  for (const path of ["/api/market", "/api/pilot"]) {
    const r = await worker.fetch(new Request("https://stablecoins.unykorn.ai" + path), env, ctx);
    assert.equal(r.status, 200, path);
    await r.json();
  }
});

test("health reports the multi-chain service name", async () => {
  const r = await worker.fetch(new Request("https://stablecoins.unykorn.ai/api/health"), env, ctx);
  const j = await r.json();
  assert.equal(j.service, "UnyKorn Stablecoins API");
  assert.deepEqual(j.chains, ["XRPL", "Polygon PoS"]);
});

test("/api/regulation serves the sourced dataset with CORS", async () => {
  const body = JSON.stringify({ schema: "unykorn.regulation.v1", regimes: [] });
  const env2 = { ...env, ASSETS: { fetch: async (req) => (new URL(req.url).pathname === "/data/regulation.json" ? new Response(body) : new Response("nf", { status: 404 })) } };
  const r = await worker.fetch(new Request("https://stablecoins.unykorn.ai/api/regulation"), env2, ctx);
  assert.equal(r.status, 200);
  assert.equal(r.headers.get("Access-Control-Allow-Origin"), "*");
  assert.equal((await r.json()).schema, "unykorn.regulation.v1");
});
