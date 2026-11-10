// stablecoins.unykorn.ai — UnyKorn Stablecoins (multi-chain) Worker.
// Reconstructed 2026-11-10 from the deployed `xrplstables` bundle; live reads moved to
// ./live.js (node fallback, null-not-zero, KV last-good) and ./market.js (live DefiLlama).
import { pilot, proof } from "./live.js";
import { market } from "./market.js";

const CONTRACTS = ["AeternaSovereignDollar.sol", "GenesisMintCertificateNFT.sol", "HolyGrailStablecoin.sol", "InstitutionalSettlementDollar.sol", "ProofOfFundsOracle.sol", "ProxyAdmin.sol", "QuantumShieldedDollar.sol", "ReserveAttestationOracle.sol", "TransparentUpgradeableProxy.sol"];
const CORS = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Methods": "GET, OPTIONS",
  "Access-Control-Allow-Headers": "Content-Type, X-Payment-Proof, X-Invoice-Id",
  "Access-Control-Expose-Headers": "WWW-Authenticate, X-Invoice-Id, X-Challenge-Nonce, X-Payment-Amount, X-Payment-Currency, X-Expires-At, X-Settlement-Id",
};
const json = (data, status = 200, extra = {}) => new Response(JSON.stringify(data, null, 2), { status, headers: { "Content-Type": "application/json; charset=utf-8", ...CORS, ...extra } });

function x402(request) {
  const proofHdr = request.headers.get("X-Payment-Proof");
  const invoiceId = request.headers.get("X-Invoice-Id");
  if (!proofHdr) {
    const nonce = "0x" + [...crypto.getRandomValues(new Uint8Array(16))].map((b) => b.toString(16).padStart(2, "0")).join("");
    const id = `INV-DEMO-${Date.now()}`;
    const expiresAt = new Date(Date.now() + 10 * 60 * 1e3).toISOString();
    const challenge = { invoiceId: id, challengeNonce: nonce, mode: "SANDBOX", amount: "0.05", currency: "USDC", network: "polygon-sandbox", payTo: "0x0000000000000000000000000000000000000402", resource: "/api/x402/demo", expiresAt };
    return json({ status: 402, error: "Payment Required", message: "Sandbox simplification: retry with X-Invoice-Id and X-Payment-Proof (a 0x transaction hash). Standard x402 instead sends a signed EIP-3009 authorization that a facilitator verifies and settles. Sandbox proofs are format-checked only, never verified on-chain.", challenge }, 402, {
      "WWW-Authenticate": `X402 invoice="${id}", amount="0.05", currency="USDC", nonce="${nonce}"`,
      "X-Invoice-Id": id, "X-Challenge-Nonce": nonce, "X-Payment-Amount": "0.05", "X-Payment-Currency": "USDC", "X-Expires-At": expiresAt, "Cache-Control": "no-store",
    });
  }
  if (!/^0x[0-9a-fA-F]{64}$/.test(proofHdr.trim())) return json({ status: 400, error: "Malformed proof: expected 0x-prefixed 32-byte transaction hash" }, 400, { "Cache-Control": "no-store" });
  const settlementId = `SANDBOX-${Date.now()}`;
  return json({
    status: "SANDBOX_ACCEPTED", verifiedOnChain: false,
    receipt: { settlementId, invoiceId: invoiceId || null, proof: proofHdr.trim(), acceptedAt: new Date().toISOString() },
    data: { message: "Paid resource payload would be returned here.", nextStep: "Production gateways verify the signed authorization through a facilitator, enforce expiry and reject replays." },
  }, 200, { "X-Settlement-Id": settlementId, "Cache-Control": "no-store" });
}

const REG_TYPES = ["partner", "developer", "municipality", "resident"];
const clip = (v, n) => String(v ?? "").trim().slice(0, n);
const hex = (n) => [...crypto.getRandomValues(new Uint8Array(n))].map((b) => b.toString(16).padStart(2, "0")).join("");
async function sha256hex(s) { return [...new Uint8Array(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(s)))].map((b) => b.toString(16).padStart(2, "0")).join(""); }

async function register(request, env) {
  if (!env.REGISTRY) return json({ error: "Registration is temporarily unavailable" }, 503);
  const len = Number(request.headers.get("content-length") || 0);
  if (len > 8e3) return json({ error: "Request too large" }, 413);
  let b;
  try { b = await request.json(); } catch { return json({ error: "Invalid request" }, 400); }
  if (b.website) return json({ ok: true, id: "REG-" + hex(4).toUpperCase() });
  const type = REG_TYPES.includes(b.type) ? b.type : null;
  const name = clip(b.name, 100), email = clip(b.email, 160).toLowerCase();
  if (!type) return json({ error: "Choose who you are registering as" }, 400);
  if (!name) return json({ error: "Enter your name" }, 400);
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return json({ error: "Enter a valid email address" }, 400);
  const ip = request.headers.get("cf-connecting-ip") || "0";
  const ipHash = (await sha256hex("unykorn-reg|" + ip)).slice(0, 16);
  const rlKey = "rl:" + ipHash + ":" + new Date().toISOString().slice(0, 13);
  const count = Number((await env.REGISTRY.get(rlKey)) || 0);
  if (count >= 12) return json({ error: "Too many registrations from this network. Try again in an hour" }, 429);
  await env.REGISTRY.put(rlKey, String(count + 1), { expirationTtl: 3700 });
  const createdAt = new Date().toISOString();
  const id = "REG-" + createdAt.slice(0, 10).replace(/-/g, "") + "-" + hex(3).toUpperCase();
  const rec = {
    id, type, name, email, org: clip(b.org, 140), role: clip(b.role, 100), phone: clip(b.phone, 40), interest: clip(b.interest, 60),
    zip: type === "resident" ? clip(b.zip, 10).replace(/[^0-9-]/g, "") : "", msg: clip(b.msg, 1500), source: clip(b.source, 80),
    country: (request.cf && request.cf.country) || null, ipHash, createdAt,
  };
  const out = { ok: true, id, type };
  if (type === "developer") {
    const key = "sbx_" + hex(16);
    rec.apiKeyHash = await sha256hex(key);
    out.apiKey = key;
    await env.REGISTRY.put("key:" + rec.apiKeyHash, id);
  }
  if (type === "resident") { rec.cnode = "cnode-sbx-" + hex(5); out.cnode = rec.cnode; }
  await env.REGISTRY.put("reg:" + createdAt + ":" + id, JSON.stringify(rec));
  return json(out, 201, { "Cache-Control": "no-store" });
}

async function adminList(request, env) {
  const auth = request.headers.get("Authorization") || "";
  const want = String(env.ADMIN_TOKEN || "").trim();
  if (!want || auth.trim() !== "Bearer " + want) return json({ error: "Not authorized" }, 401, { "Cache-Control": "no-store" });
  const keys = [];
  let cursor;
  do {
    const r = await env.REGISTRY.list({ prefix: "reg:", cursor });
    keys.push(...r.keys.map((k) => k.name));
    cursor = r.list_complete ? null : r.cursor;
  } while (cursor && keys.length < 5e3);
  const regs = (await Promise.all(keys.map((k) => env.REGISTRY.get(k, "json")))).filter(Boolean).reverse();
  return json({ count: regs.length, registrations: regs }, 200, { "Cache-Control": "no-store" });
}

async function mia() {
  const get = async (u) => { const r = await fetch(u, { signal: AbortSignal.timeout(6e3) }); if (!r.ok) throw new Error("HTTP " + r.status); return r.json(); };
  const [st, he] = await Promise.allSettled([get("https://mia.unykorn.ai/api/stats"), get("https://mia.unykorn.ai/api/health")]);
  const s = st.status === "fulfilled" ? st.value : null, h = he.status === "fulfilled" ? he.value : null;
  return {
    source: "https://mia.unykorn.ai", sandbox: true, countyAdopted: false, fetchedAt: new Date().toISOString(),
    stats: s ? { gcodes: s.gcodes, cnodes: s.cnodes, credentials: s.credentials, receiptChain: s.receiptChain } : null,
    health: h ? { ok: h.ok, chain: h.chain ? { ok: h.chain.ok, length: h.chain.length, head: h.chain.head } : null } : null,
  };
}

// Edge-cache a JSON producer. Healthy responses cache for `ttl`; degraded ones for 15 s so
// a node blip does not pin "unavailable" for minutes.
// The cache is best-effort: if it errors, serve the live read rather than a 500.
async function cached(url, ctx, path, ttl, produce, healthy) {
  const key = new Request(url.origin + path, { method: "GET" });
  let cache = null;
  try { cache = caches.default; const hit = await cache.match(key); if (hit) return hit; } catch { cache = null; }
  const data = await produce();
  const res = json(data, 200, { "Cache-Control": `public, max-age=${healthy(data) ? ttl : 15}` });
  if (cache) { try { ctx.waitUntil(cache.put(key, res.clone()).catch(() => {})); } catch { /* ignore */ } }
  return res;
}

export default {
  async fetch(request, env, ctx) {
    const url = new URL(request.url);
    const p = url.pathname;
    if (request.method === "OPTIONS") return new Response(null, { status: 204, headers: CORS });
    if (!p.startsWith("/api/")) return env.ASSETS.fetch(request);
    if (p === "/api/register") {
      if (request.method !== "POST") return json({ error: "Use POST" }, 405);
      const origin = request.headers.get("Origin");
      if (origin && !/^https:\/\/(stablecoins|xrplstables)\.unykorn\.ai$/.test(origin)) return json({ error: "Forbidden origin" }, 403);
      return register(request, env);
    }
    if (request.method !== "GET") return json({ error: "Read-only public deployment: write operations are disabled." }, 403);
    const deps = { kv: env.REGISTRY };
    if (p === "/api/admin/registrations") return adminList(request, env);
    if (p === "/api/mia") return cached(url, ctx, "/api/mia", 30, mia, (m) => !!m.stats);
    if (p === "/api/health") return json({ status: "online", service: "UnyKorn Stablecoins API", chains: ["XRPL", "Polygon PoS"], mode: "read-only (plus POST /api/register)", timestamp: new Date().toISOString() });
    if (p === "/api/market") return cached(url, ctx, "/api/market", 600, () => market(deps), (m) => m.live);
    if (p === "/api/regulation") {
      // Sourced regulatory dataset (jurisdictions, Forge control mandates, Basel notes). Not legal advice.
      const r = await env.ASSETS.fetch(new Request(url.origin + "/data/regulation.json"));
      if (!r.ok) return json({ error: "Regulatory dataset unavailable" }, 503);
      return new Response(r.body, { status: 200, headers: { "Content-Type": "application/json; charset=utf-8", ...CORS, "Cache-Control": "public, max-age=3600" } });
    }
    if (p === "/api/contracts" || p === "/api/contracts/list") return json({ contracts: CONTRACTS, baseUrl: "/contracts/" });
    if (p === "/api/x402/demo" || p === "/api/x402/query") return x402(request);
    if (p === "/api/proof") return cached(url, ctx, "/api/proof", 120, () => proof(deps), (d) => d.summary.unavailable === 0 && d.summary.failed === 0 && d.summary.servedFromCache === 0 && !d.accounts.xrpl.error && !d.accounts.polygon.error);
    if (p === "/api/pilot") return cached(url, ctx, "/api/pilot", 60, () => pilot(deps), (d) => !d.xrpl.error && !d.polygon.error);
    return json({ error: "This endpoint is disabled on the public deployment.", docs: "/docs/#api" }, /^\/api\/(xrpl|accounts|vault|settlement|deployment|polygon)/.test(p) ? 403 : 404);
  },
};
