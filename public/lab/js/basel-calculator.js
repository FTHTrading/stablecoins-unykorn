/**
 * Basel Committee (BCBS) cryptoasset standard explorer — SCO60 (Dec 2022, amended Jul 2024).
 *
 * Classifies a bank's exposure to a stablecoin as Group 1b, 2a or 2b from the SCO60 conditions,
 * and estimates the capital consequence and the Group 2 exposure limits. Sources:
 *   https://www.bis.org/bcbs/publ/d579.pdf (Jul 2024 amendments)
 *   https://www.bis.org/bcbs/publ/d545.pdf (Group 2 exposure limit: generally < 1%, hard 2% of Tier 1)
 * The 10/20 bps peg-deviation (basis risk) test from the 2022 consultations is NOT applied: it was not
 * adopted in its original form. The Committee announced an expedited review on 25 Feb 2026.
 * This is an explanatory tool, not a regulatory determination.
 */
class BaselCalculator {
  static get CONDITIONS() {
    return [
      ["issuerSupervisedWithPrudentialRules", "Issuer is supervised and regulated by a supervisor applying prudential capital and liquidity requirements"],
      ["reservesMeetRedemptionRiskTest", "Redemption risk test: reserve assets let holders redeem at the peg value at all times, including in stress"],
      ["reserveAssetsMinimalRisk", "Reserve assets have minimal market and credit risk (Jul 2024 amendment)"],
      ["rightsLegallyEnforceable", "Rights, obligations and redemption claims are clearly defined and legally enforceable, with settlement finality"],
      ["networkRisksMitigated", "The network and its functions are designed and operated to mitigate material risks"],
      ["intermediariesRegulated", "Entities performing redemption, transfer and settlement are regulated and supervised"],
    ];
  }

  /**
   * @returns {{group: "1b"|"2a"|"2b", label: string, failures: string[]}}
   */
  classify(input) {
    const failures = [];
    if (input.algorithmicStabilization) failures.push("Algorithmic (non-reserve) stabilisation cannot qualify for Group 1b");
    for (const [key, text] of BaselCalculator.CONDITIONS) if (!input[key]) failures.push("Not met: " + text);
    if (failures.length === 0) return { group: "1b", label: "Group 1b (stablecoin meeting the classification conditions)", failures };
    if (input.meetsHedgingRecognition) return { group: "2a", label: "Group 2a (fails Group 1 conditions; meets hedging-recognition criteria)", failures };
    return { group: "2b", label: "Group 2b (fails Group 1 conditions; no hedging recognition)", failures };
  }

  /**
   * Capital consequence and the Group 2 exposure limit.
   * @param {{group: string, exposure: number, tier1: number, otherGroup2?: number, minimumRatio?: number}} p
   */
  capital({ group, exposure, tier1, otherGroup2 = 0, minimumRatio = 0.08 }) {
    const out = { group, exposure, effectiveGroup: group, riskWeight: null, riskWeightedAssets: null, capitalAt8pct: null, limitStatus: "n/a", explanation: "" };
    if (group === "1b") {
      out.explanation = "Group 1b: capital follows the credit and market risk of the underlying reserve assets under the existing framework (plus any add-ons set by the supervisor). This tool does not estimate a flat number.";
      return out;
    }
    const share = tier1 > 0 ? (exposure + otherGroup2) / tier1 : Infinity;
    if (share > 0.02) { out.limitStatus = "above 2% (all Group 2 exposures treated as Group 2b)"; out.effectiveGroup = "2b"; }
    else if (share > 0.01) out.limitStatus = "above 1% (excess treated as Group 2b)";
    else out.limitStatus = "below 1%";
    out.tier1Share = share;

    if (out.effectiveGroup === "2b") {
      out.riskWeight = 12.5;
      out.riskWeightedAssets = exposure * 12.5;
      out.capitalAt8pct = out.riskWeightedAssets * minimumRatio;
      out.explanation = `Group 2b: 1250% risk weight. $${exposure.toLocaleString()} of exposure gives $${out.riskWeightedAssets.toLocaleString()} of risk-weighted assets, about $${out.capitalAt8pct.toLocaleString()} of capital at an 8% minimum (roughly one dollar of capital per dollar held).`;
    } else {
      out.explanation = "Group 2a: modified market-risk treatment with recognition of eligible hedges; capital depends on the net position and is not estimated here.";
      if (share > 0.01) out.explanation += " The part of Group 2 exposure above 1% of Tier 1 is treated as Group 2b.";
    }
    return out;
  }

  /**
   * Illustrative liquidity stress (an assumption of this tool, NOT a Basel test): can liquid reserves
   * cover a given share of supply being redeemed within 30 days?
   */
  liquidityStress(totalReserves, liquidShare, redemptionShare = 0.35) {
    const liquid = totalReserves * liquidShare;
    const outflow = totalReserves * redemptionShare;
    const ratio = outflow > 0 ? (liquid / outflow) * 100 : Infinity;
    return {
      liquid, outflow, ratio: ratio.toFixed(1) + "%", passes: ratio >= 100,
      assessment: (ratio >= 100 ? "Covers" : "Does not cover") + ` an assumed ${(redemptionShare * 100).toFixed(0)}% redemption within 30 days (tool assumption, not a Basel requirement).`,
    };
  }
}

if (typeof module !== 'undefined' && module.exports) {
  module.exports = { BaselCalculator };
}
