/**
 * Basel Committee on Banking Supervision (BCBS) Prudential Standard Calculator
 * Evaluates Group 1b vs Group 2b classification, 1250% risk-weight capital charge,
 * statistical peg variance, and 30-day Liquidity Coverage Ratio (LCR).
 */
class BaselCalculator {
  constructor() {
    this.pegThresholdBps = 10; // 0.10% normal variance
    this.extremePegThresholdBps = 20; // 0.20% maximum variance
    this.maxBreachesAllowed = 10;
  }

  /**
   * Evaluates whether a stablecoin qualifies for BCBS Group 1b or is penalized as Group 2b
   */
  evaluateClassification({
    hasBankruptcyRemoteReserves,
    hasAuditedLiquidReserves,
    pegVarianceBps,
    breachCount20Bps,
    hasAlgorithmicStabilization
  }) {
    const failures = [];

    if (hasAlgorithmicStabilization) {
      failures.push("Algorithmic stabilization explicitly disqualifies token from Group 1.");
    }
    if (!hasBankruptcyRemoteReserves) {
      failures.push("Reserves lack legal bankruptcy isolation (not held in statutory trust or bank escrow).");
    }
    if (!hasAuditedLiquidReserves) {
      failures.push("Reserves are not 100% backed by eligible High-Quality Liquid Assets (HQLA).");
    }
    if (pegVarianceBps > this.extremePegThresholdBps) {
      failures.push(`Historical peg deviation (${pegVarianceBps} bps) exceeds 20 bps extreme limit.`);
    }
    if (breachCount20Bps > this.maxBreachesAllowed) {
      failures.push(`Peg deviation broke 20 bps ${breachCount20Bps} times in 12 months (limit is 10).`);
    }

    const isGroup1b = failures.length === 0;

    return {
      classification: isGroup1b ? "Group 1b (Eligible Stablecoin)" : "Group 2b (High-Risk Asset)",
      isGroup1b,
      riskWeight: isGroup1b ? "10% to 20% (Underlying HQLA Collateral Weight)" : "1250% (Dollar-for-Dollar Capital Deduction)",
      failures
    };
  }

  /**
   * Calculates Bank Capital Requirement under Basel Framework
   * @param {number} bankHoldingUSD Dollar amount of stablecoins held on bank balance sheet
   * @param {boolean} isGroup1b Whether the token is Group 1b compliant
   * @param {number} minimumCapitalRatio Basel minimum Tier 1 capital ratio (typically 8%)
   */
  calculateCapitalCharge(bankHoldingUSD, isGroup1b, minimumCapitalRatio = 0.08) {
    if (isGroup1b) {
      // Example: 20% risk-weight for prime government paper backing
      const riskWeight = 0.20;
      const riskWeightedAssets = bankHoldingUSD * riskWeight;
      const capitalRequired = riskWeightedAssets * minimumCapitalRatio;
      return {
        holding: bankHoldingUSD,
        riskWeightPercent: "20%",
        riskWeightedAssets,
        capitalRequired,
        explanation: `Under Group 1b, holding $${bankHoldingUSD.toLocaleString()} requires only $${capitalRequired.toLocaleString()} in regulatory capital.`
      };
    } else {
      // Group 2b: 1250% Risk Weight -> 12.50 * 0.08 = 1.0 (100% Dollar-for-Dollar Tier 1 Capital Deduction)
      const riskWeight = 12.50;
      const riskWeightedAssets = bankHoldingUSD * riskWeight;
      const capitalRequired = bankHoldingUSD; // Exact dollar-for-dollar
      return {
        holding: bankHoldingUSD,
        riskWeightPercent: "1250%",
        riskWeightedAssets,
        capitalRequired,
        explanation: `PUNITIVE PENALTY: Under Group 2b, holding $${bankHoldingUSD.toLocaleString()} requires $${capitalRequired.toLocaleString()} in Tier 1 Common Equity. Banks cannot economically hold this token.`
      };
    }
  }

  /**
   * Simulates a 30-Day Liquidity Coverage Ratio (LCR) Stress Run
   * @param {number} totalReserves Total reserve assets ($)
   * @param {number} overnightTBillRatio Fraction of reserves in < 90 day Treasuries / Cash (0.0 - 1.0)
   * @param {number} thirtyDayRedemptionDemand Estimated percentage of circulating supply redeemed in crisis
   */
  calculateLCR(totalReserves, overnightTBillRatio, thirtyDayRedemptionDemand = 0.35) {
    const hqla = totalReserves * overnightTBillRatio;
    const netCashOutflows = totalReserves * thirtyDayRedemptionDemand;
    const lcrRatio = (hqla / netCashOutflows) * 100;
    const isPassing = lcrRatio >= 100;

    return {
      totalReserves,
      hqla,
      netCashOutflows,
      lcrRatio: lcrRatio.toFixed(1) + "%",
      isPassing,
      assessment: isPassing
        ? `PASSES LCR: Reserve liquid buffer can absorb ${thirtyDayRedemptionDemand * 100}% acute redemption run with ${(lcrRatio - 100).toFixed(1)}% excess liquidity.`
        : `FAILS LCR: Liquid reserves ($${hqla.toLocaleString()}) are insufficient to cover 30-day redemption run of $${netCashOutflows.toLocaleString()}. Risk of liquidity freeze or fire-sale depeg!`
    };
  }
}

if (typeof module !== 'undefined' && module.exports) {
  module.exports = { BaselCalculator };
}
