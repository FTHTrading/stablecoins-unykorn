// Live proof layer for stablecoins.unykorn.ai.
//
// Rules (see docs/decisions/ADR-0001-live-proof-reads.md):
//   1. A failed chain read is "unavailable" (null + error), never 0 and never "failed tx".
//   2. Every read walks a list of public nodes; rate-limit codes, dead tenants and pruned
//      (null) answers move on to the next node.
//   3. A confirmed transaction is final, so it is cached once in KV and served from cache
//      (marked stale, with verifiedAt) if every node is down.
//   4. Account state (obligations, supply) keeps a last-good copy in KV, written at most
//      every 15 minutes, served marked stale with lastVerifiedAt during an outage.

// Endpoint order checked 2026-11-10 FROM THE CLOUDFLARE EDGE (wrangler dev --remote probe):
//   XRPL: s2/s1.ripple.com:51234 answer with validated data. xrpl.ws, xrplcluster.com and xrpl.link
//   are one cluster whose per-IP hourly quota is exhausted by Cloudflare's shared egress
//   ("slowDown: units quota 500000 per 3600s"), so they are last-resort only.
//   Polygon receipts: drpc.org and the public QuickNode endpoint answer; 1rpc.io hits a plan limit
//   (and returns null for old receipts); publicnode returns 429 / refuses archive reads.
export const XRPL_RPC = ["https://s2.ripple.com:51234/", "https://s1.ripple.com:51234/", "https://xrpl.ws/", "https://xrplcluster.com/", "https://xrpl.link/"];
export const POLYGON_RPC = ["https://polygon.drpc.org", "https://rpc-mainnet.matic.quiknode.pro", "https://1rpc.io/matic", "https://polygon-bor-rpc.publicnode.com"];

export const ISSUER = "rfoXVXYvBjwS2bTVvEZdZmg6G1d78fBdzr";
export const TOKEN = "0xA0B7C74C4025ef06056DF0127DB5F6AA26b80481";
export const ORACLE = "0x39B7256212D045cE13aDCc3BdB3C3C5f5e8fAA24";
export const VAULT = "0xC0f765AF24a655009a76C52aaCe2108cbc86AFdD";

export const TXS = [
  ["Issuer AccountSet: DefaultRipple + domain", "xrpl", "D9BFB0AAA27E6BCB0E8AFB432611E35B52783824D618E3010FB54A657CA8A62C"],
  ["Holder trust line opened (TrustSet)", "xrpl", "6EEC6BD9914FE8A689883417D4ED2A3E05C3A4E516E838D2BCA337A17C7C7402"],
  ["First issuance: 10 AET", "xrpl", "FCF6DC44CB20FB28D20EF837D26422A67880C31E0FDDE87C14CC5BED345E833B"],
  ["Workflow test issuance: 50,000 AET", "xrpl", "8DEE18D18843B968CC6F80B5DD5CC112E1D482F69D6ADF7A8554AA141626DF5B"],
  ["NFT asset-record test mint", "xrpl", "6EFB235CF0CB7EA1F2DFE8B09AF0417305702FC1432A41E2AD8FD1DA478CF89C"],
  ["AET-USD genesis mint (10 units)", "polygon", "0xc0039e49711af9444e2258b93857be2f5fd913f99cad9480f6f01c4ae7fe4040"],
  ["AET-USD workflow test mint (50,000 units)", "polygon", "0xc2cc45aec0078f81b99ede6644738f7d5fa01a2b5776163e7b0d42d0cfdd6daa"],
  ["Vault asset intake", "polygon", "0x3b4be26ea66542176c9a072bfb7e3783de6812283df65edfac79c5783774f481"],
];

const XRPL_RETRY = new Set(["tooBusy", "slowDown", "noNetwork", "noCurrent", "noClosed", "amendmentBlocked", "notSynced", "failedToForward", "internal", "highFee"]);
const RIPPLE_EPOCH = 946684800;
const LASTGOOD_MIN_MS = 15 * 60e3;
const TIMEOUT_MS = 7000;

async function post(fetchImpl, url, body) {
  const init = { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(body) };
  if (typeof AbortSignal !== "undefined" && AbortSignal.timeout) init.signal = AbortSignal.timeout(TIMEOUT_MS);
  const r = await fetchImpl(url, init);
  if (!r.ok) throw new Error("HTTP " + r.status);
  return r.json();
}

// XRPL JSON-RPC. Returns `result`, or null if no node gave a usable answer.
// txnNotFound / actNotFound move on (a node without full history says it too). Only when EVERY
// node answered not-found is { error, notFoundEverywhere: true } returned; if any node failed,
// the answer is unknown (null), never "not found". `accept(result)` lets a caller skip answers
// that are well-formed but not final (e.g. validated:false) and ask the next node.
export async function xrplCall(method, params, { fetch: fetchImpl = fetch, accept = () => true } = {}) {
  let notFound = null, notFoundCount = 0;
  for (const url of XRPL_RPC) {
    try {
      const j = await post(fetchImpl, url, { method, params: [params] });
      const res = j && j.result;
      if (!res || typeof res !== "object") continue;
      if (res.error) {
        if (res.error === "txnNotFound" || res.error === "actNotFound") { notFound = res.error; notFoundCount++; }
        continue; // rate limits, unknown errors, not-found: try the next node rather than trust one node
      }
      if (!accept(res)) continue;
      return res;
    } catch { /* next node */ }
  }
  return notFound && notFoundCount === XRPL_RPC.length ? { error: notFound, notFoundEverywhere: true } : null;
}

// Expected result shape per method; a node that answers with anything else is skipped.
const HEX = /^0x[0-9a-fA-F]*$/;
const SHAPE = {
  eth_call: (r) => typeof r === "string" && HEX.test(r) && r.length > 2,
  eth_blockNumber: (r) => typeof r === "string" && HEX.test(r) && r.length > 2,
  eth_getCode: (r) => typeof r === "string" && HEX.test(r),
  eth_getTransactionReceipt: (r) => typeof r === "object" && !Array.isArray(r) && (r.status === "0x1" || r.status === "0x0"),
  eth_getBlockByNumber: (r) => typeof r === "object" && !Array.isArray(r),
};

// EVM JSON-RPC. Returns `result`, or null if no node gave a non-null, well-formed, non-error answer.
export async function evmCall(method, params, { fetch: fetchImpl = fetch } = {}) {
  const valid = SHAPE[method] || (() => true);
  for (const url of POLYGON_RPC) {
    try {
      const j = await post(fetchImpl, url, { jsonrpc: "2.0", id: 1, method, params });
      if (!j || j.error || j.result == null || !valid(j.result)) continue;
      return j.result;
    } catch { /* next node */ }
  }
  return null;
}

const iso = (ms) => new Date(ms).toISOString();
const decodeDomain = (hex) => { try { return decodeURIComponent(hex.replace(/(..)/g, "%$1")); } catch { return null; } };

async function readJSON(kv, key) { if (!kv) return null; try { return await kv.get(key, "json"); } catch { return null; } }
async function writeJSON(kv, key, value) { if (!kv) return; try { await kv.put(key, JSON.stringify(value)); } catch { /* cache is best-effort */ } }

// Write a last-good snapshot if none exists or the stored one is older than 15 minutes.
async function saveLastGood(kv, key, data, nowMs) {
  const prev = await readJSON(kv, key);
  if (prev && nowMs - Date.parse(prev.at) < LASTGOOD_MIN_MS) return;
  await writeJSON(kv, key, { at: iso(nowMs), data });
}

async function withLastGood(kv, key, live, error, nowMs) {
  if (live) { await saveLastGood(kv, key, live, nowMs); return { ...live, stale: false, lastVerifiedAt: iso(nowMs) }; }
  const prev = await readJSON(kv, key);
  if (prev && prev.data) return { ...prev.data, stale: true, lastVerifiedAt: prev.at, error };
  return { error, stale: false, lastVerifiedAt: null };
}

const validatedLedgerAnswer = (r) =>
  Number.isInteger(r.ledger_index) &&
  (r.validated === true || (r.validated === undefined && r.status === "success" && typeof r.ledger_hash === "string" && /^[0-9A-Fa-f]{64}$/.test(r.ledger_hash)));

async function readXrplAccount(deps) {
  const [gb, ai] = await Promise.all([
    // Only a validated-ledger answer counts; anything else asks the next node. Ripple's s1/s2 omit
    // `validated` on gateway_balances but return the validated ledger's hash and index.
    xrplCall("gateway_balances", { account: ISSUER, ledger_index: "validated" }, { ...deps, accept: validatedLedgerAnswer }),
    xrplCall("account_info", { account: ISSUER, ledger_index: "validated" }, { ...deps, accept: (r) => r.validated === true && !!r.account_data }),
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

async function readPolygonToken(deps) {
  const [sup, bn] = await Promise.all([
    evmCall("eth_call", [{ to: TOKEN, data: "0x18160ddd" }, "latest"], deps),
    evmCall("eth_blockNumber", [], deps),
  ]);
  if (sup == null) return null;
  return { totalSupply: Number(BigInt(sup)) / 1e6, blockNumber: bn != null ? Number(BigInt(bn)) : null };
}

export async function pilot(deps = {}) {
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
      network: "XRPL Mainnet", issuer: ISSUER, currency: "AET", explorer: `https://livenet.xrpl.org/accounts/${ISSUER}`,
      obligations: xrpl.obligations ?? null, ledgerIndex: xrpl.ledgerIndex ?? null, flags: xrpl.flags ?? null,
      domain: xrpl.domain ?? null, mintedNFTokens: xrpl.mintedNFTokens ?? null,
      stale: xrpl.stale, lastVerifiedAt: xrpl.lastVerifiedAt, ...(xrpl.error ? { error: xrpl.error } : {}),
    },
    polygon: {
      network: "Polygon PoS (137)", token: TOKEN, decimals: 6, explorer: `https://polygonscan.com/token/${TOKEN}`,
      totalSupply: polygon.totalSupply ?? null, blockNumber: polygon.blockNumber ?? null,
      stale: polygon.stale, lastVerifiedAt: polygon.lastVerifiedAt, ...(polygon.error ? { error: polygon.error } : {}),
    },
  };
}

async function liveTx(net, hash, deps) {
  if (net === "xrpl") {
    const r = await xrplCall("tx", { transaction: hash }, { ...deps, accept: (x) => x.validated === true });
    if (!r) return null;
    if (r.notFoundEverywhere) return { status: "NOT_FOUND", result: "txnNotFound", success: false };
    const res = r.meta && r.meta.TransactionResult;
    if (!r.validated || !res) return null; // not yet validated on that node: unknown, not failed
    return {
      status: res === "tesSUCCESS" ? "CONFIRMED" : "FAILED", success: res === "tesSUCCESS", result: res, type: r.TransactionType ?? null,
      ledger: r.ledger_index ?? null, time: r.date ? new Date((r.date + RIPPLE_EPOCH) * 1e3).toISOString().replace(".000Z", "Z") : null,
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

async function txWithCache(label, net, hash, deps, nowMs) {
  const explorer = net === "xrpl" ? `https://livenet.xrpl.org/transactions/${hash}` : `https://polygonscan.com/tx/${hash}`;
  const base = { label, hash, network: net === "xrpl" ? "XRPL Mainnet" : "Polygon PoS", explorer };
  const key = "cache:tx:" + hash;
  let live = null;
  try { live = await liveTx(net, hash, deps); } catch { live = null; }
  if (live && live.status === "NOT_FOUND") {
    // A transaction we have already seen confirmed cannot become "not found"; trust the record.
    const prev = await readJSON(deps.kv, key);
    if (prev && prev.tx && prev.tx.status === "CONFIRMED") return { ...base, ...prev.tx, stale: true, verifiedAt: prev.verifiedAt, note: "Nodes returned not-found (likely without full history); showing the last live confirmation. A confirmed transaction is final." };
  }
  if (live) {
    if (live.status === "CONFIRMED") {
      const prev = await readJSON(deps.kv, key);
      if (!prev) await writeJSON(deps.kv, key, { verifiedAt: iso(nowMs), tx: live });
    }
    return { ...base, ...live, stale: false, verifiedAt: iso(nowMs) };
  }
  const prev = await readJSON(deps.kv, key);
  if (prev && prev.tx) return { ...base, ...prev.tx, stale: true, verifiedAt: prev.verifiedAt, note: "Public nodes unavailable; showing the last live confirmation. A confirmed transaction is final." };
  return { ...base, status: "UNAVAILABLE", success: null, result: "UNAVAILABLE", ledger: null, time: null, stale: false, verifiedAt: null };
}

export async function proof(deps = {}) {
  const now = deps.now || Date.now;
  const t = now();
  const [txs, p, tokenB, oracleB, vaultB] = await Promise.all([
    Promise.all(TXS.map(([l, n, h]) => txWithCache(l, n, h, deps, t))),
    pilot(deps),
    evmCall("eth_getCode", [TOKEN, "latest"], deps),
    evmCall("eth_getCode", [ORACLE, "latest"], deps),
    evmCall("eth_getCode", [VAULT, "latest"], deps),
  ]);
  const size = (c) => (typeof c === "string" && c.startsWith("0x") ? (c.length - 2) / 2 : null);
  const summary = {
    total: txs.length,
    confirmed: txs.filter((x) => x.success === true).length,
    failed: txs.filter((x) => x.success === false).length,
    unavailable: txs.filter((x) => x.success === null).length,
    servedFromCache: txs.filter((x) => x.stale).length,
  };
  return {
    fetchedAt: iso(t),
    method: "Live queries to public XRPL (tx, account_info, gateway_balances) and Polygon (eth_getTransactionReceipt, eth_getCode, eth_call) nodes, with fallback across several public nodes. A lookup that fails on every node is reported as UNAVAILABLE, never as zero or as a failed transaction.",
    summary,
    transactions: txs,
    accounts: {
      xrpl: { issuer: ISSUER, obligations: p.xrpl.obligations, ledgerIndex: p.xrpl.ledgerIndex, domain: p.xrpl.domain, mintedNFTokens: p.xrpl.mintedNFTokens, flags: p.xrpl.flags, stale: p.xrpl.stale, lastVerifiedAt: p.xrpl.lastVerifiedAt, ...(p.xrpl.error ? { error: p.xrpl.error } : {}) },
      polygon: { token: TOKEN, totalSupply: p.polygon.totalSupply, blockNumber: p.polygon.blockNumber, stale: p.polygon.stale, lastVerifiedAt: p.polygon.lastVerifiedAt, ...(p.polygon.error ? { error: p.polygon.error } : {}), code: { token: size(tokenB), oracle: size(oracleB), vault: size(vaultB) } },
    },
    bytecodeVerification: [
      { contract: "ProofOfFundsOracle", address: ORACLE, result: "EXACT_MATCH", compiler: "solc 0.8.24, optimizer 200", sourceSha256: "af86a15be1bb43b961ce3e963201749f491f36f37b9f7885c777bc3b4832fda0" },
      { contract: "AeternaSovereignDollar", address: TOKEN, result: "NO_MATCH_SOURCE_REVISED_AFTER_DEPLOY" },
      { contract: "SovereignRwaCustodialVault", address: VAULT, result: "SOURCE_NOT_PUBLISHED" },
    ],
    tests: { suite: "adversarial_institutional_test.js", passed: 14, total: 14, runtime: "Ganache in-memory EVM, solc 0.8.24, ethers v6", runAt: "2026-09-17", published: false, note: "Test file not yet published; result is self-reported." },
  };
}
