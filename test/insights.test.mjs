// Insights: SEO completeness, structured data, geo coverage and sourcing for the November 2026 set.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync, existsSync } from "node:fs";

const root = new URL("../public/", import.meta.url);
const read = (rel) => readFileSync(new URL(rel, root), "utf8");
const ORIGIN = "https://stablecoins.unykorn.ai";

export const NEW_PAGES = [
  { slug: "why-we-built-unykorn-stablecoins", minSources: 3 },
  { slug: "global-stablecoin-regulation-2026", minSources: 8, regions: ["United States", "European Union", "United Kingdom", "Singapore", "Hong Kong", "United Arab Emirates", "Japan", "Switzerland"] },
  { slug: "stablecoin-market-2026", minSources: 3 },
  { slug: "stablecoin-insights-2026", minSources: 6 },
  { slug: "btc402-bitcoin-data-paid-per-call", minSources: 6 },
];

const meta = (html, attr, name) => (html.match(new RegExp(`<meta ${attr}="${name}" content="([^"]*)"`)) || [])[1];
const jsonLd = (html) => [...html.matchAll(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/g)].flatMap((m) => { const j = JSON.parse(m[1]); return j["@graph"] ? j["@graph"] : [j]; });

for (const p of NEW_PAGES) {
  test(`insight ${p.slug}: complete SEO head`, () => {
    assert.ok(existsSync(new URL(`insights/${p.slug}.html`, root)), "page missing");
    const h = read(`insights/${p.slug}.html`);
    const title = (h.match(/<title>([^<]+)<\/title>/) || [])[1];
    assert.ok(title && title.length >= 30 && title.length <= 70, `title length ${title && title.length}`);
    const desc = meta(h, "name", "description");
    assert.ok(desc && desc.length >= 110 && desc.length <= 170, `description length ${desc && desc.length}`);
    assert.match(h, new RegExp(`<link rel="canonical" href="${ORIGIN}/insights/${p.slug}">`));
    for (const [a, n] of [["property", "og:title"], ["property", "og:description"], ["property", "og:url"], ["property", "og:image"], ["property", "og:type"], ["name", "twitter:card"], ["name", "keywords"], ["property", "article:published_time"]]) {
      assert.ok(meta(h, a, n), `missing ${n}`);
    }
    assert.equal(meta(h, "property", "og:type"), "article");
    assert.match(meta(h, "property", "og:image"), /^https:\/\/stablecoins\.unykorn\.ai\/assets\/og-card\.png$/);
    assert.ok(meta(h, "name", "keywords").split(",").length >= 6, "at least 6 keywords");
  });

  test(`insight ${p.slug}: valid Article + Breadcrumb structured data`, () => {
    const h = read(`insights/${p.slug}.html`);
    const ld = jsonLd(h);
    const art = ld.find((x) => x["@type"] === "Article" || x["@type"] === "NewsArticle");
    assert.ok(art, "no Article JSON-LD");
    for (const k of ["headline", "description", "datePublished", "dateModified", "author", "publisher", "mainEntityOfPage", "keywords", "image", "inLanguage"]) assert.ok(art[k], `Article missing ${k}`);
    assert.equal(art.author.name, "UnyKorn LLC");
    assert.equal(art.mainEntityOfPage, `${ORIGIN}/insights/${p.slug}`);
    assert.ok(Array.isArray(art.spatialCoverage) && art.spatialCoverage.length >= 1, "geo: spatialCoverage");
    const bc = ld.find((x) => x["@type"] === "BreadcrumbList");
    assert.ok(bc && bc.itemListElement.length === 3, "breadcrumb Home > Insights > page");
  });

  test(`insight ${p.slug}: sourced, honest, no forbidden strings`, () => {
    const h = read(`insights/${p.slug}.html`);
    const sources = (h.match(/<ul class="sources">([\s\S]*?)<\/ul>/) || [])[1] || "";
    assert.ok((sources.match(/href="https:\/\//g) || []).length >= p.minSources, "too few sources");
    assert.doesNotMatch(h, /UNYKORN 7777|BitGo|2549008J7LUHSQ73SI26|\bUBEC\b|TROPTIONS|guaranteed|insured stablecoin|zero-knowledge/i);
    assert.doesNotMatch(h, /\btonight\b|this week/i);
    assert.match(h, /not (legal|investment) advice/i);
    for (const r of p.regions || []) assert.match(h, new RegExp(`<h2[^>]*>[^<]*${r}`), `region section: ${r}`);
  });
}

test("insights hub, homepage and sitemap list the new pages", () => {
  const hub = read("insights/index.html");
  const home = read("index.html");
  const sm = read("sitemap.xml");
  for (const p of NEW_PAGES) {
    assert.match(hub, new RegExp(`href="/insights/${p.slug}"`), "hub link " + p.slug);
    assert.match(sm, new RegExp(`<loc>${ORIGIN}/insights/${p.slug}</loc>`), "sitemap " + p.slug);
  }
  assert.ok(NEW_PAGES.filter((p) => home.includes(`/insights/${p.slug}`)).length >= 3, "homepage features the new insights");
  assert.ok(jsonLd(hub).some((x) => x["@type"] === "CollectionPage"), "hub CollectionPage JSON-LD");
  assert.ok(jsonLd(home).some((x) => x["@type"] === "Organization"), "homepage Organization JSON-LD");
});

test("market insight hydrates live figures from /api/market and keeps a dated fallback", () => {
  const h = read("insights/stablecoin-market-2026.html");
  assert.match(h, /data-market="total"/);
  assert.match(h, /DefiLlama/);
  assert.match(h, /10 Nov 2026/);
});

test("UnyKorn systems band and verified listings are rendered sitewide by site.js", () => {
  const js = read("assets/site.js");
  assert.match(js, /UnyKorn systems/);
  assert.match(js, /btc402\.genesis402\.com/);
  for (const u of ["8004scan.io/agents/base/95721", "x402scan.com/server/twin.unykorn.org", "npmjs.com/package/genesis402-mcp", "github.com/FTHTrading/btc402-verify"]) assert.ok(js.includes(u), "listing " + u);
  assert.doesNotMatch(js, /bazaar/i, "Coinbase Bazaar listing not verified; no badge");
});
