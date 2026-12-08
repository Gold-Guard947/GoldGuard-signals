"use strict";
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");

const dir = process.argv[2] || "dukascopy-multiday";
const fromDate = process.env.FROM_DATE || "2026-10-19";
const toDate = process.env.TO_DATE || "2026-10-31";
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
  h1Bid: load("h1","bid"), h1Ask: load("h1","ask"),
  m15Bid: load("m15","bid"), m15Ask: load("m15","ask"),
  m5Bid: load("m5","bid"), m5Ask: load("m5","ask")
});
assert.equal(bundle.fullyAligned, true, "Bid/Ask candles must align");

const ticks = dukascopy.normalizeTickCsv(
  fs.readFileSync(path.join(dir, "xauusd-m5-ticks.csv"), "utf8")
);
const tickStats = dukascopy.summarizeSpread(ticks);
const bridged = bridge.build(bundle, { m5Ticks: ticks, newsBlocked: false });
assert.equal(bridged.valid, true);
assert.equal(bridged.quality.m5TickCoveragePercent, 100);
assert.equal(bridged.quality.executionReadiness, false);
assert.ok(bridged.data.m5.every(c => Number.isFinite(c.SpreadPrice) && c.SpreadPrice >= 0));

const result = global.GoldGuardBacktest.run({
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
});

assert.equal(result.valid, true, result.reason);
assert.equal(result.mode, "HISTORICAL SIMULATION ONLY");
assert.equal(result.executionCosts.spreadMode, "PRICE");
assert.equal(result.executionCosts.pointSize, null);
assert.equal(result.executionCosts.spreadSource, "DUKASCOPY TICK-DERIVED RAW PRICE SPREAD");
assert.equal(result.executionCosts.enabled, true);
assert.equal(result.statistics.candlesProcessed, bridged.data.m5.length);
assert.ok(Array.isArray(result.trades));
assert.ok(result.totalTrades >= 0);

const report = {
  status: "PASSED",
  mode: result.mode,
  symbol: "XAUUSD",
  provider: "Dukascopy",
  requestedRangeUtc: { fromInclusive: fromDate, toExclusive: toDate },
  input: {
    h1Candles: bridged.data.h1.length,
    m15Candles: bridged.data.m15.length,
    m5Candles: bridged.data.m5.length,
    synchronizedTicks: ticks.length,
    m5TickSpreadCoveragePercent: bridged.quality.m5TickCoveragePercent
  },
  spread: {
    source: "Median synchronized Ask-Bid tick spread per UTC M5 candle",
    medianAllTicks: tickStats.median,
    meanAllTicks: tickStats.mean,
    p95AllTicks: tickStats.p95,
    p99AllTicks: tickStats.p99,
    maxAllTicks: tickStats.max,
    brokerPointSizeAssumed: false
  },
  executionAssumptions: {
    spreadMode: "PRICE",
    slippagePrice: 0,
    slippageStatus: "NOT MODELED; ZERO IS A TEST ASSUMPTION, NOT A VERIFIED BROKER VALUE",
    commissionPerLot: 0,
    commissionStatus: "NOT MODELED; ZERO IS A TEST ASSUMPTION, NOT A VERIFIED BROKER VALUE",
    lots: 0.01,
    newsBlocked: false,
    newsStatus: "NO NEWS BLOCK APPLIED FOR THIS HISTORICAL REPLAY; NEWS DATA NOT CONNECTED",
    executionReadiness: false
  },
  backtest: {
    engineVersion: result.version,
    candlesProcessed: result.statistics.candlesProcessed,
    signalsChecked: result.statistics.signalsChecked,
    waitSignals: result.statistics.waitSignals,
    invalidSignals: result.statistics.invalidSignals,
    unfilledSignals: result.statistics.unfilledSignals,
    totalTrades: result.totalTrades,
    openTrade: result.openTrade ? {
      direction: result.openTrade.direction,
      entryTime: result.openTrade.entryTime,
      entry: result.openTrade.entry,
      stopLoss: result.openTrade.stopLoss,
      takeProfit: result.openTrade.takeProfit,
      entrySpreadPrice: result.openTrade.entrySpreadPrice
    } : null,
    statistics: result.statistics,
    trades: result.trades
  },
  interpretation: [
    "This is a technical replay of historical Dukascopy quotes, not an Exness execution simulation.",
    "Zero slippage and zero commission are explicit placeholders, not verified broker costs.",
    "News filtering was not applied because a verified historical news dataset is not connected.",
    "A passing replay validates data and engine integration only; it does not establish strategy profitability or live readiness."
  ]
};

fs.writeFileSync(path.join(dir, "backtest-replay-report.json"), JSON.stringify(report, null, 2) + "\n");
const md = [
  "# GoldGuard Dukascopy historical backtest replay",
  "",
  "- Status: PASSED",
  "- Mode: HISTORICAL SIMULATION ONLY",
  "- Symbol: XAUUSD",
  `- Range: ${fromDate} inclusive to ${toDate} exclusive (UTC)`,
  "- Engine: Backtest Engine " + result.version,
  "- Candles: H1 " + bridged.data.h1.length + "; M15 " + bridged.data.m15.length + "; M5 " + bridged.data.m5.length,
  "- Synchronized ticks: " + ticks.length,
  "- M5 raw spread coverage: " + bridged.quality.m5TickCoveragePercent + "%",
  "- Spread mode: raw price difference; no broker point size assumed",
  "- Tick spread median / p95 / p99 / max: " + tickStats.median.toFixed(3) + " / " + tickStats.p95.toFixed(3) + " / " + tickStats.p99.toFixed(3) + " / " + tickStats.max.toFixed(3),
  "",
  "## Replay output",
  "",
  "- Candles processed: " + result.statistics.candlesProcessed,
  "- Signals checked: " + result.statistics.signalsChecked,
  "- WAIT signals: " + result.statistics.waitSignals,
  "- Invalid signals: " + result.statistics.invalidSignals,
  "- Closed trades: " + result.totalTrades,
  "- Wins / losses / break-even: " + result.statistics.wins + " / " + result.statistics.losses + " / " + result.statistics.breakEven,
  "- Open trade at end: " + (result.openTrade ? result.openTrade.direction : "none"),
  "",
  "## Limitations",
  "",
  "- Zero slippage and commission are test placeholders, not verified broker costs.",
  "- No historical news filter was applied.",
  "- Dukascopy quote spreads are not represented as Exness executable spreads.",
  "- This replay does not enable execution readiness or establish profitability.",
  ""
];
fs.writeFileSync(path.join(dir, "backtest-replay-report.md"), md.join("\n"));
console.log("PASS: real extended-range Dukascopy dataset replayed through GoldGuard Backtest Engine V" + result.version);
console.log("Candles processed: " + result.statistics.candlesProcessed);
console.log("Signals checked: " + result.statistics.signalsChecked);
console.log("Closed trades: " + result.totalTrades);
console.log("M5 tick spread coverage: " + bridged.quality.m5TickCoveragePercent + "%");
console.log("Execution readiness: false");
