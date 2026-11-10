// Market data for /api/market: read live from DefiLlama's public stablecoin API, keep a
// last-good copy in KV, and fall back to a dated snapshot only when neither is available.
const LLAMA = "https://stablecoins.llama.fi/stablecoins?includePrices=false";

export const REGULATION = {
  US_GENIUS: "Signed 2025-07-18; effective earlier of 2027-01-18 or 120 days after final rules; OCC proposal 2026-02-25",
  US_CLARITY: "Senate cloture failed 49-50 on 2026-09-15",
  EU_MiCA: "CASP transitional period ended 2026-07-01",
  UK_FCA: "Final rules 2026-06-30; regime starts 2027-10-25",
  HK: "Stablecoins Ordinance effective 2025-08-01; first licences 2026-04-10",
  SG_MAS: "Consultation 2026-09-01 to 2026-10-16 (framework not yet in force)",
  BCBS: "Crypto standard implementation 2026-01-01; expedited review announced 2026-02-25",
};
export const REG_SOURCES = [
  "https://www.mofo.com/resources/insights/260306-summary-and-analysis-of-the-occ-s-proposed-rule",
  "https://www.coindesk.com/policy/2026/09/15/crypto-clarity-act-flames-out-in-failed-u-s-senate-vote",
  "https://www.fca.org.uk/news/press-releases/fca-sets-landmark-crypto-rules-cement-uks-place-global-hub",
  "https://www.hkma.gov.hk/eng/news-and-media/press-releases/2026/04/20260410-4/",
  "https://www.bis.org/press/p260225.htm",
];

// Dated snapshot, used only when the live read and the KV copy are both unavailable.
// Source: DefiLlama stablecoins API, read 2026-11-10T00:00Z (USD-pegged circulating supply).
export const SNAPSHOT = {
  asOf: "2026-11-10",
  totalMarketCapUSD: 2937e8,
  top: [["USDT", 1762e8], ["USDC", 704e8], ["USDS", 54e8], ["USDe", 50e8], ["DAI", 47e8], ["USD1", 33e8], ["PYUSD", 27e8], ["USDG", 27e8], ["RLUSD", 27e8], ["USDf", 17e8]].map(([symbol, marketCapUSD]) => ({ symbol, marketCapUSD })),
};

function summarize(j) {
  const usd = (j.peggedAssets || [])
    .filter((a) => a.pegType === "peggedUSD")
    .map((a) => ({ symbol: a.symbol, name: a.name, marketCapUSD: Number((a.circulating && a.circulating.peggedUSD) || 0) }))
    .filter((a) => a.marketCapUSD > 0)
    .sort((a, b) => b.marketCapUSD - a.marketCapUSD);
  if (!usd.length) return null;
  return { totalMarketCapUSD: usd.reduce((s, a) => s + a.marketCapUSD, 0), top: usd.slice(0, 10) };
}

export async function market({ fetch: fetchImpl = fetch, kv, now = Date.now } = {}) {
  const t = new Date(now()).toISOString();
  const base = { regulation: REGULATION, sources: ["https://defillama.com/stablecoins", ...REG_SOURCES], source: "DefiLlama stablecoins API (USD-pegged circulating supply)" };
  try {
    const init = typeof AbortSignal !== "undefined" && AbortSignal.timeout ? { signal: AbortSignal.timeout(15000) } : {};
    const r = await fetchImpl(LLAMA, init);
    if (!r.ok) throw new Error("HTTP " + r.status);
    const s = summarize(await r.json());
    if (!s) throw new Error("empty");
    if (kv) { try { await kv.put("cache:market", JSON.stringify({ at: t, data: s })); } catch {} }
    return { ...base, live: true, stale: false, asOf: t, ...s };
  } catch {
    let prev = null;
    if (kv) { try { prev = await kv.get("cache:market", "json"); } catch {} }
    if (prev && prev.data) return { ...base, live: false, stale: true, asOf: prev.at, ...prev.data, note: "Live read unavailable; showing the last live read." };
    return { ...base, live: false, stale: true, asOf: SNAPSHOT.asOf, totalMarketCapUSD: SNAPSHOT.totalMarketCapUSD, top: SNAPSHOT.top, note: "Live read unavailable; showing the dated snapshot." };
  }
}
