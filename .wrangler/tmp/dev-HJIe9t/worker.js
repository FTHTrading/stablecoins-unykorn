var __defProp = Object.defineProperty;
var __name = (target, value) => __defProp(target, "name", { value, configurable: true });

// src/live.js
var XRPL_RPC = ["https://xrpl.ws/", "https://xrplcluster.com/", "https://xrpl.link/"];
var POLYGON_RPC = ["https://polygon.drpc.org", "https://1rpc.io/matic", "https://polygon-bor-rpc.publicnode.com"];
var ISSUER = "rfoXVXYvBjwS2bTVvEZdZmg6G1d78fBdzr";
var TOKEN = "0xA0B7C74C4025ef06056DF0127DB5F6AA26b80481";
var ORACLE = "0x39B7256212D045cE13aDCc3BdB3C3C5f5e8fAA24";
var VAULT = "0xC0f765AF24a655009a76C52aaCe2108cbc86AFdD";
var TXS = [
  ["Issuer AccountSet: DefaultRipple + domain", "xrpl", "D9BFB0AAA27E6BCB0E8AFB432611E35B52783824D618E3010FB54A657CA8A62C"],
  ["Holder trust line opened (TrustSet)", "xrpl", "6EEC6BD9914FE8A689883417D4ED2A3E05C3A4E516E838D2BCA337A17C7C7402"],
  ["First issuance: 10 AET", "xrpl", "FCF6DC44CB20FB28D20EF837D26422A67880C31E0FDDE87C14CC5BED345E833B"],
  ["Workflow test issuance: 50,000 AET", "xrpl", "8DEE18D18843B968CC6F80B5DD5CC112E1D482F69D6ADF7A8554AA141626DF5B"],
  ["NFT asset-record test mint", "xrpl", "6EFB235CF0CB7EA1F2DFE8B09AF0417305702FC1432A41E2AD8FD1DA478CF89C"],
  ["AET-USD genesis mint (10 units)", "polygon", "0xc0039e49711af9444e2258b93857be2f5fd913f99cad9480f6f01c4ae7fe4040"],
  ["AET-USD workflow test mint (50,000 units)", "polygon", "0xc2cc45aec0078f81b99ede6644738f7d5fa01a2b5776163e7b0d42d0cfdd6daa"],
  ["Vault asset intake", "polygon", "0x3b4be26ea66542176c9a072bfb7e3783de6812283df65edfac79c5783774f481"]
];
var XRPL_RETRY = /* @__PURE__ */ new Set(["tooBusy", "slowDown", "noNetwork", "noCurrent", "noClosed", "amendmentBlocked", "notSynced", "failedToForward", "internal", "highFee"]);
var RIPPLE_EPOCH = 946684800;
var LASTGOOD_MIN_MS = 15 * 6e4;
var TIMEOUT_MS = 7e3;
async function post(fetchImpl, url, body) {
  const init = { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(body) };
  if (typeof AbortSignal !== "undefined" && AbortSignal.timeout) init.signal = AbortSignal.timeout(TIMEOUT_MS);
  const r = await fetchImpl(url, init);
  if (!r.ok) throw new Error("HTTP " + r.status);
  return r.json();
}
__name(post, "post");
async function xrplCall(method, params, { fetch: fetchImpl = fetch } = {}) {
  let notFound = null, answered = 0;
  for (const url of XRPL_RPC) {
    try {
      const j = await post(fetchImpl, url, { method, params: [params] });
      const res = j && j.result;
      if (!res) continue;
      if (res.error) {
        if (res.error === "txnNotFound" || res.error === "actNotFound") {
          notFound = res.error;
          answered++;
          continue;
        }
        if (XRPL_RETRY.has(res.error)) continue;
        continue;
      }
      return res;
    } catch {
    }
  }
  return notFound && answered > 0 ? { error: notFound, notFoundEverywhere: true } : null;
}
__name(xrplCall, "xrplCall");
var HEX = /^0x[0-9a-fA-F]*$/;
var SHAPE = {
  eth_call: /* @__PURE__ */ __name((r) => typeof r === "string" && HEX.test(r) && r.length > 2, "eth_call"),
  eth_blockNumber: /* @__PURE__ */ __name((r) => typeof r === "string" && HEX.test(r) && r.length > 2, "eth_blockNumber"),
  eth_getCode: /* @__PURE__ */ __name((r) => typeof r === "string" && HEX.test(r), "eth_getCode"),
  eth_getTransactionReceipt: /* @__PURE__ */ __name((r) => typeof r === "object" && !Array.isArray(r), "eth_getTransactionReceipt"),
  eth_getBlockByNumber: /* @__PURE__ */ __name((r) => typeof r === "object" && !Array.isArray(r), "eth_getBlockByNumber")
};
async function evmCall(method, params, { fetch: fetchImpl = fetch } = {}) {
  const valid = SHAPE[method] || (() => true);
  for (const url of POLYGON_RPC) {
    try {
      const j = await post(fetchImpl, url, { jsonrpc: "2.0", id: 1, method, params });
      if (!j || j.error || j.result == null || !valid(j.result)) continue;
      return j.result;
    } catch {
    }
  }
  return null;
}
__name(evmCall, "evmCall");
var iso = /* @__PURE__ */ __name((ms) => new Date(ms).toISOString(), "iso");
var decodeDomain = /* @__PURE__ */ __name((hex2) => {
  try {
    return decodeURIComponent(hex2.replace(/(..)/g, "%$1"));
  } catch {
    return null;
  }
}, "decodeDomain");
async function readJSON(kv, key) {
  if (!kv) return null;
  try {
    return await kv.get(key, "json");
  } catch {
    return null;
  }
}
__name(readJSON, "readJSON");
async function writeJSON(kv, key, value) {
  if (!kv) return;
  try {
    await kv.put(key, JSON.stringify(value));
  } catch {
  }
}
__name(writeJSON, "writeJSON");
async function saveLastGood(kv, key, data, nowMs) {
  const prev = await readJSON(kv, key);
  if (prev && nowMs - Date.parse(prev.at) < LASTGOOD_MIN_MS) return;
  await writeJSON(kv, key, { at: iso(nowMs), data });
}
__name(saveLastGood, "saveLastGood");
async function withLastGood(kv, key, live, error, nowMs) {
  if (live) {
    await saveLastGood(kv, key, live, nowMs);
    return { ...live, stale: false, lastVerifiedAt: iso(nowMs) };
  }
  const prev = await readJSON(kv, key);
  if (prev && prev.data) return { ...prev.data, stale: true, lastVerifiedAt: prev.at, error };
  return { error, stale: false, lastVerifiedAt: null };
}
__name(withLastGood, "withLastGood");
async function readXrplAccount(deps) {
  const [gb, ai] = await Promise.all([
    xrplCall("gateway_balances", { account: ISSUER, ledger_index: "validated" }, deps),
    xrplCall("account_info", { account: ISSUER, ledger_index: "validated" }, deps)
  ]);
  if (!gb || gb.error) return null;
  const out = { obligations: Number((gb.obligations && gb.obligations.AET) ?? 0), ledgerIndex: gb.ledger_index ?? null };
  if (ai && !ai.error) {
    const f = ai.account_flags;
    if (f) out.flags = { defaultRipple: f.defaultRipple, requireAuthorization: f.requireAuthorization, allowTrustLineClawback: f.allowTrustLineClawback, globalFreeze: f.globalFreeze, noFreeze: f.noFreeze, disableMasterKey: f.disableMasterKey };
    const a = ai.account_data || {};
    out.domain = a.Domain ? decodeDomain(a.Domain) : null;
    out.mintedNFTokens = a.MintedNFTokens ?? 0;
  }
  return out;
}
__name(readXrplAccount, "readXrplAccount");
async function readPolygonToken(deps) {
  const [sup, bn] = await Promise.all([
    evmCall("eth_call", [{ to: TOKEN, data: "0x18160ddd" }, "latest"], deps),
    evmCall("eth_blockNumber", [], deps)
  ]);
  if (sup == null) return null;
  return { totalSupply: Number(BigInt(sup)) / 1e6, blockNumber: bn != null ? Number(BigInt(bn)) : null };
}
__name(readPolygonToken, "readPolygonToken");
async function pilot(deps = {}) {
  const now = deps.now || Date.now;
  const kv = deps.kv;
  const t = now();
  const [x, p] = await Promise.all([readXrplAccount(deps), readPolygonToken(deps)]);
  const xrpl = await withLastGood(kv, "cache:pilot:xrpl", x, "XRPL nodes unavailable (gateway_balances)", t);
  const polygon = await withLastGood(kv, "cache:pilot:polygon", p, "Polygon nodes unavailable (totalSupply)", t);
  return {
    status: "PILOT_NOT_A_REGULATED_STABLECOIN",
    notice: "Proof-of-concept deployments. Not offered to the public; no redemption right.",
    fetchedAt: iso(t),
    xrpl: {
      network: "XRPL Mainnet",
      issuer: ISSUER,
      currency: "AET",
      explorer: `https://livenet.xrpl.org/accounts/${ISSUER}`,
      obligations: xrpl.obligations ?? null,
      ledgerIndex: xrpl.ledgerIndex ?? null,
      flags: xrpl.flags ?? null,
      domain: xrpl.domain ?? null,
      mintedNFTokens: xrpl.mintedNFTokens ?? null,
      stale: xrpl.stale,
      lastVerifiedAt: xrpl.lastVerifiedAt,
      ...xrpl.error ? { error: xrpl.error } : {}
    },
    polygon: {
      network: "Polygon PoS (137)",
      token: TOKEN,
      decimals: 6,
      explorer: `https://polygonscan.com/token/${TOKEN}`,
      totalSupply: polygon.totalSupply ?? null,
      blockNumber: polygon.blockNumber ?? null,
      stale: polygon.stale,
      lastVerifiedAt: polygon.lastVerifiedAt,
      ...polygon.error ? { error: polygon.error } : {}
    }
  };
}
__name(pilot, "pilot");
async function liveTx(net, hash, deps) {
  if (net === "xrpl") {
    const r = await xrplCall("tx", { transaction: hash }, deps);
    if (!r) return null;
    if (r.notFoundEverywhere) return { status: "NOT_FOUND", result: "txnNotFound", success: false };
    const res = r.meta && r.meta.TransactionResult;
    if (!r.validated || !res) return null;
    return {
      status: res === "tesSUCCESS" ? "CONFIRMED" : "FAILED",
      success: res === "tesSUCCESS",
      result: res,
      type: r.TransactionType ?? null,
      ledger: r.ledger_index ?? null,
      time: r.date ? new Date((r.date + RIPPLE_EPOCH) * 1e3).toISOString().replace(".000Z", "Z") : null
    };
  }
  const rc = await evmCall("eth_getTransactionReceipt", [hash], deps);
  if (!rc) return null;
  let time = null;
  if (rc.blockNumber) {
    const b = await evmCall("eth_getBlockByNumber", [rc.blockNumber, false], deps);
    if (b && b.timestamp) time = new Date(Number(BigInt(b.timestamp)) * 1e3).toISOString().replace(".000Z", "Z");
  }
  const ok = rc.status === "0x1";
  return { status: ok ? "CONFIRMED" : "FAILED", success: ok, result: ok ? "status 1 (success)" : "reverted", ledger: rc.blockNumber ? Number(BigInt(rc.blockNumber)) : null, time };
}
__name(liveTx, "liveTx");
async function txWithCache(label, net, hash, deps, nowMs) {
  const explorer = net === "xrpl" ? `https://livenet.xrpl.org/transactions/${hash}` : `https://polygonscan.com/tx/${hash}`;
  const base = { label, hash, network: net === "xrpl" ? "XRPL Mainnet" : "Polygon PoS", explorer };
  const key = "cache:tx:" + hash;
  let live = null;
  try {
    live = await liveTx(net, hash, deps);
  } catch {
    live = null;
  }
  if (live) {
    if (live.status === "CONFIRMED") {
      const prev2 = await readJSON(deps.kv, key);
      if (!prev2) await writeJSON(deps.kv, key, { verifiedAt: iso(nowMs), tx: live });
    }
    return { ...base, ...live, stale: false, verifiedAt: iso(nowMs) };
  }
  const prev = await readJSON(deps.kv, key);
  if (prev && prev.tx) return { ...base, ...prev.tx, stale: true, verifiedAt: prev.verifiedAt, note: "Public nodes unavailable; showing the last live confirmation. A confirmed transaction is final." };
  return { ...base, status: "UNAVAILABLE", success: null, result: "UNAVAILABLE", ledger: null, time: null, stale: false, verifiedAt: null };
}
__name(txWithCache, "txWithCache");
async function proof(deps = {}) {
  const now = deps.now || Date.now;
  const t = now();
  const [txs, p, tokenB, oracleB, vaultB] = await Promise.all([
    Promise.all(TXS.map(([l, n, h]) => txWithCache(l, n, h, deps, t))),
    pilot(deps),
    evmCall("eth_getCode", [TOKEN, "latest"], deps),
    evmCall("eth_getCode", [ORACLE, "latest"], deps),
    evmCall("eth_getCode", [VAULT, "latest"], deps)
  ]);
  const size = /* @__PURE__ */ __name((c) => typeof c === "string" && c.startsWith("0x") ? (c.length - 2) / 2 : null, "size");
  const summary = {
    total: txs.length,
    confirmed: txs.filter((x) => x.success === true).length,
    failed: txs.filter((x) => x.success === false).length,
    unavailable: txs.filter((x) => x.success === null).length,
    servedFromCache: txs.filter((x) => x.stale).length
  };
  return {
    fetchedAt: iso(t),
    method: "Live queries to public XRPL (tx, account_info, gateway_balances) and Polygon (eth_getTransactionReceipt, eth_getCode, eth_call) nodes, with fallback across several public nodes. A lookup that fails on every node is reported as UNAVAILABLE, never as zero or as a failed transaction.",
    summary,
    transactions: txs,
    accounts: {
      xrpl: { issuer: ISSUER, obligations: p.xrpl.obligations, ledgerIndex: p.xrpl.ledgerIndex, domain: p.xrpl.domain, mintedNFTokens: p.xrpl.mintedNFTokens, flags: p.xrpl.flags, stale: p.xrpl.stale, lastVerifiedAt: p.xrpl.lastVerifiedAt, ...p.xrpl.error ? { error: p.xrpl.error } : {} },
      polygon: { token: TOKEN, totalSupply: p.polygon.totalSupply, blockNumber: p.polygon.blockNumber, stale: p.polygon.stale, lastVerifiedAt: p.polygon.lastVerifiedAt, ...p.polygon.error ? { error: p.polygon.error } : {}, code: { token: size(tokenB), oracle: size(oracleB), vault: size(vaultB) } }
    },
    bytecodeVerification: [
      { contract: "ProofOfFundsOracle", address: ORACLE, result: "EXACT_MATCH", compiler: "solc 0.8.24, optimizer 200", sourceSha256: "af86a15be1bb43b961ce3e963201749f491f36f37b9f7885c777bc3b4832fda0" },
      { contract: "AeternaSovereignDollar", address: TOKEN, result: "NO_MATCH_SOURCE_REVISED_AFTER_DEPLOY" },
      { contract: "SovereignRwaCustodialVault", address: VAULT, result: "SOURCE_NOT_PUBLISHED" }
    ],
    tests: { suite: "adversarial_institutional_test.js", passed: 14, total: 14, runtime: "Ganache in-memory EVM, solc 0.8.24, ethers v6", runAt: "2026-09-17", published: false, note: "Test file not yet published; result is self-reported." }
  };
}
__name(proof, "proof");

// src/market.js
var LLAMA = "https://stablecoins.llama.fi/stablecoins?includePrices=false";
var REGULATION = {
  US_GENIUS: "Signed 2025-07-18; effective earlier of 2027-01-18 or 120 days after final rules; OCC proposal 2026-02-25",
  US_CLARITY: "Senate cloture failed 49-50 on 2026-09-15",
  EU_MiCA: "CASP transitional period ended 2026-07-01",
  UK_FCA: "Final rules 2026-06-30; regime starts 2027-10-25",
  HK: "Stablecoins Ordinance effective 2025-08-01; first licences 2026-04-10",
  SG_MAS: "Consultation 2026-09-01 to 2026-10-16 (framework not yet in force)",
  BCBS: "Crypto standard implementation 2026-01-01; expedited review announced 2026-02-25"
};
var REG_SOURCES = [
  "https://www.mofo.com/resources/insights/260306-summary-and-analysis-of-the-occ-s-proposed-rule",
  "https://www.coindesk.com/policy/2026/09/15/crypto-clarity-act-flames-out-in-failed-u-s-senate-vote",
  "https://www.fca.org.uk/news/press-releases/fca-sets-landmark-crypto-rules-cement-uks-place-global-hub",
  "https://www.hkma.gov.hk/eng/news-and-media/press-releases/2026/04/20260410-4/",
  "https://www.bis.org/press/p260225.htm"
];
var SNAPSHOT = {
  asOf: "2026-11-10",
  totalMarketCapUSD: 2937e8,
  top: [["USDT", 1762e8], ["USDC", 704e8], ["USDS", 54e8], ["USDe", 5e9], ["DAI", 47e8], ["USD1", 33e8], ["PYUSD", 27e8], ["USDG", 27e8], ["RLUSD", 27e8], ["USDf", 17e8]].map(([symbol, marketCapUSD]) => ({ symbol, marketCapUSD }))
};
function summarize(j) {
  const usd = (j.peggedAssets || []).filter((a) => a.pegType === "peggedUSD").map((a) => ({ symbol: a.symbol, name: a.name, marketCapUSD: Number(a.circulating && a.circulating.peggedUSD || 0) })).filter((a) => a.marketCapUSD > 0).sort((a, b) => b.marketCapUSD - a.marketCapUSD);
  if (!usd.length) return null;
  return { totalMarketCapUSD: usd.reduce((s, a) => s + a.marketCapUSD, 0), top: usd.slice(0, 10) };
}
__name(summarize, "summarize");
async function market({ fetch: fetchImpl = fetch, kv, now = Date.now } = {}) {
  const t = new Date(now()).toISOString();
  const base = { regulation: REGULATION, sources: ["https://defillama.com/stablecoins", ...REG_SOURCES], source: "DefiLlama stablecoins API (USD-pegged circulating supply)" };
  try {
    const init = typeof AbortSignal !== "undefined" && AbortSignal.timeout ? { signal: AbortSignal.timeout(15e3) } : {};
    const r = await fetchImpl(LLAMA, init);
    if (!r.ok) throw new Error("HTTP " + r.status);
    const s = summarize(await r.json());
    if (!s) throw new Error("empty");
    if (kv) {
      try {
        await kv.put("cache:market", JSON.stringify({ at: t, data: s }));
      } catch {
      }
    }
    return { ...base, live: true, stale: false, asOf: t, ...s };
  } catch {
    let prev = null;
    if (kv) {
      try {
        prev = await kv.get("cache:market", "json");
      } catch {
      }
    }
    if (prev && prev.data) return { ...base, live: false, stale: true, asOf: prev.at, ...prev.data, note: "Live read unavailable; showing the last live read." };
    return { ...base, live: false, stale: true, asOf: SNAPSHOT.asOf, totalMarketCapUSD: SNAPSHOT.totalMarketCapUSD, top: SNAPSHOT.top, note: "Live read unavailable; showing the dated snapshot." };
  }
}
__name(market, "market");

// src/worker.js
var CONTRACTS = ["AeternaSovereignDollar.sol", "GenesisMintCertificateNFT.sol", "HolyGrailStablecoin.sol", "InstitutionalSettlementDollar.sol", "ProofOfFundsOracle.sol", "ProxyAdmin.sol", "QuantumShieldedDollar.sol", "ReserveAttestationOracle.sol", "TransparentUpgradeableProxy.sol"];
var CORS = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Methods": "GET, OPTIONS",
  "Access-Control-Allow-Headers": "Content-Type, X-Payment-Proof, X-Invoice-Id",
  "Access-Control-Expose-Headers": "WWW-Authenticate, X-Invoice-Id, X-Challenge-Nonce, X-Payment-Amount, X-Payment-Currency, X-Expires-At, X-Settlement-Id"
};
var json = /* @__PURE__ */ __name((data, status = 200, extra = {}) => new Response(JSON.stringify(data, null, 2), { status, headers: { "Content-Type": "application/json; charset=utf-8", ...CORS, ...extra } }), "json");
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
      "X-Invoice-Id": id,
      "X-Challenge-Nonce": nonce,
      "X-Payment-Amount": "0.05",
      "X-Payment-Currency": "USDC",
      "X-Expires-At": expiresAt,
      "Cache-Control": "no-store"
    });
  }
  if (!/^0x[0-9a-fA-F]{64}$/.test(proofHdr.trim())) return json({ status: 400, error: "Malformed proof: expected 0x-prefixed 32-byte transaction hash" }, 400, { "Cache-Control": "no-store" });
  const settlementId = `SANDBOX-${Date.now()}`;
  return json({
    status: "SANDBOX_ACCEPTED",
    verifiedOnChain: false,
    receipt: { settlementId, invoiceId: invoiceId || null, proof: proofHdr.trim(), acceptedAt: (/* @__PURE__ */ new Date()).toISOString() },
    data: { message: "Paid resource payload would be returned here.", nextStep: "Production gateways verify the signed authorization through a facilitator, enforce expiry and reject replays." }
  }, 200, { "X-Settlement-Id": settlementId, "Cache-Control": "no-store" });
}
__name(x402, "x402");
var REG_TYPES = ["partner", "developer", "municipality", "resident"];
var clip = /* @__PURE__ */ __name((v, n) => String(v ?? "").trim().slice(0, n), "clip");
var hex = /* @__PURE__ */ __name((n) => [...crypto.getRandomValues(new Uint8Array(n))].map((b) => b.toString(16).padStart(2, "0")).join(""), "hex");
async function sha256hex(s) {
  return [...new Uint8Array(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(s)))].map((b) => b.toString(16).padStart(2, "0")).join("");
}
__name(sha256hex, "sha256hex");
async function register(request, env) {
  if (!env.REGISTRY) return json({ error: "Registration is temporarily unavailable" }, 503);
  const len = Number(request.headers.get("content-length") || 0);
  if (len > 8e3) return json({ error: "Request too large" }, 413);
  let b;
  try {
    b = await request.json();
  } catch {
    return json({ error: "Invalid request" }, 400);
  }
  if (b.website) return json({ ok: true, id: "REG-" + hex(4).toUpperCase() });
  const type = REG_TYPES.includes(b.type) ? b.type : null;
  const name = clip(b.name, 100), email = clip(b.email, 160).toLowerCase();
  if (!type) return json({ error: "Choose who you are registering as" }, 400);
  if (!name) return json({ error: "Enter your name" }, 400);
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return json({ error: "Enter a valid email address" }, 400);
  const ip = request.headers.get("cf-connecting-ip") || "0";
  const ipHash = (await sha256hex("unykorn-reg|" + ip)).slice(0, 16);
  const rlKey = "rl:" + ipHash + ":" + (/* @__PURE__ */ new Date()).toISOString().slice(0, 13);
  const count = Number(await env.REGISTRY.get(rlKey) || 0);
  if (count >= 12) return json({ error: "Too many registrations from this network. Try again in an hour" }, 429);
  await env.REGISTRY.put(rlKey, String(count + 1), { expirationTtl: 3700 });
  const createdAt = (/* @__PURE__ */ new Date()).toISOString();
  const id = "REG-" + createdAt.slice(0, 10).replace(/-/g, "") + "-" + hex(3).toUpperCase();
  const rec = {
    id,
    type,
    name,
    email,
    org: clip(b.org, 140),
    role: clip(b.role, 100),
    phone: clip(b.phone, 40),
    interest: clip(b.interest, 60),
    zip: type === "resident" ? clip(b.zip, 10).replace(/[^0-9-]/g, "") : "",
    msg: clip(b.msg, 1500),
    source: clip(b.source, 80),
    country: request.cf && request.cf.country || null,
    ipHash,
    createdAt
  };
  const out = { ok: true, id, type };
  if (type === "developer") {
    const key = "sbx_" + hex(16);
    rec.apiKeyHash = await sha256hex(key);
    out.apiKey = key;
    await env.REGISTRY.put("key:" + rec.apiKeyHash, id);
  }
  if (type === "resident") {
    rec.cnode = "cnode-sbx-" + hex(5);
    out.cnode = rec.cnode;
  }
  await env.REGISTRY.put("reg:" + createdAt + ":" + id, JSON.stringify(rec));
  return json(out, 201, { "Cache-Control": "no-store" });
}
__name(register, "register");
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
__name(adminList, "adminList");
async function mia() {
  const get = /* @__PURE__ */ __name(async (u) => {
    const r = await fetch(u, { signal: AbortSignal.timeout(6e3) });
    if (!r.ok) throw new Error("HTTP " + r.status);
    return r.json();
  }, "get");
  const [st, he] = await Promise.allSettled([get("https://mia.unykorn.ai/api/stats"), get("https://mia.unykorn.ai/api/health")]);
  const s = st.status === "fulfilled" ? st.value : null, h = he.status === "fulfilled" ? he.value : null;
  return {
    source: "https://mia.unykorn.ai",
    sandbox: true,
    countyAdopted: false,
    fetchedAt: (/* @__PURE__ */ new Date()).toISOString(),
    stats: s ? { gcodes: s.gcodes, cnodes: s.cnodes, credentials: s.credentials, receiptChain: s.receiptChain } : null,
    health: h ? { ok: h.ok, chain: h.chain ? { ok: h.chain.ok, length: h.chain.length, head: h.chain.head } : null } : null
  };
}
__name(mia, "mia");
async function cached(url, ctx, path, ttl, produce, healthy) {
  const key = new Request(url.origin + path, { method: "GET" });
  let cache = null;
  try {
    cache = caches.default;
    const hit = await cache.match(key);
    if (hit) return hit;
  } catch {
    cache = null;
  }
  const data = await produce();
  const res = json(data, 200, { "Cache-Control": `public, max-age=${healthy(data) ? ttl : 15}` });
  if (cache) {
    try {
      ctx.waitUntil(cache.put(key, res.clone()).catch(() => {
      }));
    } catch {
    }
  }
  return res;
}
__name(cached, "cached");
var worker_default = {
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
    if (p === "/api/health") return json({ status: "online", service: "UnyKorn Stablecoins API", chains: ["XRPL", "Polygon PoS"], mode: "read-only (plus POST /api/register)", timestamp: (/* @__PURE__ */ new Date()).toISOString() });
    if (p === "/api/market") return cached(url, ctx, "/api/market", 600, () => market(deps), (m) => m.live);
    if (p === "/api/contracts" || p === "/api/contracts/list") return json({ contracts: CONTRACTS, baseUrl: "/contracts/" });
    if (p === "/api/x402/demo" || p === "/api/x402/query") return x402(request);
    if (p === "/api/proof") return cached(url, ctx, "/api/proof", 120, () => proof(deps), (d) => d.summary.unavailable === 0 && d.summary.servedFromCache === 0 && !d.accounts.xrpl.error && !d.accounts.polygon.error);
    if (p === "/api/pilot") return cached(url, ctx, "/api/pilot", 60, () => pilot(deps), (d) => !d.xrpl.error && !d.polygon.error);
    return json({ error: "This endpoint is disabled on the public deployment.", docs: "/docs/#api" }, /^\/api\/(xrpl|accounts|vault|settlement|deployment|polygon)/.test(p) ? 403 : 404);
  }
};

// ../../../../../../npm/node_modules/wrangler/templates/middleware/middleware-ensure-req-body-drained.ts
var drainBody = /* @__PURE__ */ __name(async (request, env, _ctx, middlewareCtx) => {
  try {
    return await middlewareCtx.next(request, env);
  } finally {
    try {
      if (request.body !== null && !request.bodyUsed) {
        const reader = request.body.getReader();
        while (!(await reader.read()).done) {
        }
      }
    } catch (e) {
      console.error("Failed to drain the unused request body.", e);
    }
  }
}, "drainBody");
var middleware_ensure_req_body_drained_default = drainBody;

// ../../../../../../npm/node_modules/wrangler/templates/middleware/middleware-miniflare3-json-error.ts
function reduceError(e) {
  return {
    name: e?.name,
    message: e?.message ?? String(e),
    stack: e?.stack,
    cause: e?.cause === void 0 ? void 0 : reduceError(e.cause)
  };
}
__name(reduceError, "reduceError");
var jsonError = /* @__PURE__ */ __name(async (request, env, _ctx, middlewareCtx) => {
  try {
    return await middlewareCtx.next(request, env);
  } catch (e) {
    const error = reduceError(e);
    return Response.json(error, {
      status: 500,
      headers: { "MF-Experimental-Error-Stack": "true" }
    });
  }
}, "jsonError");
var middleware_miniflare3_json_error_default = jsonError;

// .wrangler/tmp/bundle-puEcnr/middleware-insertion-facade.js
var __INTERNAL_WRANGLER_MIDDLEWARE__ = [
  middleware_ensure_req_body_drained_default,
  middleware_miniflare3_json_error_default
];
var middleware_insertion_facade_default = worker_default;

// ../../../../../../npm/node_modules/wrangler/templates/middleware/common.ts
var __facade_middleware__ = [];
function __facade_register__(...args) {
  __facade_middleware__.push(...args.flat());
}
__name(__facade_register__, "__facade_register__");
function __facade_invokeChain__(request, env, ctx, dispatch, middlewareChain) {
  const [head, ...tail] = middlewareChain;
  const middlewareCtx = {
    dispatch,
    next(newRequest, newEnv) {
      return __facade_invokeChain__(newRequest, newEnv, ctx, dispatch, tail);
    }
  };
  return head(request, env, ctx, middlewareCtx);
}
__name(__facade_invokeChain__, "__facade_invokeChain__");
function __facade_invoke__(request, env, ctx, dispatch, finalMiddleware) {
  return __facade_invokeChain__(request, env, ctx, dispatch, [
    ...__facade_middleware__,
    finalMiddleware
  ]);
}
__name(__facade_invoke__, "__facade_invoke__");

// .wrangler/tmp/bundle-puEcnr/middleware-loader.entry.ts
var __Facade_ScheduledController__ = class ___Facade_ScheduledController__ {
  constructor(scheduledTime, cron, noRetry) {
    this.scheduledTime = scheduledTime;
    this.cron = cron;
    this.#noRetry = noRetry;
  }
  static {
    __name(this, "__Facade_ScheduledController__");
  }
  #noRetry;
  noRetry() {
    if (!(this instanceof ___Facade_ScheduledController__)) {
      throw new TypeError("Illegal invocation");
    }
    this.#noRetry();
  }
};
function wrapExportedHandler(worker) {
  if (__INTERNAL_WRANGLER_MIDDLEWARE__ === void 0 || __INTERNAL_WRANGLER_MIDDLEWARE__.length === 0) {
    return worker;
  }
  for (const middleware of __INTERNAL_WRANGLER_MIDDLEWARE__) {
    __facade_register__(middleware);
  }
  const fetchDispatcher = /* @__PURE__ */ __name(function(request, env, ctx) {
    if (worker.fetch === void 0) {
      throw new Error("Handler does not export a fetch() function.");
    }
    return worker.fetch(request, env, ctx);
  }, "fetchDispatcher");
  return {
    ...worker,
    fetch(request, env, ctx) {
      const dispatcher = /* @__PURE__ */ __name(function(type, init) {
        if (type === "scheduled" && worker.scheduled !== void 0) {
          const controller = new __Facade_ScheduledController__(
            Date.now(),
            init.cron ?? "",
            () => {
            }
          );
          return worker.scheduled(controller, env, ctx);
        }
      }, "dispatcher");
      return __facade_invoke__(request, env, ctx, dispatcher, fetchDispatcher);
    }
  };
}
__name(wrapExportedHandler, "wrapExportedHandler");
function wrapWorkerEntrypoint(klass) {
  if (__INTERNAL_WRANGLER_MIDDLEWARE__ === void 0 || __INTERNAL_WRANGLER_MIDDLEWARE__.length === 0) {
    return klass;
  }
  for (const middleware of __INTERNAL_WRANGLER_MIDDLEWARE__) {
    __facade_register__(middleware);
  }
  return class extends klass {
    #fetchDispatcher = /* @__PURE__ */ __name((request, env, ctx) => {
      this.env = env;
      this.ctx = ctx;
      if (super.fetch === void 0) {
        throw new Error("Entrypoint class does not define a fetch() function.");
      }
      return super.fetch(request);
    }, "#fetchDispatcher");
    #dispatcher = /* @__PURE__ */ __name((type, init) => {
      if (type === "scheduled" && super.scheduled !== void 0) {
        const controller = new __Facade_ScheduledController__(
          Date.now(),
          init.cron ?? "",
          () => {
          }
        );
        return super.scheduled(controller);
      }
    }, "#dispatcher");
    fetch(request) {
      return __facade_invoke__(
        request,
        this.env,
        this.ctx,
        this.#dispatcher,
        this.#fetchDispatcher
      );
    }
  };
}
__name(wrapWorkerEntrypoint, "wrapWorkerEntrypoint");
var WRAPPED_ENTRY;
if (typeof middleware_insertion_facade_default === "object") {
  WRAPPED_ENTRY = wrapExportedHandler(middleware_insertion_facade_default);
} else if (typeof middleware_insertion_facade_default === "function") {
  WRAPPED_ENTRY = wrapWorkerEntrypoint(middleware_insertion_facade_default);
}
var middleware_loader_entry_default = WRAPPED_ENTRY;
export {
  __INTERNAL_WRANGLER_MIDDLEWARE__,
  middleware_loader_entry_default as default
};
//# sourceMappingURL=worker.js.map
