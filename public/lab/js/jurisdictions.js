/**
 * Global Jurisdictions Legal & Regulatory Intelligence Matrix
 * Covers statutory requirements, licensing bodies, reserve mandates, capital adequacy,
 * redemption limits, bankruptcy isolation rules, and compliance requirements globally.
 */
const JURISDICTIONS_DATA = [
  {
    id: "usa",
    name: "United States (Federal & State)",
    flag: "🇺🇸",
    region: "Americas",
    primaryRegulators: ["Federal Reserve", "OCC (Office of the Comptroller of the Currency)", "NYDFS", "FinCEN", "SEC/CFTC"],
    framework: "GENIUS / Clarity for Payment Stablecoins Act (Federal) & NYDFS Greenlist / Part 200",
    status: "Active Statutory Framework / Advanced Federal Legislation",
    reserveRequirements: {
      backingRatio: "100% Minimum Liquid Backing",
      eligibleAssets: [
        "US Dollars & physical currency in FDIC-insured accounts",
        "Overnight Central Bank Repurchase Agreements (Repos)",
        "US Treasury Bills (T-Bills) with maturities <= 93 days (GENIUS Act standard)",
        "Federal Reserve deposit accounts (for chartered institutions)"
      ],
      prohibitions: [
        "Rehypothecation or lending of reserve collateral",
        "Unsecured commercial paper or asset-backed securities",
        "Algorithmic stabilization or synthetic multi-asset pegs"
      ],
      auditFrequency: "Monthly public attestations by PCAOB-registered CPA + Annual comprehensive GAAP audit"
    },
    redemptionRights: "Statutory 1-to-1 par redemption mandatory within 1-2 banking business days for all legitimate holders.",
    bankruptcyRemoteness: "Mandatory statutory trust segregation (under Delaware or Wyoming Statutory Trust acts or NY Banking Law). Reserves are insulated from issuer bankruptcy estate.",
    travelRuleCompliance: "FinCEN BSA / FATF Recommendation 16 for transfers > $3,000 (transmitting originator & beneficiary info).",
    stateVsFederal: "Dual-track regime: State-qualified trust companies (e.g., NYDFS-regulated Paxos, Circle) or OCC Federal Banking Charters.",
    riskClassification: "Basel BCBS Group 1b criteria requires a supervised, regulated permitted issuer holding qualifying HQLA reserves. (Note: The 10/20 bps peg variance test from the consultative draft was dropped in the final standard).",
    insiderDetails: "Federal proposals explicitly empower the Federal Reserve to issue cease-and-desist orders and impose receiver status on issuers experiencing reserve deficits. NYDFS maintains unilateral order power to command freeze of state-chartered smart contract balances."
  },
  {
    id: "eu",
    name: "European Union (MiCA)",
    flag: "🇪🇺",
    region: "Europe",
    primaryRegulators: ["EBA (European Banking Authority)", "ESMA", "National Competent Authorities (NCA)"],
    framework: "Markets in Crypto-Assets Regulation (MiCA) — Titles III & IV",
    status: "Fully Effective & Enforced (June 2024 / Dec 2024)",
    reserveRequirements: {
      backingRatio: "100% Minimum Reserve Asset Safeguarding",
      eligibleAssets: [
        "Official currency deposits in EU Credit Institutions (minimum 30% for EMTs, 60% for Significant EMTs)",
        "High-credit-quality debt instruments denominated in the reference currency (short-term government bonds)",
        "Segregated custody accounts isolated from issuer assets"
      ],
      prohibitions: [
        "Paying any interest or financial returns to token holders (anti-banking substitution)",
        "Rehypothecation of reserve assets",
        "Non-EUR stablecoins exceeding 200 Million EUR or 1 Million transactions daily volume in payment usage"
      ],
      auditFrequency: "Quarterly independent public reserve audits + EBA stress-testing reporting"
    },
    redemptionRights: "Permanent, unconditional statutory right of redemption at par directly against the issuer at all times.",
    bankruptcyRemoteness: "Mandatory statutory bankruptcy isolation under MiCA Article 36/55. Reserve assets form a segregated estate exclusively for token holders.",
    travelRuleCompliance: "EU Transfer of Funds Regulation (TFR / Recast Regulation 2023/1113) applying Travel Rule with 0 EUR threshold for crypto transfers involving CASPs.",
    stateVsFederal: "EU-wide passporting: Authorization by one NCA grants full operational rights across all 27 EU member states.",
    riskClassification: "MiCA-authorized EMTs qualify under Basel Group 1b; unauthorized or non-compliant tokens penalized as Group 2 (1250% RW).",
    insiderDetails: "The 200M EUR daily transaction limit on non-EU stablecoins (like USDT or USD-backed tokens) was designed specifically to protect European monetary sovereignty. Major exchanges (Binance, OKX, Kraken) began restricting non-compliant USD stablecoins across the EEA."
  },
  {
    id: "uk",
    name: "United Kingdom",
    flag: "🇬🇧",
    region: "Europe",
    primaryRegulators: ["FCA (Financial Conduct Authority)", "Bank of England (Prudential Regulation Authority)"],
    framework: "Financial Services and Markets Act 2023 (FSMA 2023) & Systemic Stablecoins Regime",
    status: "Phased Statutory Implementation",
    reserveRequirements: {
      backingRatio: "100% Backing held in statutory trust",
      eligibleAssets: [
        "Central Bank money (Bank of England reserves for systemic stablecoins)",
        "Short-term UK Government Gilts or reference currency sovereign debt",
        "Segregated deposits in PRA-authorized clearing banks"
      ],
      prohibitions: [
        "Unbacked algorithmic stabilization",
        "Payment of interest by issuers",
        "Pledging reserves as collateral for commercial borrowing"
      ],
      auditFrequency: "Monthly third-party attestations & real-time regulatory reporting to BoE/FCA"
    },
    redemptionRights: "Legal right of redemption at face value, without unreasonable fees, completed within specified regulatory timeframes.",
    bankruptcyRemoteness: "Statutory trust structure required: tokens are backed by property held on trust for the benefit of token holders, excluding creditors in liquidation.",
    travelRuleCompliance: "FCA Travel Rule enacted September 2023 (Money Laundering and Terrorist Financing Regulations).",
    stateVsFederal: "Single unified UK regulatory perimeter; Bank of England supervises 'systemic' stablecoins, FCA supervises standard payment issuers.",
    riskClassification: "Group 1b eligible for qualifying fiat-backed tokens; systemic tokens subject to BoE central bank balance requirements.",
    insiderDetails: "Systemic stablecoins used in UK retail payments may be mandated to hold 100% of their backing in non-interest-bearing central bank deposits at the Bank of England, stripping commercial yield from issuers."
  },
  {
    id: "singapore",
    name: "Singapore",
    flag: "🇸🇬",
    region: "Asia-Pacific",
    primaryRegulators: ["Monetary Authority of Singapore (MAS)"],
    framework: "MAS Stablecoin Regulatory Framework (Payment Services Act - PSAct)",
    status: "Enacted Statutory Regime",
    reserveRequirements: {
      backingRatio: "Minimum 100% Market Value of Total In-Circulation Supply",
      eligibleAssets: [
        "Cash, bank deposits in MAS-licensed banks in Singapore",
        "Short-term sovereign debt securities (< 3 months) rated at least AA-",
        "Assets must be denominated in the pegged single currency (SGD or G10 currency)"
      ],
      prohibitions: [
        "Multi-currency basket pegs (must be single currency SGD or G10 like USD)",
        "Staking, lending, or investment in equities/corporate bonds",
        "Payment of interest to retail holders"
      ],
      auditFrequency: "Monthly attestations by independent certified auditor + Annual external audit published within 4 months"
    },
    redemptionRights: "Mandatory par redemption within 5 business days upon receiving a valid redemption request.",
    bankruptcyRemoteness: "Reserves must be segregated in trust accounts in Singapore banks, immune from claims of the issuer's general creditors.",
    travelRuleCompliance: "MAS Notice PSN02 on Prevention of Money Laundering (strict Travel Rule for digital payment tokens).",
    stateVsFederal: "MAS Single-Tier Authority. Successfully approved tokens receive the label 'MAS-regulated stablecoin'.",
    riskClassification: "Eligible for Basel Group 1b due to high credit quality and liquidity rules.",
    insiderDetails: "Issuers must maintain a minimum base capital of S$5,000,000 or 50% of annual operating expenses, plus liquid assets equal to 50% of annual operating expenses at all times."
  },
  {
    id: "hongkong",
    name: "Hong Kong SAR",
    flag: "🇭🇰",
    region: "Asia-Pacific",
    primaryRegulators: ["Hong Kong Monetary Authority (HKMA)", "Securities and Futures Commission (SFC)"],
    framework: "HKMA Fiat-Referenced Stablecoin (FRS) Regulatory Regime & Sandbox",
    status: "Statutory Bill Enacted / HKMA Sandbox Active",
    reserveRequirements: {
      backingRatio: "At least 100% of the nominal value of stablecoins in circulation at all times",
      eligibleAssets: [
        "High-quality, high-liquidity assets (cash deposits in licensed banks)",
        "Short-dated marketable securities issued by governments or central banks with minimal market risk",
        "Denominated in the same fiat currency as the referenced peg"
      ],
      prohibitions: [
        "Issuers are strictly prohibited from paying interest to holders",
        "Algorithmic or arbitrage-stabilized mechanisms not permitted",
        "No investments in risky illiquid credit products"
      ],
      auditFrequency: "Monthly attestation by independent qualified auditor + immediate disclosure of material deficits"
    },
    redemptionRights: "Statutory right to redeem at par within a reasonable period (typically T+1) without prohibitive conditions.",
    bankruptcyRemoteness: "Trust arrangements or custody segregation ensuring reserve assets are exclusively prioritized for token holders in winding up.",
    travelRuleCompliance: "SFC/HKMA AML/CTF Guideline Chapter 12 requiring immediate and secure submission of originator and beneficiary info.",
    stateVsFederal: "HKMA unified banking and monetary authority.",
    riskClassification: "Targeted Group 1b qualification for HKMA-licensed FRS.",
    insiderDetails: "Only HKMA-licensed FRS can be offered to retail investors in Hong Kong. Foreign stablecoins like USDT cannot be legally marketed to HK retail unless licensed locally."
  },
  {
    id: "uae",
    name: "United Arab Emirates (ADGM / VARA / Central Bank)",
    flag: "🇦🇪",
    region: "Middle East",
    primaryRegulators: ["Central Bank of the UAE (CBUAE)", "Dubai VARA", "ADGM FSRA"],
    framework: "CBUAE Payment Token Services Regulation (PTSR) & VARA Issuance Rules",
    status: "Comprehensive Multi-Jurisdiction Regulatory Matrix",
    reserveRequirements: {
      backingRatio: "100% Backing held in Escrow in UAE Central Bank Licensed Banks",
      eligibleAssets: [
        "Cash deposits in Dirhams (AED) or foreign qualifying currencies",
        "UAE Central Bank monetary bills or sovereign treasury bonds (< 6 months)",
        "Escrowed bank deposits in tier-1 UAE banks"
      ],
      prohibitions: [
        "Direct algorithmic or yield-generating rehypothecation",
        "Using foreign non-AED tokens for domestic merchant goods/services settlement in the mainland UAE",
        "Commingling operational funds with customer escrow"
      ],
      auditFrequency: "Bi-weekly reserve verifications and monthly external public attestations"
    },
    redemptionRights: "Unconditional par redemption within T+2 banking days.",
    bankruptcyRemoteness: "Escrow legal trust under UAE Commercial Law and DIFC/ADGM trust laws preventing insolvency attachment.",
    travelRuleCompliance: "Strict UAE AML-CFT laws aligning with FATF Travel Rule protocols.",
    stateVsFederal: "CBUAE governs mainland UAE monetary settlement; ADGM and VARA govern offshore financial free zones.",
    riskClassification: "ADGM FSRA recognized tokens qualify for Group 1b equivalent prudential standing.",
    insiderDetails: "Under the CBUAE PTSR, payment tokens referenced to AED are granted a privileged statutory status for domestic transactions. Foreign fiat stablecoins are categorized as 'Foreign Payment Tokens' requiring explicit CBUAE registration for payment use."
  },
  {
    id: "switzerland",
    name: "Switzerland",
    flag: "🇨🇭",
    region: "Europe",
    primaryRegulators: ["FINMA (Swiss Financial Market Supervisory Authority)"],
    framework: "FINMA Guidelines for Stablecoins & Swiss Banking Act (DLT Act)",
    status: "Established Regulatory & Banking Framework",
    reserveRequirements: {
      backingRatio: "100% Backing by liquid deposits or default guarantee from a Swiss licensed bank",
      eligibleAssets: [
        "Direct sight deposits with FINMA-authorized Swiss banks",
        "Default guarantee (Ausfallgarantie) from a licensed Swiss bank covering 100% of customer claims",
        "Short-term Swiss Confederation or AAA sovereign bonds"
      ],
      prohibitions: [
        "Operating as an unlicensed bank if public deposits are taken without a bank guarantee or sandbox license",
        "Unregistered investment pool structures"
      ],
      auditFrequency: "Annual Swiss statutory audit + continuous FINMA supervisory review"
    },
    redemptionRights: "Contractual or statutory claim against the issuer or directly against the Swiss guarantor bank.",
    bankruptcyRemoteness: "Swiss DLT Act specifies segregated custody assets do not fall into bankruptcy estate (Konkursmasse).",
    travelRuleCompliance: "FINMA Circular 2019/7 on Virtual Asset Transfers (zero tolerance, threshold CHF 1,000 for non-verified wallets).",
    stateVsFederal: "FINMA national federal supervision.",
    riskClassification: "Group 1b eligible when backed by default guarantees or Tier 1 bank deposits.",
    insiderDetails: "FINMA issued strict guidance in 2024 stating that stablecoin issuers that do not hold a full banking license must obtain an irrevocable default guarantee from a Swiss bank. Furthermore, the bank itself must hold regulatory capital against this guarantee!"
  },
  {
    id: "japan",
    name: "Japan",
    flag: "🇯🇵",
    region: "Asia-Pacific",
    primaryRegulators: ["Financial Services Agency (FSA)"],
    framework: "Revised Payment Services Act (PSA) — Electronic Payment Instruments (EPI)",
    status: "Statutory Law Enacted (Effective June 2023)",
    reserveRequirements: {
      backingRatio: "100% Segregated Trust Bank Reserve Allocation",
      eligibleAssets: [
        "Demand deposits held in Japanese trust banks",
        "Japanese Government Bonds (JGBs) or designated sovereign debt",
        "Must be held in designated trust beneficiary accounts"
      ],
      prohibitions: [
        "Algorithmic or unbacked crypto-collateralized designs strictly prohibited from being classified as EPI",
        "Unlicensed foreign stablecoins cannot be distributed by Japanese crypto asset exchanges"
      ],
      auditFrequency: "Continuous trust accounting inspection + periodic FSA filings"
    },
    redemptionRights: "Guaranteed direct legal claim against trust bank deposits if issuer defaults.",
    bankruptcyRemoteness: "Supreme bankruptcy remoteness: Trust law in Japan guarantees trust property is entirely insulated from both issuer and trust bank bankruptcy.",
    travelRuleCompliance: "FSA enforcement of JVCEA Travel Rule guidelines.",
    stateVsFederal: "FSA unified national oversight.",
    riskClassification: "Group 1b compliance guaranteed due to statutory trust bank backing.",
    insiderDetails: "Only licensed banks, fund transfer operators, and trust companies can issue stablecoins in Japan. Distributors (exchanges) must hold a separate 'Electronic Payment Instruments Services' license to list and trade them."
  },
  {
    id: "bermuda",
    name: "Bermuda",
    flag: "🇧🇲",
    region: "Offshore Hubs",
    primaryRegulators: ["BMA (Bermuda Monetary Authority)"],
    framework: "Digital Asset Business Act 2018 (DABA) — Class M / Class F Licenses",
    status: "Highly Developed Institutional Offshore Hub (e.g., Circle International)",
    reserveRequirements: {
      backingRatio: "100% Backing in designated custodian institutions",
      eligibleAssets: ["Cash, Treasuries, Repos, high-grade sovereign paper"],
      prohibitions: ["Commingling client assets with operating expenses", "Fraudulent market manipulation"],
      auditFrequency: "Monthly attestation + annual audited financial statements"
    },
    redemptionRights: "Standard par redemption under licensed service level agreements.",
    bankruptcyRemoteness: "Bermuda Trust & Segregated Accounts Companies (SAC) Act provisions.",
    travelRuleCompliance: "BMA Anti-Money Laundering and Anti-Terrorist Financing regulations.",
    stateVsFederal: "BMA unified regulator.",
    riskClassification: "Group 1b eligible if reserves satisfy BCBS standards.",
    insiderDetails: "Circle uses Bermuda (Circle Internet Financial Bermuda Ltd) for international issuance of USDC, allowing global circulation without requiring non-US users to contract directly with the US entity."
  },
  {
    id: "cayman_bahamas",
    name: "Cayman Islands & Bahamas",
    flag: "🇰🇾",
    region: "Offshore Hubs",
    primaryRegulators: ["CIMA (Cayman Islands Monetary Authority)", "SCB (Securities Commission of the Bahamas)"],
    framework: "Cayman VASP Act & Bahamas DARE Act 2024",
    status: "Established Special Economic Zones / Global Offshore Hubs",
    reserveRequirements: {
      backingRatio: "100% Proof of Reserve backing standard",
      eligibleAssets: ["Cash, bank balances, government securities, digital asset collateral"],
      prohibitions: ["Unregistered public offerings without regulatory sandbox or VASP registration"],
      auditFrequency: "Periodic audit attestations mandated by licensing conditions"
    },
    redemptionRights: "Contractual terms of issuance outlined in offering memorandum.",
    bankruptcyRemoteness: "Cayman Foundation Companies and Segregated Portfolio Companies (SPC).",
    travelRuleCompliance: "CIMA Rule on Anti-Money Laundering & FATF alignment.",
    stateVsFederal: "National monetary authorities.",
    riskClassification: "Requires individual asset assessment; risk of Group 2b if peg variance exceeds BCBS criteria.",
    insiderDetails: "Tether (USDT) operates across BVI and offshore entities, with custody managed across international clearing houses (e.g. Cantor Fitzgerald for US Treasury holdings)."
  }
];

if (typeof module !== 'undefined' && module.exports) {
  module.exports = { JURISDICTIONS_DATA };
}
