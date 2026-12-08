"use strict";
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");

const dir = process.argv[2] || "dukascopy-window";
const threshold = Number(process.env.MIN_M15_SWEEP_DEPTH_ATR || "0.20");
if (!Number.isFinite(threshold) || threshold < 0) throw new Error("Invalid MIN_M15_SWEEP_DEPTH_ATR");

global.window = global;
const dukascopy = require("./dukascopy-adapter.js");
const bridge = require("./dukascopy-historical-bridge.js");
require("./data-adapter.js");
require("./execution-cost.js");
require("./signal-engine.js");
require("./historical-integration.js");
require("./backtest-engine.js");

function load(tf, side) {
  return dukascopy.normalizeCsv(
    fs.readFileSync(path.join(dir, `xauusd-${tf}-${side}.csv`), "utf8"),
    { timeframe: tf.toUpperCase(), side }
  );
}
const bundle = dukascopy.buildBundle({
  h1Bid: load("h1", "bid"), h1Ask: load("h1", "ask"),
  m15Bid: load("m15", "bid"), m15Ask: load("m15", "ask"),
  m5Bid: load("m5", "bid"), m5Ask: load("m5", "ask")
});
assert.equal(bundle.fullyAligned, true);
const ticks = dukascopy.normalizeTickCsv(
  fs.readFileSync(path.join(dir, "xauusd-m5-ticks.csv"), "utf8")
);
const tickStats = dukascopy.summarizeSpread(ticks);
const bridged = bridge.build(bundle, { m5Ticks: ticks, newsBlocked: false });
assert.equal(bridged.valid, true);
assert.equal(bridged.quality.m5TickCoveragePercent, 100);
assert.equal(bridged.quality.executionReadiness, false);
assert.ok(bridged.data.m5.every(c => Number.isFinite(c.SpreadPrice) && c.Spread === null));

const input = {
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
const baseline = global.GoldGuardBacktest.run(input);
assert.equal(baseline.valid, true, baseline.reason);

let evaluatedSignals = 0;
let rejectedSignals = 0;
let acceptedDepths = [];
function trueRange(c, previousClose) {
  return Math.max(c.high - c.low, Math.abs(c.high - previousClose), Math.abs(c.low - previousClose));
}
integration.analyze = function (data) {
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
  const depth = analysis.result.status === "BUY"
    ? previousLow - current.low
    : current.high - previousHigh;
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
const candidate = global.GoldGuardBacktest.run(input);
integration.analyze = originalAnalyze;
assert.equal(candidate.valid, true, candidate.reason);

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
    maxDrawdownPercent: result.maxDrawdownPercent,
    tradesDetail: trades
  };
}
const report = {
  status: "PASSED",
  classification: "EXPERIMENTAL_FILTER_RESEARCH_ONLY_NOT_APPROVED_FOR_PRODUCTION",
  symbol: "XAUUSD",
  provider: "Dukascopy",
  requestedRangeUtc: {
    fromInclusive: process.env.FROM_DATE || null,
    toExclusive: process.env.TO_DATE || null
  },
  filter: {
    name: "MINIMUM_M15_LIQUIDITY_SWEEP_DEPTH",
    thresholdAtr: threshold,
    atrMethod: "14 closed M15 true-range observations",
    evaluatedSignals,
    rejectedSignals,
    acceptedSignals: evaluatedSignals - rejectedSignals,
    acceptedDepthAtrMin: acceptedDepths.length ? Math.min(...acceptedDepths) : null
  },
  baseline: metrics(baseline),
  candidate: metrics(candidate),
  safeguards: {
    historicalOnly: true,
    newsFilterApplied: false,
    slippageModeled: false,
    commissionIncludedInEquity: false,
    brokerPointSizeAssumed: false,
    executionReadiness: false,
    productionSignalEngineChanged: false
  },
  interpretation: [
    "The candidate is an experimental signal-quality filter; production strategy defaults were not changed.",
    "The baseline and candidate use the same chronological backtest engine and historical input window.",
    "A higher win rate is not sufficient by itself; trade count, return, drawdown, costs and out-of-sample stability must also be assessed.",
    "Zero slippage and commission are placeholders; historical news filtering was not applied.",
    "This window is research evidence only and does not establish profitability or live readiness."
  ]
};
fs.writeFileSync(path.join(dir, "sweep-quality-experiment.json"), JSON.stringify(report, null, 2) + "\n");
const md = [
  "# GoldGuard experimental M15 sweep-quality filter",
  "",
  "- Status: PASSED",
  "- Classification: experimental research only; not approved for production",
  "- Range (UTC): " + report.requestedRangeUtc.fromInclusive + " to " + report.requestedRangeUtc.toExclusive + " (exclusive)",
  "- Minimum M15 sweep depth: " + threshold + " ATR",
  "- Signals evaluated / rejected / accepted: " + evaluatedSignals + " / " + rejectedSignals + " / " + (evaluatedSignals - rejectedSignals),
  "",
  "## Baseline",
  "",
  "- Trades: " + report.baseline.trades,
  "- Wins / losses / break-even: " + report.baseline.wins + " / " + report.baseline.losses + " / " + report.baseline.breakEven,
  "- Win rate: " + report.baseline.winRatePercent + "%",
  "- Gross return: " + report.baseline.grossReturnPercent + "%",
  "- Maximum drawdown: " + report.baseline.maxDrawdownPercent + "%",
  "",
  "## Experimental candidate",
  "",
  "- Trades: " + report.candidate.trades,
  "- Wins / losses / break-even: " + report.candidate.wins + " / " + report.candidate.losses + " / " + report.candidate.breakEven,
  "- Win rate: " + report.candidate.winRatePercent + "%",
  "- Gross return: " + report.candidate.grossReturnPercent + "%",
  "- Maximum drawdown: " + report.candidate.maxDrawdownPercent + "%",
  "",
  "## Safeguards",
  "",
  "- Production signal engine unchanged.",
  "- Historical simulation only; no live feed or trade execution.",
  "- No historical news filter; zero slippage and commission are placeholders.",
  "- No broker point size assumed; execution readiness remains false.",
  "- Do not approve this filter from a small sample; validate across additional unseen periods."
].join("\n");
fs.writeFileSync(path.join(dir, "sweep-quality-experiment.md"), md + "\n");
fs.appendFileSync(process.env.GITHUB_STEP_SUMMARY || path.join(dir, "sweep-quality-experiment.md"), md + "\n");
console.log("PASS: experimental sweep-depth filter replay completed; production strategy unchanged.");
console.log("Baseline trades/win rate: " + report.baseline.trades + " / " + report.baseline.winRatePercent + "%");
console.log("Candidate trades/win rate: " + report.candidate.trades + " / " + report.candidate.winRatePercent + "%");
