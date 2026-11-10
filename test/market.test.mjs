import { test } from "node:test";
import assert from "node:assert/strict";
import { market, SNAPSHOT } from "../src/market.js";

const llama = {
  peggedAssets: [
    { symbol: "USDT", name: "Tether", pegType: "peggedUSD", circulating: { peggedUSD: 176.2e9 } },
    { symbol: "USDC", name: "USD Coin", pegType: "peggedUSD", circulating: { peggedUSD: 70.4e9 } },
    { symbol: "EURC", name: "Euro Coin", pegType: "peggedEUR", circulating: { peggedEUR: 0.3e9 } },
    { symbol: "PYUSD", name: "PayPal USD", pegType: "peggedUSD", circulating: { peggedUSD: 2.7e9 } },
  ],
};
const ok = async () => new Response(JSON.stringify(llama), { status: 200 });
const down = async () => { throw new Error("down"); };
function memKV(init = {}) { const m = new Map(Object.entries(init)); return { async get(k, t) { const v = m.get(k); return v == null ? null : t === "json" ? JSON.parse(v) : v; }, async put(k, v) { m.set(k, v); } }; }

test("market: live DefiLlama read sums USD-pegged supply, ranks top coins, cites source and time", async () => {
  const d = await market({ fetch: ok, kv: memKV(), now: () => Date.parse("2026-11-10T00:00:00Z") });
  assert.equal(d.live, true);
  assert.equal(d.totalMarketCapUSD, 176.2e9 + 70.4e9 + 2.7e9);
  assert.deepEqual(d.top.map((x) => x.symbol), ["USDT", "USDC", "PYUSD"]);
  assert.equal(d.asOf, "2026-11-10T00:00:00.000Z");
  assert.match(d.source, /defillama/i);
  assert.ok(d.regulation.US_GENIUS);
});

test("market: outage serves last good live read marked stale", async () => {
  const kv = memKV();
  await market({ fetch: ok, kv, now: () => Date.parse("2026-11-10T00:00:00Z") });
  const d = await market({ fetch: down, kv, now: () => Date.parse("2026-11-10T05:00:00Z") });
  assert.equal(d.live, false);
  assert.equal(d.stale, true);
  assert.equal(d.asOf, "2026-11-10T00:00:00.000Z");
  assert.equal(d.totalMarketCapUSD, 176.2e9 + 70.4e9 + 2.7e9);
});

test("market: no live read and no cache falls back to the dated snapshot, labelled as such", async () => {
  const d = await market({ fetch: down, kv: memKV(), now: () => 0 });
  assert.equal(d.live, false);
  assert.equal(d.asOf, SNAPSHOT.asOf);
  assert.match(d.note, /snapshot/i);
});
