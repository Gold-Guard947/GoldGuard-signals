"use strict";

const fs = require("node:fs");
const path = require("node:path");

const dir = process.argv[2] || "dukascopy-multiday";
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
    fs.readFileSync(path.join(dir, "xauusd-" + tf + "-" + side + ".csv"), "utf8"),
    { timeframe: tf.toUpperCase(), side }
  );
}

const bundle = dukascopy.buildBundle({
  h1Bid: load("h1", "bid"), h1Ask: load("h1", "ask"),
  m15Bid: load("m15", "bid"), m15Ask: load("m15", "ask"),
  m5Bid: load("m5", "bid"), m5Ask: load("m5", "ask")
});

if (!bundle.fullyAligned) throw new Error("Bid/Ask candle alignment failed");

const ticks = dukascopy.normalizeTickCsv(
  fs.readFileSync(path.join(dir, "xauusd-m5-ticks.csv"), "utf8")
);
const tickStats = dukascopy.summarizeSpread(ticks);
const bridged = bridge.build(bundle, { m5Ticks: ticks, newsBlocked: false });

if (!bridged.valid || bridged.quality.m5TickCoveragePercent !== 100) {
  throw new Error("Historical bridge invalid or M5 tick-spread coverage incomplete");
}
if (bridged.quality.executionReadiness !== false) {
  throw new Error("Historical replay must not enable execution readiness");
}

const scenarios = [
  {
    id: "ZERO_COST_PLACEHOLDER",
    label: "Zero-cost test placeholder",
    slippagePrice: 0,
    commissionPerLot: 0,
    classification: "BASELINE_PLACEHOLDER"
  },
  {
    id: "ILLUSTRATIVE_SLIPPAGE_005",
    label: "Illustrative 0.05 price-unit slippage per side",
    slippagePrice: 0.05,
    commissionPerLot: 0,
    classification: "HYPOTHETICAL_NOT_BROKER_VERIFIED"
  },
  {
    id: "ILLUSTRATIVE_SLIPPAGE_010",
    label: "Illustrative 0.10 price-unit slippage per side",
    slippagePrice: 0.10,
    commissionPerLot: 0,
    classification: "HYPOTHETICAL_NOT_BROKER_VERIFIED"
  },
  {
    id: "ILLUSTRATIVE_COMMISSION_350",
    label: "Illustrative USD 3.50 round-turn commission per lot",
    slippagePrice: 0,
    commissionPerLot: 3.50,
    classification: "HYPOTHETICAL_NOT_BROKER_VERIFIED"
  },
  {
    id: "ILLUSTRATIVE_COMBINED_STRESS",
    label: "Illustrative 0.10 slippage per side plus USD 7.00 round-turn commission per lot",
    slippagePrice: 0.10,
    commissionPerLot: 7.00,
    classification: "HYPOTHETICAL_NOT_BROKER_VERIFIED"
  }
];

const results = scenarios.map(scenario => {
  const result = global.GoldGuardBacktest.run({
    ...bridged.data,
    executionCosts: {
      broker: "Dukascopy historical quote reference; hypothetical cost scenario",
      account: "Historical research only",
      symbol: "XAUUSD",
      spreadMode: "PRICE",
      spreadPrice: tickStats.median,
      slippagePrice: scenario.slippagePrice,
      commissionPerLot: scenario.commissionPerLot,
      commissionCurrency: "USD",
      commissionMode: "ROUND_TURN",
      lots: 0.01
    }
  });

  if (!result.valid) throw new Error(scenario.id + " failed: " + result.reason);
  if (result.executionCosts.executionReadiness !== false) {
    throw new Error(scenario.id + " unexpectedly enabled execution readiness");
  }

  return {
    id: scenario.id,
    label: scenario.label,
    classification: scenario.classification,
    assumptions: {
      spread: "Actual per-M5-candle median synchronized Dukascopy Ask-Bid tick spread",
      slippagePricePerSide: scenario.slippagePrice,
      commissionPerLotRoundTurnUsd: scenario.commissionPerLot,
      lots: 0.01,
      commissionCurrency: "USD",
      newsFilterApplied: false
    },
    result: {
      candlesProcessed: result.statistics.candlesProcessed,
      signalsChecked: result.statistics.signalsChecked,
      totalTrades: result.totalTrades,
      wins: result.statistics.wins,
      losses: result.statistics.losses,
      breakEven: result.statistics.breakEven,
      grossWinRatePercent: result.grossWinRate,
      netWinRatePercent: result.netWinRate,
      grossReturnPercent: result.grossReturnPercent,
      netReturnPercent: result.netReturnPercent,
      maxDrawdownPercent: result.maxDrawdownPercent,
      endingEquity: result.endingEquity,
      totalCommissionUsdReportedSeparately: result.executionCosts.commissionTotal,
      commissionIncludedInEquity: result.executionCosts.commissionIncludedInEquity,
      performanceStatus: result.performanceStatus,
      executionReadiness: result.executionCosts.executionReadiness,
      tradeRecords: result.trades.map(t => ({
        signalTime: t.signalTime,
        direction: t.direction,
        entryTime: t.entryTime,
        rMultiple: t.rMultiple
      }))
    }
  };
});

// Slippage can legitimately invalidate a marginal next-bar entry or alter
// trade outcomes. Do not require identical trade counts or win/loss labels.
// Require the same historical candle horizon, disclose sample drift, and
// compare per-trade R only on signal/entry records common to both scenarios.
const baseline = results[0].result;
for (const scenario of results) {
  const r = scenario.result;
  if (r.candlesProcessed !== baseline.candlesProcessed) {
    throw new Error(scenario.id + " did not replay the same candle horizon");
  }
  if (r.executionReadiness !== false || r.commissionIncludedInEquity !== false) {
    throw new Error(scenario.id + " violated historical-only / commission separation safeguards");
  }
}
const sampleComparison = results.map(scenario => ({
  id: scenario.id,
  signalsChecked: scenario.result.signalsChecked,
  totalTrades: scenario.result.totalTrades,
  wins: scenario.result.statistics.wins,
  losses: scenario.result.statistics.losses,
  breakEven: scenario.result.statistics.breakEven,
  tradeCountDeltaVsBaseline: scenario.result.totalTrades - baseline.totalTrades,
  signalsCheckedDeltaVsBaseline: scenario.result.signalsChecked - baseline.signalsChecked
}));
function matchedMeanR(left, right) {
  const key = t => [t.signalTime, t.direction, t.entryTime].join("|");
  const rightMap = new Map(right.tradeRecords.map(t => [key(t), t]));
  const pairs = left.tradeRecords.filter(t => rightMap.has(key(t))).map(t => [t, rightMap.get(key(t))]);
  if (!pairs.length) return { matchedTrades: 0, leftMeanR: null, rightMeanR: null };
  return {
    matchedTrades: pairs.length,
    leftMeanR: Number((pairs.reduce((sum, pair) => sum + pair[0].rMultiple, 0) / pairs.length).toFixed(4)),
    rightMeanR: Number((pairs.reduce((sum, pair) => sum + pair[1].rMultiple, 0) / pairs.length).toFixed(4))
  };
}
const matchedSlippage = [
  { comparison: "ZERO_COST_vs_SLIPPAGE_005", ...matchedMeanR(results[0].result, results[1].result) },
  { comparison: "SLIPPAGE_005_vs_SLIPPAGE_010", ...matchedMeanR(results[1].result, results[2].result) }
];
for (const index of [3, 4]) {
  const r = results[index].result;
  if (!(r.totalCommissionUsdReportedSeparately > 0) ||
      r.netReturnPercent !== null || r.netWinRatePercent !== null ||
      r.performanceStatus !== "GROSS_ONLY_COMMISSION_NOT_CONVERTED") {
    throw new Error(results[index].id + " commission must remain separately reported, not mislabeled as net performance");
  }
}

const report = {
  status: "PASSED_WITH_SAMPLE_VARIATION_DISCLOSED",
  mode: "HISTORICAL SIMULATION ONLY",
  symbol: "XAUUSD",
  provider: "Dukascopy",
  rangeUtc: {
    fromInclusive: process.env.FROM_DATE || "2026-10-19",
    toExclusive: process.env.TO_DATE || "2026-10-31"
  },
  data: {
    h1Candles: bridged.data.h1.length,
    m15Candles: bridged.data.m15.length,
    m5Candles: bridged.data.m5.length,
    synchronizedTicks: ticks.length,
    m5TickSpreadCoveragePercent: bridged.quality.m5TickCoveragePercent,
    tickSpreadMedianPrice: tickStats.median
  },
  methodology: [
    "Each scenario replays the same historical candles and per-candle tick-derived spread.",
    "Slippage is an adverse price-unit assumption applied per execution side.",
    "Commission is reported in USD and is not deducted from risk-normalized percentage equity.",
    "No account-currency conversion or monetary P&L from lot size is claimed.",
    "All non-zero slippage and commission inputs are illustrative assumptions, not verified broker costs.",
    "No historical news filter was applied.",
    "This analysis does not establish profitability or live-trading readiness."
  ],
  sampleComparison,
  matchedSlippage,
  scenarios: results
};

fs.writeFileSync(
  path.join(dir, "cost-sensitivity-report.json"),
  JSON.stringify(report, null, 2) + "\n"
);

const md = [
  "# GoldGuard Dukascopy historical cost sensitivity",
  "",
  "- Status: " + report.status,
  "- Mode: HISTORICAL SIMULATION ONLY",
  "- Symbol: XAUUSD",
  "- Range: " + report.rangeUtc.fromInclusive + " inclusive to " + report.rangeUtc.toExclusive + " exclusive (UTC)",
  "- M5 tick-spread coverage: " + bridged.quality.m5TickCoveragePercent + "%",
  "- Synchronized ticks: " + ticks.length,
  "",
  "| Scenario | Signals checked | Trades | Wins | Losses | Gross return % | Max drawdown % | Commission USD (separate) |",
  "|---|---:|---:|---:|---:|---:|---:|"
];

for (const s of results) {
  const r = s.result;
  md.push("| " + s.id + " | " + r.signalsChecked + " | " + r.totalTrades + " | " + r.wins + " | " + r.losses + " | " +
    r.grossReturnPercent + " | " + r.maxDrawdownPercent + " | " +
    r.totalCommissionUsdReportedSeparately + " |");
}
md.push(
  "",
  "## Trade-sample comparison",
  "",
  "| Scenario | Signals checked | Trades | Wins | Losses | Trade delta vs baseline |",
  "|---|---:|---:|---:|---:|---:|",
  ...sampleComparison.map(x => "| " + x.id + " | " + x.signalsChecked + " | " + x.totalTrades + " | " + x.wins + " | " + x.losses + " | " + x.tradeCountDeltaVsBaseline + " |"),
  "",
  "Matched-trade R comparisons: " + JSON.stringify(matchedSlippage),
  "",
  "## Important interpretation",
  "",
  "Non-zero cost inputs are hypothetical sensitivity assumptions, not Exness or any broker's verified charges. Commission is reported separately and is not deducted from percentage equity because the engine does not convert USD commission into account-risk currency. Therefore gross return and gross win rate must not be presented as net performance. No historical news filter was applied; execution readiness remains false.",
  ""
);

fs.writeFileSync(path.join(dir, "cost-sensitivity-report.md"), md.join("\n"));
console.log("PASS: " + results.length + " cost sensitivity scenarios replayed on the same Dukascopy dataset.");
for (const s of results) {
  console.log(s.id + ": trades=" + s.result.totalTrades +
    ", grossReturn=" + s.result.grossReturnPercent +
    "%, maxDD=" + s.result.maxDrawdownPercent +
    "%, commissionUSD(separate)=" + s.result.totalCommissionUsdReportedSeparately);
}
console.log("PASS: same candle horizon across scenarios; trade-sample variation disclosed rather than misclassified.");
console.log("Matched trade R comparisons: " + JSON.stringify(matchedSlippage));
console.log("PASS: commission remains separate; no unsupported net-performance label.");
console.log("Execution readiness: false");
