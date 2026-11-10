# Builds the November 2026 insight pages from the existing article template, with full SEO head,
# Article + Breadcrumb JSON-LD and geo coverage. Re-run after editing content: python scripts/build-insights.py
import json, html, re, os

ROOT = os.path.join(os.path.dirname(__file__), "..", "public")
ORIGIN = "https://stablecoins.unykorn.ai"
PUBLISHED = "2026-11-10"
OG = ORIGIN + "/assets/og-card.png"
tpl = open(os.path.join(ROOT, "insights", "public-stablecoins-2026.html"), encoding="utf-8").read()
HEAD_TAIL = tpl[tpl.index('<link rel="icon"'):tpl.index("</head>")]
BODY_TOP = tpl[tpl.index("<body>"):tpl.index("<main>") + len("<main>")]
FOOTER = tpl[tpl.index("</main>"):]
e = html.escape

PLACES = {
    "Worldwide": {"@type": "Place", "name": "Worldwide"},
    "US": {"@type": "Country", "name": "United States"},
    "EU": {"@type": "Place", "name": "European Union"},
    "UK": {"@type": "Country", "name": "United Kingdom"},
    "SG": {"@type": "Country", "name": "Singapore"},
    "HK": {"@type": "Place", "name": "Hong Kong SAR"},
    "AE": {"@type": "Country", "name": "United Arab Emirates"},
    "JP": {"@type": "Country", "name": "Japan"},
    "CH": {"@type": "Country", "name": "Switzerland"},
}

def head(p):
    url = f"{ORIGIN}/insights/{p['slug']}"
    art = {
        "@context": "https://schema.org", "@type": "Article", "headline": p["h1"][:110], "description": p["desc"],
        "datePublished": PUBLISHED, "dateModified": PUBLISHED, "inLanguage": "en",
        "author": {"@type": "Organization", "name": "UnyKorn LLC", "url": "https://unykorn.ai"},
        "publisher": {"@type": "Organization", "name": "UnyKorn LLC", "logo": {"@type": "ImageObject", "url": ORIGIN + "/assets/logo-color.png"}},
        "mainEntityOfPage": url, "image": OG, "keywords": ", ".join(p["keywords"]),
        "spatialCoverage": [PLACES[g] for g in p["geo"]], "about": p["about"],
    }
    bc = {"@context": "https://schema.org", "@type": "BreadcrumbList", "itemListElement": [
        {"@type": "ListItem", "position": 1, "name": "Home", "item": ORIGIN + "/"},
        {"@type": "ListItem", "position": 2, "name": "Insights", "item": ORIGIN + "/insights/"},
        {"@type": "ListItem", "position": 3, "name": p["short"], "item": url}]}
    return f'''<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>{e(p["title"])}</title>
<meta name="description" content="{e(p["desc"])}">
<meta name="keywords" content="{e(", ".join(p["keywords"]))}">
<meta name="robots" content="index, follow, max-image-preview:large">
<link rel="canonical" href="{url}">
<link rel="alternate" hreflang="en" href="{url}">
<meta property="og:site_name" content="UnyKorn Stablecoins">
<meta property="og:title" content="{e(p["title"])}">
<meta property="og:description" content="{e(p["desc"])}">
<meta property="og:type" content="article">
<meta property="og:url" content="{url}">
<meta property="og:image" content="{OG}">
<meta property="og:locale" content="en_US">
<meta property="article:published_time" content="{PUBLISHED}">
<meta property="article:modified_time" content="{PUBLISHED}">
<meta property="article:section" content="{e(p["section"])}">
<meta name="twitter:card" content="summary_large_image">
<meta name="twitter:title" content="{e(p["title"])}">
<meta name="twitter:description" content="{e(p["desc"])}">
<meta name="twitter:image" content="{OG}">
<script type="application/ld+json">{json.dumps(art, ensure_ascii=False)}</script>
<script type="application/ld+json">{json.dumps(bc, ensure_ascii=False)}</script>
{HEAD_TAIL}</head>
'''

def page(p):
    tags = "".join(f'<span class="tag">{e(t)}</span>' for t in p["tags"])
    sources = "".join(f'<li><a href="{e(u)}" target="_blank" rel="noopener">{e(t)}</a></li>' for t, u in p["sources"])
    body = f'''
<section class="page-hero"><div class="wrap article">
  <div class="eyebrow"><a href="/insights/">Insights</a> · {e(p["section"])}</div>
  <h1>{e(p["h1"])}</h1>
  <p class="lede">{p["lede"]}</p>
  <div class="byline"><span class="post-meta">Nov 10, 2026 · UnyKorn LLC</span>{tags}</div>
</div></section>

<section class="block" style="padding-top:8px"><div class="wrap article">
{p["body"]}
  <p class="src" style="margin-top:22px">Research and technical reference: not legal advice and not investment advice. Figures carry their source and date; regulatory summaries should be confirmed with counsel in the relevant jurisdiction.</p>
  <ul class="sources">{sources}</ul>
  <div class="btnrow" style="margin-top:20px"><a class="btn btn-ghost" href="/insights/">All insights</a><a class="btn btn-primary" href="{p["cta"][1]}">{e(p["cta"][0])}</a></div>
</div></section>
'''
    return head(p) + BODY_TOP + body + FOOTER

S = {  # shared sources
    "genius": ("GENIUS Act enacted: overview, Greenberg Traurig (Jul 2025)", "https://www.gtlaw.com/ar/insights/2025/7/genius-act-enacted-establishing-a-regulatory-framework-for-payment-stablecoins-issued-or-sold-in-the-united-states"),
    "genius_fr": ("GENIUS Act §4(a)(6)(B) lawful-order capability, Federal Register (Apr 2026)", "https://www.govinfo.gov/content/pkg/FR-2026-04-10/html/2026-06963.htm"),
    "occ": ("OCC proposed rule under the GENIUS Act, Morrison Foerster (Mar 2026)", "https://www.mofo.com/resources/insights/260306-summary-and-analysis-of-the-occ-s-proposed-rule"),
    "clarity": ("CLARITY Act fails Senate cloture vote, CoinDesk (15 Sep 2026)", "https://www.coindesk.com/policy/2026/09/15/crypto-clarity-act-flames-out-in-failed-u-s-senate-vote"),
    "mica49": ("MiCA Article 49: redemption at par, ESMA", "https://www.esma.europa.eu/publications-and-data/interactive-single-rulebook/mica/article-49-issuance-and-redeemability-e"),
    "mica50": ("MiCA Article 50: no interest on e-money tokens, ESMA", "https://www.esma.europa.eu/publications-and-data/interactive-single-rulebook/mica/article-50-prohibition-granting-interest"),
    "micaemt": ("Regulation of e-money tokens under MiCA, Lindemann Law", "https://lindemannlaw.ch/insights2/regulation-of-e-money-tokens-under-micar/"),
    "fca": ("FCA sets crypto rules, FCA press release (Jun 2026)", "https://www.fca.org.uk/news/press-releases/fca-sets-landmark-crypto-rules-cement-uks-place-global-hub"),
    "mas": ("MAS finalises stablecoin framework, Morgan Lewis (Aug 2023)", "https://morganlewis.com/pubs/2023/08/monetary-authority-of-singapore-finalises-stablecoin-regulatory-framework"),
    "mas26": ("MAS consults on implementing the stablecoin regime, Reed Smith (2026)", "https://www.reedsmith.com/articles/mas-consults-on-implementation-of-singapore-stablecoin-regime"),
    "hk": ("Hong Kong stablecoin licensing now in effect, Davis Polk", "https://www.davispolk.com/insights/client-update/hong-kong-s-licensing-and-regulatory-framework-stablecoins-now-effect"),
    "hkma": ("HKMA grants first stablecoin issuer licences (10 Apr 2026)", "https://www.hkma.gov.hk/eng/news-and-media/press-releases/2026/04/20260410-4/"),
    "uae": ("CBUAE Payment Token Services Regulation: 10 things to know, CMS", "https://cms.law/en/are/legal-updates/the-new-cbuae-payment-token-services-regulation-10-things-you-need-to-know"),
    "jp": ("Stablecoins under Japan's amended Payment Services Act, IFLR", "https://www.iflr.com/article/2ai02f5kcnevykck8zoqo/sponsored/stablecoins-under-japans-amended-payment-services-act"),
    "bis579": ("BCBS cryptoasset standard amendments, BIS d579 (Jul 2024)", "https://www.bis.org/bcbs/publ/d579.pdf"),
    "bis545": ("BCBS Group 2 exposure limit, BIS d545", "https://www.bis.org/bcbs/publ/d545.pdf"),
    "bispress": ("BCBS announces expedited review of the cryptoasset standard (25 Feb 2026)", "https://www.bis.org/press/p260225.htm"),
    "llama": ("DefiLlama stablecoin dashboard (read 10 Nov 2026)", "https://defillama.com/stablecoins"),
    "rwa": ("rwa.xyz tokenized Treasuries (as of 16 Sep 2026)", "https://app.rwa.xyz/treasuries"),
    "x402": ("Linux Foundation launches the x402 Foundation (2026)", "https://www.linuxfoundation.org/press/linux-foundation-announces-operational-launch-of-x402-foundation-to-standardize-internet-native-payments-for-ai-agents-and-applications"),
    "dextools": ("Stablecoin market tops $320B, DEXTools (Jun 2026)", "https://www.dextools.io/news/stablecoin-market-tops-320-billion-usdc-usdt-june-2026"),
    "proof": ("UnyKorn live on-chain proof (/proof)", ORIGIN + "/proof"),
    "api": ("UnyKorn regulatory dataset (/api/regulation)", ORIGIN + "/api/regulation"),
    "tests": ("Published contract tests and run instructions", ORIGIN + "/contracts/tests/README.txt"),
    "lab": ("UnyKorn Settlement Lab", ORIGIN + "/lab/"),
    "btc402": ("btc402: Bitcoin node data, paid per call (live service)", "https://btc402.genesis402.com/"),
    "btc402proof": ("btc402 proof feed /proof.json (read 10 Nov 2026)", "https://btc402.genesis402.com/proof.json"),
    "btc402verify": ("btc402-verify: open-source record verifier (GitHub)", "https://github.com/FTHTrading/btc402-verify"),
    "8004scan": ("Genesis402 on 8004scan: ERC-8004 agent 95721 on Base", "https://8004scan.io/agents/base/95721"),
    "8004reg": ("ERC-8004 Identity Registry contract on Base (Basescan)", "https://basescan.org/address/0x8004A169FB4a3325136EB29fA0ceB6D2e539a432"),
    "x402scan": ("Genesis402 server on x402scan", "https://www.x402scan.com/server/twin.unykorn.org"),
    "npm": ("genesis402-mcp on npm", "https://www.npmjs.com/package/genesis402-mcp"),
}

PAGES = [
dict(
 slug="why-we-built-unykorn-stablecoins", short="Why we built UnyKorn Stablecoins", section="Company",
 title="Why We Built UnyKorn Stablecoins | Verifiable Infrastructure",
 desc="Digital dollars now run under real law. We built a multi-chain hub where every claim can be checked on public ledgers: live proof, tools and tested code.",
 h1="Why we built UnyKorn Stablecoins.",
 lede="Stablecoins have become regulated payment infrastructure. Anyone building on them needs to check claims, not take them on trust. That is the gap this site fills.",
 tags=["Company", "Verification", "Multi-chain"], geo=["Worldwide", "US"], cta=("See the live proof", "/proof"),
 keywords=["stablecoin infrastructure", "verifiable stablecoin", "proof of reserves", "on-chain proof", "GENIUS Act", "MiCA", "multi-chain stablecoin", "XRPL stablecoin", "Polygon stablecoin", "stablecoin issuer tools"],
 about=[{"@type": "Thing", "name": "Stablecoin infrastructure"}, {"@type": "Thing", "name": "Blockchain verification"}],
 body='''
  <h2>The market grew up</h2>
  <p>In the United States the GENIUS Act became law on 18 July 2025 and takes effect by 18 January 2027 at the latest. The EU's MiCA rules for stablecoins have applied since 30 June 2024, and Hong Kong granted its first issuer licences on 10 April 2026. Stablecoins are now treated as payment instruments, with reserve, redemption and disclosure rules.</p>
  <h2>The gap: claims you cannot check</h2>
  <p>Banks, cities and issuers deciding whether to build on a token need to know what its contract can do, what backs it, and which rules apply where. Too often the answer is a press release. We wanted every answer on this site to link to something a stranger can verify without asking us.</p>
  <div class="pull">If it can be checked on a public ledger, we show the check. If it cannot be checked yet, we say so.</div>
  <h2>What we built</h2>
  <ul class="ticks">
    <li><b>A live proof layer.</b> Each visit to <a href="/proof">/proof</a> reads XRPL and Polygon directly. If a node fails, the page says "unavailable" rather than showing a false zero. On 10 November 2026 it read 8 of 8 pilot transactions confirmed and 50,010 AET outstanding.</li>
    <li><b>A Settlement Lab.</b> The <a href="/lab/">Lab</a> shows what the largest stablecoin contracts let their operators do, with every address and function checked against live Ethereum bytecode. It also includes a Basel capital explorer, an ISO 20022 message builder, and a contract generator that knows what eight jurisdictions require.</li>
    <li><b>Published, tested code.</b> Our reference contracts are published with their source hashes and with Foundry tests that exercise the failure paths. Tests also reproduce the attacks that worked against earlier versions.</li>
    <li><b>A sourced regulatory dataset.</b> Eight regimes, each obligation linked to its source or marked unverified, available at <a href="/api/regulation">/api/regulation</a>.</li>
  </ul>
  <h2>What it is not</h2>
  <p>Our pilot tokens (AET on XRPL, AET-USD on Polygon) prove the tooling works on mainnet. They are not a regulated stablecoin, are not offered to the public and carry no redemption right. The reference contracts have not had an external audit. We publish these limits next to the proof.</p>
  <h2>Who it is for</h2>
  <p>Issuers designing a token, banks assessing one, public agencies exploring settlement, and developers building on dollar rails. <a href="/register">Register</a> for sandbox access or write to us about a design sprint.</p>
''',
 sources=[S["genius"], S["mica49"], S["hkma"], S["proof"], S["lab"], S["tests"], S["api"]]),

dict(
 slug="global-stablecoin-regulation-2026", short="Global stablecoin regulation 2026", section="Regulation",
 title="Global Stablecoin Regulation 2026: US, EU, UK, Asia, Gulf",
 desc="Where stablecoin law stands in November 2026: GENIUS Act, MiCA, UK FCA, Singapore, Hong Kong, UAE, Japan and Switzerland, with Basel rules for banks.",
 h1="Global stablecoin regulation, November 2026.",
 lede="Eight jurisdictions now set the terms for dollar and local-currency stablecoins. Here is where each stands, what it requires, and what it means for builders.",
 tags=["Regulation", "GENIUS Act", "MiCA", "Asia", "Gulf"], geo=["Worldwide", "US", "EU", "UK", "SG", "HK", "AE", "JP", "CH"], cta=("Build with the jurisdiction-aware Forge", "/lab/"),
 keywords=["stablecoin regulation 2026", "GENIUS Act", "MiCA e-money token", "UK stablecoin regime", "Singapore stablecoin framework", "Hong Kong Stablecoins Ordinance", "UAE payment token regulation", "Japan stablecoin law", "FINMA stablecoin", "Basel cryptoasset standard"],
 about=[{"@type": "Legislation", "name": "GENIUS Act"}, {"@type": "Legislation", "name": "Markets in Crypto-Assets Regulation (MiCA)"}, {"@type": "Legislation", "name": "Stablecoins Ordinance (Cap. 656)"}],
 body='''
  <div class="table-wrap"><table>
    <thead><tr><th>Jurisdiction</th><th>Instrument</th><th>Status (Nov 2026)</th><th>On-chain control mandate</th></tr></thead>
    <tbody>
      <tr><td>United States</td><td>GENIUS Act</td><td>Law; effective by 18 Jan 2027</td><td>Freeze, seize and burn capability</td></tr>
      <tr><td>European Union</td><td>MiCA (e-money tokens)</td><td>In force</td><td>None mandated</td></tr>
      <tr><td>United Kingdom</td><td>FCA regime</td><td>Rules final; starts 25 Oct 2027</td><td>None identified</td></tr>
      <tr><td>Singapore</td><td>MAS framework</td><td>Implementing consultation closed 16 Oct 2026</td><td>None identified</td></tr>
      <tr><td>Hong Kong</td><td>Stablecoins Ordinance</td><td>In force; first licences Apr 2026</td><td>None identified</td></tr>
      <tr><td>United Arab Emirates</td><td>CBUAE Payment Token Services</td><td>In force</td><td>None identified</td></tr>
      <tr><td>Japan</td><td>Payment Services Act</td><td>In force since June 2023</td><td>None identified</td></tr>
      <tr><td>Switzerland</td><td>FINMA guidance</td><td>Supervisory guidance</td><td>None identified</td></tr>
    </tbody></table></div>

  <h2 id="united-states">United States: the GENIUS Act</h2>
  <p>Signed on 18 July 2025, the Act takes effect on the earlier of 18 January 2027 or 120 days after final rules; the OCC proposed its rule on 25 February 2026. Only permitted issuers may issue. Reserves must be held one-for-one in cash, insured deposits, Treasury bills of 93 days or less and similar assets. Issuers may not pay interest, must publish monthly reserve reports, and must be able to freeze, seize or burn tokens under a lawful order (Section 4(a)(6)(B)). The separate CLARITY market-structure bill failed a Senate cloture vote, 49 to 50, on 15 September 2026.</p>
  <h2 id="european-union">European Union: MiCA</h2>
  <p>E-money token issuers must be credit institutions or e-money institutions. Holders can redeem at par at any time without a fee (Article 49), and no interest may be paid (Article 50). At least 30% of reserve funds sit with credit institutions. Non-euro tokens used for payments above about one million transactions or EUR 200 million a day must be brought back under that threshold.</p>
  <h2 id="united-kingdom">United Kingdom: the FCA regime</h2>
  <p>The FCA published final crypto rules on 30 June 2026, with the regime starting on 25 October 2027. Issuing a qualifying stablecoin in the UK will need FCA authorisation; systemic coins fall to the Bank of England.</p>
  <h2 id="singapore">Singapore: the MAS framework</h2>
  <p>MAS finalised its single-currency stablecoin framework in August 2023: full reserves in cash and short-dated sovereign debt, redemption at par within five business days, and base capital of at least S$1 million or half of annual operating costs. A consultation on implementing legislation ran from 1 September to 16 October 2026.</p>
  <h2 id="hong-kong">Hong Kong: the Stablecoins Ordinance</h2>
  <p>In force since 1 August 2025. Issuers need an HKMA licence and at least HK$25 million in paid-up capital, may not pay interest, and are expected to process redemptions within one business day. The HKMA granted the first licences on 10 April 2026.</p>
  <h2 id="united-arab-emirates">United Arab Emirates: CBUAE payment tokens</h2>
  <p>Dirham payment tokens must be fully reserved in cash, held in escrow at a UAE-licensed bank outside the issuer's group. Foreign issuers register with the central bank, and algorithmic stablecoins are prohibited.</p>
  <h2 id="japan">Japan: the Payment Services Act</h2>
  <p>Since June 2023 only banks, trust companies and registered funds-transfer providers may issue stablecoins, and intermediaries need their own registration.</p>
  <h2 id="switzerland">Switzerland: FINMA guidance</h2>
  <p>FINMA expects issuers without a banking licence to secure a default guarantee from a Swiss bank. We have not yet confirmed the current guidance text, and treat it as unverified in our dataset.</p>
  <h2 id="banks-basel">For banks everywhere: the Basel standard</h2>
  <p>The Basel Committee's cryptoasset standard has applied since 1 January 2026, with an expedited review announced on 25 February 2026. A stablecoin can qualify for Group 1b only if it passes the redemption-risk test and its issuer is supervised. Otherwise it falls to Group 2, where holdings should stay below 1% of Tier 1 capital and must not exceed 2%. Unhedged Group 2b exposures carry a 1250% risk weight.</p>
  <h2>What it means for builders</h2>
  <ul class="ticks">
    <li>Design for the strictest market you will sell into. A US issuer needs freeze and seize controls in the contract; most other regimes leave that to practice.</li>
    <li>Yield cannot come from the stablecoin itself in the US, EU or Hong Kong. Products that pay a return sit outside the payment-token rules.</li>
    <li>Bank demand depends on Basel classification as much as on local law.</li>
  </ul>
  <p>Every obligation above is in our <a href="/api/regulation">regulatory dataset</a> with its source. The <a href="/lab/">Lab's Forge</a> turns a choice of jurisdictions into the contract controls and the checklist they require.</p>
''',
 sources=[S["genius"], S["genius_fr"], S["occ"], S["clarity"], S["mica49"], S["mica50"], S["micaemt"], S["fca"], S["mas"], S["mas26"], S["hk"], S["hkma"], S["uae"], S["jp"], S["bis579"], S["bis545"], S["bispress"], S["api"]]),

dict(
 slug="stablecoin-market-2026", short="Stablecoin market 2026", section="Markets",
 title="Stablecoin Market Size and Share, November 2026",
 desc="US-dollar stablecoin supply is about $294 billion and two issuers hold 84% of it. Live figures, the top ten, and what the concentration means.",
 h1="The stablecoin market, November 2026.",
 lede="Supply is close to $300 billion, almost all of it in US dollars, and two issuers hold most of it. The figures below update live from DefiLlama.",
 tags=["Markets", "USDT", "USDC", "Data"], geo=["Worldwide"], cta=("Full industry landscape", "/industry"),
 keywords=["stablecoin market cap", "stablecoin market size 2026", "USDT market share", "USDC market share", "stablecoin supply", "US dollar stablecoins", "tokenized treasuries", "stablecoin concentration", "DefiLlama stablecoins", "stablecoin data"],
 about=[{"@type": "Thing", "name": "Stablecoin market"}],
 body='''
  <div class="kpis">
    <div class="stat"><div class="v" data-market="total">$293.7B</div><div class="l">US-dollar stablecoin supply</div></div>
    <div class="stat"><div class="v" data-market="top2">84.0%</div><div class="l">Held by USDT and USDC</div></div>
    <div class="stat"><div class="v">99.4%</div><div class="l">Of all stablecoin supply referenced to the US dollar (10 Nov 2026)</div></div>
    <div class="stat"><div class="v">$15.6B</div><div class="l">Tokenized US Treasury products (16 Sep 2026)</div></div>
  </div>
  <p class="src" style="margin-top:10px"><span data-market="asof">Supply as of 10 Nov 2026</span>, read from DefiLlama by <a href="/api/market"><code>/api/market</code></a>. Treasury figure from rwa.xyz.</p>

  <h2>The top ten</h2>
  <div class="table-wrap"><table>
    <thead><tr><th>Token</th><th>Issuer</th><th style="text-align:right">Supply (10 Nov 2026)</th></tr></thead>
    <tbody>
      <tr><td>USDT</td><td>Tether</td><td class="num">$176.22B</td></tr>
      <tr><td>USDC</td><td>Circle</td><td class="num">$70.37B</td></tr>
      <tr><td>USDS</td><td>Sky</td><td class="num">$5.41B</td></tr>
      <tr><td>USDe</td><td>Ethena</td><td class="num">$4.98B</td></tr>
      <tr><td>DAI</td><td>Sky</td><td class="num">$4.66B</td></tr>
      <tr><td>USD1</td><td>World Liberty Financial</td><td class="num">$3.34B</td></tr>
      <tr><td>PYUSD</td><td>PayPal / Paxos</td><td class="num">$2.73B</td></tr>
      <tr><td>USDG</td><td>Paxos</td><td class="num">$2.72B</td></tr>
      <tr><td>RLUSD</td><td>Ripple</td><td class="num">$2.68B</td></tr>
      <tr><td>USDf</td><td>Falcon Finance</td><td class="num">$1.66B</td></tr>
    </tbody></table></div>

  <h2>Three things the numbers say</h2>
  <ul class="ticks">
    <li><b>Concentration.</b> USDT and USDC hold 84% of US-dollar supply. Everyone else competes for the remaining sixth.</li>
    <li><b>The dollar dominates.</b> 99.4% of all stablecoin supply references the US dollar, even with MiCA live for euro tokens.</li>
    <li><b>Yield moved next door.</b> Payment-stablecoin rules in the US, EU and Hong Kong ban interest, while tokenized Treasury products reached $15.6 billion by September 2026.</li>
  </ul>
  <h2>Why trackers disagree</h2>
  <p>Totals depend on which tokens count and how each is priced. DefiLlama's circulating US-dollar supply is about $294 billion; other trackers reported more than $320 billion in mid-2026. We show one live source with its read time rather than mixing methods.</p>
''',
 sources=[S["llama"], S["rwa"], S["dextools"], S["genius"], S["mica50"], S["hk"]]),

dict(
 slug="stablecoin-insights-2026", short="Ten stablecoin insights for 2026", section="Outlook",
 title="Ten Stablecoin Insights for Institutions in 2026 | UnyKorn",
 desc="Ten high-level takeaways for banks, issuers and public agencies: regulation, capital, controls, concentration, yield, machine payments and verification.",
 h1="Ten stablecoin insights for institutions in 2026.",
 lede="The short version of a busy year: what changed, what it means, and where to look next. Each point links to its source.",
 tags=["Outlook", "Institutions", "Strategy"], geo=["Worldwide", "US", "EU", "HK", "SG"], cta=("Talk to us about a design sprint", "/register?type=partner"),
 keywords=["stablecoin outlook 2026", "stablecoin insights", "institutional stablecoins", "stablecoin strategy", "bank stablecoin capital", "stablecoin compliance", "machine payments x402", "stablecoin verification", "tokenized treasuries", "payment stablecoin"],
 about=[{"@type": "Thing", "name": "Stablecoins"}, {"@type": "Thing", "name": "Financial regulation"}],
 body='''
  <ol>
    <li><b>Stablecoins are now regulated payment instruments.</b> The US GENIUS Act takes effect by January 2027, MiCA applies in the EU, and Hong Kong has licensed issuers.</li>
    <li><b>US contracts must be controllable.</b> The GENIUS Act requires issuers to be able to freeze, seize or burn tokens under a lawful order. That is a contract design requirement, not only a policy.</li>
    <li><b>No interest on payment tokens.</b> The US, EU and Hong Kong all prohibit issuers from paying interest, which pushes yield into separate products such as tokenized Treasuries ($15.6 billion by September 2026).</li>
    <li><b>Reserves are short and simple.</b> Cash, deposits and short-dated government debt, with Treasury bills of 93 days or less in the US and a minimum bank-deposit share in the EU.</li>
    <li><b>Redemption speed differs by market.</b> At any time in the EU, timely under a published policy in the US, within one business day in Hong Kong and five in Singapore.</li>
    <li><b>Bank appetite follows Basel.</b> Only coins that pass the redemption-risk test with a supervised issuer reach Group 1b; others are capped below 2% of Tier 1 capital.</li>
    <li><b>The market is concentrated.</b> Two issuers hold 84% of US-dollar supply, about $294 billion in total on 10 November 2026.</li>
    <li><b>The dollar dominates.</b> 99.4% of stablecoin supply references the US dollar.</li>
    <li><b>Machines are becoming payers.</b> The x402 Foundation launched under the Linux Foundation to standardise pay-per-request payments for APIs and AI agents.</li>
    <li><b>Verification is the differentiator.</b> With rules converging, trust comes from what anyone can check: live ledger reads, published source, and tests that exercise the failure paths. That is how we built <a href="/proof">this site</a>.</li>
  </ol>
  <p>Go deeper: <a href="/insights/global-stablecoin-regulation-2026">regulation by jurisdiction</a>, <a href="/insights/stablecoin-market-2026">the market in numbers</a>, and <a href="/insights/why-we-built-unykorn-stablecoins">why we built this</a>.</p>
''',
 sources=[S["genius"], S["genius_fr"], S["mica49"], S["mica50"], S["micaemt"], S["hk"], S["hkma"], S["mas"], S["bis579"], S["bis545"], S["llama"], S["rwa"], S["x402"], S["proof"]]),
]

PAGES.append(dict(
 slug="btc402-bitcoin-data-paid-per-call", short="btc402: Bitcoin data, paid per call", section="Systems",
 title="btc402: Bitcoin Node Data Paid per Call in USDC (x402)",
 desc="btc402 sells Bitcoin mainnet data one call at a time, paid in USDC on Base over x402, with a signed record of every call that anyone can verify.",
 h1="btc402: Bitcoin node data, paid per call.",
 lede="No account, no subscription, no API key. An app or AI agent asks for Bitcoin data, pays a few cents in USDC, and gets the answer with a signed receipt.",
 tags=["Systems", "x402", "Bitcoin", "USDC on Base"], geo=["Worldwide", "US"], cta=("Open btc402", "https://btc402.genesis402.com/"),
 keywords=["btc402", "x402 payments", "pay per call API", "Bitcoin node API", "USDC on Base", "machine payments", "AI agent payments", "EIP-3009", "signed receipts", "UnyKorn"],
 about=[{"@type": "SoftwareApplication", "name": "btc402", "url": "https://btc402.genesis402.com/", "applicationCategory": "FinanceApplication"}],
 body='''
  <h2>What it is</h2>
  <p>btc402 is a pay-per-call API gate operated by UnyKorn LLC. Each call returns Bitcoin mainnet data from UnyKorn's own node, and is paid for in USDC on Base using x402, the HTTP 402 payment standard now stewarded by the x402 Foundation at the Linux Foundation.</p>
  <h2>How a call works</h2>
  <ol>
    <li><b>Ask.</b> Call an endpoint such as <code>/blockcount</code>.</li>
    <li><b>Get a quote.</b> The gate answers HTTP 402 with the price, the asset (USDC on Base) and where to pay.</li>
    <li><b>Sign.</b> The caller's wallet signs one USDC transfer authorization for exactly that price and repeats the call.</li>
    <li><b>Get the data.</b> The payment settles on Base and the gate returns the data with a signed record of the call.</li>
  </ol>
  <h2>Why it matters for stablecoins</h2>
  <p>It is a working example of what payment stablecoins are for: small, programmable, final payments between machines, settled in seconds without a card network or a monthly invoice. The same pattern runs through our <a href="/x402">x402 page</a> and the wider Genesis402 catalog.</p>
  <h2>What you can check yourself</h2>
  <ul class="ticks">
    <li>The <a href="https://btc402.genesis402.com/" target="_blank" rel="noopener">btc402 page</a> runs eight checks in your browser on the newest signed settlement: four on the record and four on the Base transfer. Each reads PASS, FAIL or UNAVAILABLE.</li>
    <li>An open-source verifier, <a href="https://github.com/FTHTrading/btc402-verify" target="_blank" rel="noopener">btc402-verify</a>, checks the records from the command line.</li>
    <li>As of 10 November 2026 the proof feed listed 6 logged calls: 2 paid calls totalling 0.006 USDC and 4 self-tests that UnyKorn paid to its own gate. Self-tests are labelled as such and not counted as sales.</li>
  </ul>
  <h2>Status and limits</h2>
  <p>btc402 is in a testing phase and its terms are in draft. A signed record shows the call was issued by the btc402 service key and not altered since; it is not an on-chain registry entry, an external timestamp or a third-party audit.</p>
  <h2>Where the UnyKorn x402 systems are listed</h2>
  <p>Genesis402, the catalog btc402 belongs to, is agent 95721 in the ERC-8004 Identity Registry on Base, with a public profile on 8004scan. Its server is indexed on x402scan, and its MCP connector is published on npm as <code>genesis402-mcp</code>.</p>
''',
 sources=[S["btc402"], S["btc402proof"], S["btc402verify"], S["x402"], S["8004scan"], S["8004reg"], S["x402scan"], S["npm"]]))

for p in PAGES:
    path = os.path.join(ROOT, "insights", p["slug"] + ".html")
    open(path, "w", encoding="utf-8", newline="\n").write(page(p))
    print("wrote", p["slug"], len(p["title"]), len(p["desc"]))
