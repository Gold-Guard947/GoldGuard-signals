"use strict";
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");

const dir = process.argv[2] || "dukascopy-window";
const selectedThreshold = Number(process.env.MIN_M15_SWEEP_DEPTH_ATR || "0.20");
if (!Number.isFinite(selectedThreshold) || selectedThreshold < 0) throw new Error("Invalid MIN_M15_SWEEP_DEPTH_ATR");
const thresholds = [0, 0.10, 0.20, 0.30, 0.40, 0.50, 0.60, 0.80, 1.00];
const runFullSweep = process.env.RUN_THRESHOLD_SWEEP !== "false";

global.window = global;
const dukascopy = require("./dukascopy-adapter.js");
const bridge = require("./dukascopy-historical-bridge.js");
require("./data-adapter.js");
require("./execution-cost.js");
require("./signal-engine.js");
require("./historical-integration.js");
require("./backtest-engine.js");

function load(tf, side) {
  return dukascopy.normalizeCsv(fs.readFileSync(path.join(dir, `xauusd-${tf}-${side}.csv`), "utf8"), {
    timeframe: tf.toUpperCase(), side
  });
}
const bundle = dukascopy.buildBundle({
  h1Bid: load("h1", "bid"), h1Ask: load("h1", "ask"),
  m15Bid: load("m15", "bid"), m15Ask: load("m15", "ask"),
  m5Bid: load("m5", "bid"), m5Ask: load("m5", "ask")
});
assert.equal(bundle.fullyAligned, true);
const ticks = dukascopy.normalizeTickCsv(fs.readFileSync(path.join(dir, "xauusd-m5-ticks.csv"), "utf8"));
const tickStats = dukascopy.summarizeSpread(ticks);
const bridged = bridge.build(bundle, { m5Ticks: ticks, newsBlocked: false });
assert.equal(bridged.valid, true);
assert.equal(bridged.quality.m5TickCoveragePercent, 100);
assert.equal(bridged.quality.executionReadiness, false);
assert.ok(bridged.data.m5.every(c => Number.isFinite(c.SpreadPrice) && c.Spread === null));

const baseInput = {
  ...bridged.data,
  executionCosts: {
    broker: "Dukascopy historical quote reference",
    account: "Historical research only",
    symbol: "XAUUSD",
    spreadMode: "PRICE",
    spreadPrice: tickStats.median,
    slippagePrice: 0,
    commissionPerLot: 0,
    commissionCurrency: "USD",
    commissionMode: "ROUND_TURN",
    lots: 0.01
  }
};
const integration = global.GoldGuardHistoricalIntegration;
const originalAnalyze = integration.analyze;

function metrics(result) {
  const s = result.statistics;
  const trades = result.trades || [];
  const closed = s.wins + s.losses + s.breakEven;
  return {
    signalsChecked: s.signalsChecked,
    waitSignals: s.waitSignals,
    invalidSignals: s.invalidSignals,
    trades: trades.length,
    wins: s.wins,
    losses: s.losses,
    breakEven: s.breakEven,
    winRatePercent: closed ? Number((s.wins / closed * 100).toFixed(2)) : 0,
    grossReturnPercent: result.grossReturnPercent,
    maxDrawdownPercent: result.maxDrawdownPercent
  };
}
function trueRange(c, previousClose) {
  return Math.max(c.high - c.low, Math.abs(c.high - previousClose), Math.abs(c.low - previousClose));
}
function runAtThreshold(threshold) {
  let evaluatedSignals = 0;
  let rejectedSignals = 0;
  const acceptedDepths = [];
  integration.analyze = function(data) {
    const analysis = originalAnalyze(data);
    if (!analysis || !analysis.result || !["BUY", "SELL"].includes(analysis.result.status)) return analysis;
    const converted = global.GoldGuardDataAdapter.convertCandles(data.m15);
    if (!converted.valid || converted.candles.length < 15) {
      rejectedSignals++;
      return { ...analysis, status: "WAIT", reason: "Experimental filter: insufficient M15 ATR history",
        result: { ...analysis.result, status: "WAIT", reason: "Experimental filter: insufficient M15 ATR history" } };
    }
    const candles = converted.candles;
    const current = candles[candles.length - 1];
    const previous = candles.slice(-11, -1);
    const previousLow = Math.min(...previous.map(c => c.low));
    const previousHigh = Math.max(...previous.map(c => c.high));
    const depth = analysis.result.status === "BUY" ? previousLow - current.low : current.high - previousHigh;
    const ranges = [];
    for (let i = Math.max(1, candles.length - 14); i < candles.length; i++) {
      ranges.push(trueRange(candles[i], candles[i - 1].close));
    }
    const atr = ranges.reduce((sum, value) => sum + value, 0) / ranges.length;
    const depthAtr = atr > 0 ? depth / atr : 0;
    evaluatedSignals++;
    if (depthAtr < threshold) {
      rejectedSignals++;
      return { ...analysis, status: "WAIT", reason: "Experimental filter: M15 sweep depth below " + threshold + " ATR",
        result: { ...analysis.result, status: "WAIT", reason: "Experimental filter: M15 sweep depth below " + threshold + " ATR" } };
    }
    acceptedDepths.push(Number(depthAtr.toFixed(4)));
    return analysis;
  };
  const result = global.GoldGuardBacktest.run(JSON.parse(JSON.stringify(baseInput)));
  integration.analyze = originalAnalyze;
  assert.equal(result.valid, true, result.reason);
  return {
    thresholdAtr: threshold,
    evaluatedSignals,
    rejectedSignals,
    acceptedSignals: evaluatedSignals - rejectedSignals,
    acceptedDepthAtrMin: acceptedDepths.length ? Math.min(...acceptedDepths) : null,
    ...metrics(result)
  };
}

integration.analyze = originalAnalyze;
const baselineResult = global.GoldGuardBacktest.run(JSON.parse(JSON.stringify(baseInput)));
assert.equal(baselineResult.valid, true, baselineResult.reason);
const baseline = metrics(baselineResult);
const thresholdSweep = runFullSweep ? thresholds.map(runAtThreshold) : [runAtThreshold(selectedThreshold)];
const selected = thresholdSweep.find(x => x.thresholdAtr === selectedThreshold) || runAtThreshold(selectedThreshold);

const report = {
  status: "PASSED",
  classification: "EXPERIMENTAL_FILTER_SENSITIVITY_RESEARCH_ONLY_NOT_APPROVED_FOR_PRODUCTION",
  symbol: "XAUUSD",
  provider: "Dukascopy",
  requestedRangeUtc: { fromInclusive: process.env.FROM_DATE || null, toExclusive: process.env.TO_DATE || null },
  filter: {
    name: "MINIMUM_M15_LIQUIDITY_SWEEP_DEPTH",
    selectedThresholdAtr: selectedThreshold,
    atrMethod: "14 most recent true-range observations on the M15 data supplied to the signal decision"
  },
  baseline,
  selectedCandidate: selected,
  thresholdSweep,
  safeguards: {
    historicalOnly: true,
    newsFilterApplied: false,
    slippageModeled: false,
    commissionIncludedInEquity: false,
    brokerPointSizeAssumed: false,
    executionReadiness: false,
    productionSignalEngineChanged: false,
    independentInputClonePerRun: true,
    fullThresholdSweepEnabled: runFullSweep
  },
  interpretation: [
    "Each threshold was replayed from a fresh deep-cloned copy of the same historical input.",
    "Threshold sweep is descriptive sensitivity analysis, not proof of an optimal threshold.",
    "When RUN_THRESHOLD_SWEEP=false, only the pre-registered candidate threshold is evaluated alongside the unchanged baseline.",
    "Do not select a threshold using the same periods later presented as out-of-sample validation.",
    "A higher win rate is insufficient without enough trades, positive net returns, controlled drawdown, realistic costs and independent validation.",
    "Zero slippage and commission are placeholders; historical news filtering was not applied.",
    "This experiment is research only and does not establish profitability or live readiness."
  ]
};
fs.writeFileSync(path.join(dir, "sweep-quality-experiment.json"), JSON.stringify(report, null, 2) + "\n");
const md = [
  "# GoldGuard M15 sweep-depth threshold sensitivity",
  "",
  "- Status: PASSED",
  "- Classification: experimental research only; not approved for production",
  "- Range UTC: " + report.requestedRangeUtc.fromInclusive + " to " + report.requestedRangeUtc.toExclusive + " (exclusive)",
  "- Baseline: " + baseline.trades + " trades; " + baseline.wins + " wins / " + baseline.losses + " losses; win rate " + baseline.winRatePercent + "%",
  "",
  "| Min sweep ATR | Trades | Wins | Losses | Win rate | Gross return % | Max DD % | Signals rejected |",
  "|---:|---:|---:|---:|---:|---:|---:|---:|",
  ...thresholdSweep.map(x => "| " + x.thresholdAtr.toFixed(2) + " | " + x.trades + " | " + x.wins + " | " + x.losses + " | " + x.winRatePercent + " | " + x.grossReturnPercent + " | " + x.maxDrawdownPercent + " | " + x.rejectedSignals + " |"),
  "",
  "## Safeguards",
  "",
  "- Each threshold replay starts from an independent deep clone of the historical input.",
  "- Production signal engine unchanged; no live feed or trade execution.",
  "- No historical news filter; zero slippage and commission are placeholders.",
  "- No broker point size assumed; execution readiness remains false.",
  "- Threshold selection must be separated from out-of-sample evaluation."
].join("\n");
fs.writeFileSync(path.join(dir, "sweep-quality-experiment.md"), md + "\n");
fs.appendFileSync(process.env.GITHUB_STEP_SUMMARY || path.join(dir, "sweep-quality-experiment.md"), md + "\n");
console.log("PASS: " + (runFullSweep ? "threshold sensitivity sweep" : "pre-registered single-candidate holdout") + " completed with independent input clones.");
console.log("Baseline: " + baseline.trades + " trades, " + baseline.winRatePercent + "% wins.");
for (const x of thresholdSweep) console.log("Threshold " + x.thresholdAtr.toFixed(2) + " ATR: " + x.wins + "W/" + x.losses + "L from " + x.trades + " trades.");
