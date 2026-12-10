"use strict";
const fs = require("node:fs");
const path = require("node:path");

const dir = process.argv[2] || "dukascopy-regime";
const replay = JSON.parse(fs.readFileSync(path.join(dir, "backtest-replay-report.json"), "utf8"));
const costs = JSON.parse(fs.readFileSync(path.join(dir, "cost-sensitivity-report.json"), "utf8"));
const validation = fs.readFileSync(path.join(dir, "window-validation-report.md"), "utf8");

const acceptedCostStatuses = ["PASSED", "PASSED_WITH_SAMPLE_VARIATION_DISCLOSED"];
if (replay.status !== "PASSED" || !acceptedCostStatuses.includes(costs.status)) {
  throw new Error("A prerequisite report did not pass: replay=" + replay.status + ", costs=" + costs.status);
}
if (replay.executionAssumptions.executionReadiness !== false) throw new Error("Execution readiness must remain false");
if (replay.input.m5TickSpreadCoveragePercent !== 100) throw new Error("M5 tick spread coverage must be 100%");
if (!validation.includes("- Execution readiness: false")) throw new Error("Provider validation safeguard missing");

const baseline = costs.scenarios.find(x => x.id === "ZERO_COST_PLACEHOLDER");
const stress = costs.scenarios.find(x => x.id === "ILLUSTRATIVE_COMBINED_STRESS");
if (!baseline || !stress) throw new Error("Required cost scenarios missing");

const summary = {
  status: "PASSED",
  classification: "HISTORICAL_WINDOW_SAMPLE_ONLY_NOT_REGIME_CLASSIFICATION",
  symbol: "XAUUSD",
  provider: "Dukascopy",
  rangeUtc: replay.requestedRangeUtc,
  data: replay.input,
  spread: replay.spread,
  strategy: {
    engineVersion: replay.backtest.engineVersion,
    signalsChecked: replay.backtest.signalsChecked,
    waitSignals: replay.backtest.waitSignals,
    invalidSignals: replay.backtest.invalidSignals,
    trades: replay.backtest.totalTrades,
    wins: replay.backtest.statistics.wins,
    losses: replay.backtest.statistics.losses,
    breakEven: replay.backtest.statistics.breakEven,
    winRatePercent: replay.backtest.totalTrades
      ? Number((replay.backtest.statistics.wins / replay.backtest.totalTrades * 100).toFixed(2))
      : 0,
    baselineGrossReturnPercent: baseline.result.grossReturnPercent,
    baselineMaxDrawdownPercent: baseline.result.maxDrawdownPercent,
    illustrativeStressGrossReturnPercent: stress.result.grossReturnPercent,
    illustrativeStressMaxDrawdownPercent: stress.result.maxDrawdownPercent,
    illustrativeStressCommissionUsdReportedSeparately: stress.result.totalCommissionUsdReportedSeparately
  },
  safeguards: {
    historicalOnly: true,
    newsFilterApplied: false,
    commissionIncludedInEquity: false,
    executionReadiness: false,
    brokerPointSizeAssumed: false
  }
};

fs.writeFileSync(path.join(dir, "regime-window-summary.json"), JSON.stringify(summary, null, 2) + "\n");
const md = [
  "# GoldGuard historical window sample",
  "",
  "- Status: PASSED",
  "- Classification: historical window sample only; not a market-regime label",
  "- Range (UTC): " + summary.rangeUtc.fromInclusive + " to " + summary.rangeUtc.toExclusive + " (exclusive)",
  "- H1 / M15 / M5 candles: " + summary.data.h1Candles + " / " + summary.data.m15Candles + " / " + summary.data.m5Candles,
  "- Synchronized ticks: " + summary.data.synchronizedTicks,
  "- M5 tick spread coverage: " + summary.data.m5TickSpreadCoveragePercent + "%",
  "- Tick spread median / p95 / p99: " + summary.spread.medianAllTicks.toFixed(3) + " / " + summary.spread.p95AllTicks.toFixed(3) + " / " + summary.spread.p99AllTicks.toFixed(3),
  "",
  "## Strategy replay",
  "",
  "- Signals checked: " + summary.strategy.signalsChecked,
  "- Closed trades: " + summary.strategy.trades,
  "- Wins / losses / break-even: " + summary.strategy.wins + " / " + summary.strategy.losses + " / " + summary.strategy.breakEven,
  "- Win rate: " + summary.strategy.winRatePercent + "%",
  "- Baseline gross return: " + summary.strategy.baselineGrossReturnPercent + "%",
  "- Baseline maximum drawdown: " + summary.strategy.baselineMaxDrawdownPercent + "%",
  "- Illustrative stress gross return: " + summary.strategy.illustrativeStressGrossReturnPercent + "%",
  "- Illustrative stress maximum drawdown: " + summary.strategy.illustrativeStressMaxDrawdownPercent + "%",
  "- Illustrative stress commission reported separately (USD): " + summary.strategy.illustrativeStressCommissionUsdReportedSeparately,
  "",
  "## Safeguards and limitations",
  "",
  "- Historical simulation only; no live feed or trade execution.",
  "- No historical news filter was applied.",
  "- Non-zero costs are hypothetical scenario inputs, not verified broker charges.",
  "- Commission is reported separately and not deducted from percentage equity.",
  "- Dukascopy spreads are not Exness executable spreads.",
  "- This sample alone does not establish profitability or classify a market regime.",
  ""
];
fs.writeFileSync(path.join(dir, "regime-window-summary.md"), md.join("\n"));
fs.appendFileSync(process.env.GITHUB_STEP_SUMMARY || path.join(dir, "regime-window-summary.md"), md.join("\n"));
console.log("PASS: historical window summary created; execution readiness remains false.");
