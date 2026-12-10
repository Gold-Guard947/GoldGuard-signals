"use strict";

// GoldGuard Market Regime Intelligence V1.0
// Research-only descriptive grouping. Does not filter or alter signals.
const fs = require("node:fs");
const path = require("node:path");
const dir = process.argv[2] || "dukascopy-window";
const source = path.join(dir, "signal-feature-diagnostics.json");
if (!fs.existsSync(source)) throw new Error("Missing signal-feature-diagnostics.json; run signal diagnostics first.");
const report = JSON.parse(fs.readFileSync(source, "utf8"));
if (report.status !== "PASSED" || !Array.isArray(report.trades)) {
  throw new Error("Signal diagnostics report is invalid.");
}
const trades = report.trades;
const finite = value => Number.isFinite(Number(value)) ? Number(value) : null;
const round = value => value === null ? null : Number(value.toFixed(4));

function session(hour) {
  if (!Number.isFinite(hour)) return "UNKNOWN";
  if (hour >= 0 && hour <= 6) return "ASIA_UTC_00_06";
  if (hour >= 7 && hour <= 12) return "LONDON_UTC_07_12";
  if (hour >= 13 && hour <= 20) return "NEW_YORK_UTC_13_20";
  return "ROLLOVER_UTC_21_23";
}
function trend(slope) {
  if (slope === null) return "UNKNOWN";
  if (slope > 0.02) return "H1_BULLISH_SLOPE";
  if (slope < -0.02) return "H1_BEARISH_SLOPE";
  return "H1_FLAT_OR_WEAK_SLOPE";
}
function bucket(value, cuts, labels) {
  if (value === null) return "UNKNOWN";
  for (let i = 0; i < cuts.length; i += 1) if (value < cuts[i]) return labels[i];
  return labels[labels.length - 1];
}
function summarize(rows) {
  const wins = rows.filter(x => x.outcome === "WIN").length;
  const losses = rows.filter(x => x.outcome === "LOSS").length;
  const rs = rows.map(x => finite(x.rMultiple)).filter(x => x !== null);
  return {
    trades: rows.length,
    wins,
    losses,
    other: rows.length - wins - losses,
    winRatePercent: rows.length ? round(wins / rows.length * 100) : null,
    averageR: rs.length ? round(rs.reduce((a, b) => a + b, 0) / rs.length) : null,
    totalR: rs.length ? round(rs.reduce((a, b) => a + b, 0)) : null
  };
}
const enriched = trades.map(t => {
  const hour = finite(t.utcHour);
  const slope = finite(t.h1FastEmaSlope5Atr);
  const sweep = finite(t.m15SweepDepthAtr);
  const rejection = finite(t.m15RejectionRatio);
  return {
    signalTime: t.signalTime,
    direction: t.direction || "UNKNOWN",
    outcome: t.outcome || "UNKNOWN",
    rMultiple: finite(t.rMultiple),
    session: session(hour),
    h1SlopeRegime: trend(slope),
    h1EmaGap: bucket(finite(t.h1EmaGapAtr), [0.5, 1.0, 2.0], ["GAP_LT_0_5_ATR", "GAP_0_5_TO_1_ATR", "GAP_1_TO_2_ATR", "GAP_GE_2_ATR"]),
    sweepDepth: bucket(sweep, [0.1, 0.2, 0.4], ["SWEEP_LT_0_1_ATR", "SWEEP_0_1_TO_0_2_ATR", "SWEEP_0_2_TO_0_4_ATR", "SWEEP_GE_0_4_ATR"]),
    rejection: bucket(rejection, [1, 3, 5], ["REJECTION_LT_1", "REJECTION_1_TO_3", "REJECTION_3_TO_5", "REJECTION_GE_5"])
  };
});
const dimensions = ["direction", "session", "h1SlopeRegime", "h1EmaGap", "sweepDepth", "rejection"];
const groups = {};
for (const dimension of dimensions) {
  const map = new Map();
  for (const trade of enriched) {
    const key = trade[dimension];
    if (!map.has(key)) map.set(key, []);
    map.get(key).push(trade);
  }
  groups[dimension] = [...map.entries()]
    .sort((a, b) => a[0].localeCompare(b[0]))
    .map(([label, rows]) => ({ label, ...summarize(rows) }));
}
const summary = {
  status: "PASSED",
  classification: "RESEARCH_ONLY_DESCRIPTIVE_MARKET_REGIME_DIAGNOSTICS",
  symbol: "XAUUSD",
  provider: "Dukascopy",
  rangeUtc: report.rangeUtc || null,
  totalTrades: enriched.length,
  dimensions: groups,
  trades: enriched,
  safeguards: {
    productionStrategyChanged: false,
    signalsFiltered: false,
    historicalOnly: true,
    noLiveExecution: true,
    noHistoricalNewsFilter: true,
    commissionsNotIncludedInEquity: true,
    smallSamplesAreNotEvidenceOfPredictiveEdge: true,
    utcSessionsAreApproximateResearchBuckets: true
  }
};
fs.writeFileSync(path.join(dir, "market-regime-intelligence-v1.json"), JSON.stringify(summary, null, 2) + "\n");
const lines = [
  "# GoldGuard Market Regime Intelligence V1.0",
  "",
  "- Classification: research-only descriptive diagnostics; not a production filter.",
  "- UTC range: " + (summary.rangeUtc ? summary.rangeUtc.fromInclusive + " to " + summary.rangeUtc.toExclusive : "not supplied"),
  "- Closed trades analyzed: " + summary.totalTrades,
  "- Production strategy changed: no",
  "- Signals filtered: no",
  "",
  "Each group is descriptive. Groups with fewer than 5 trades are especially unstable; even larger groups from these short windows are not proof of an edge.",
  ""
];
for (const dimension of dimensions) {
  lines.push("## " + dimension, "", "| Group | Trades | Wins | Losses | Win rate % | Average R | Total R |", "|---|---:|---:|---:|---:|---:|---:|");
  for (const row of groups[dimension]) {
    lines.push("| " + row.label + " | " + row.trades + " | " + row.wins + " | " + row.losses + " | " + row.winRatePercent + " | " + row.averageR + " | " + row.totalR + " |");
  }
  lines.push("");
}
lines.push(
  "## Safeguards",
  "",
  "- Historical simulation only; no live feed or execution.",
  "- No strategy parameters were changed and no signals were filtered.",
  "- H1 slope, EMA gap, sweep depth, and rejection groups are descriptive, not validated entry rules.",
  "- UTC session buckets are approximate and do not model daylight-saving changes.",
  "- Commission is not included in equity; the historical news filter is not applied.",
  "- Do not promote a filter from this report. Freeze any hypothesis and test it on a fresh, untouched holdout."
);
const markdown = lines.join("\n") + "\n";
fs.writeFileSync(path.join(dir, "market-regime-intelligence-v1.md"), markdown);
fs.appendFileSync(process.env.GITHUB_STEP_SUMMARY || path.join(dir, "market-regime-intelligence-v1.md"), markdown);
console.log("PASS: descriptive market-regime diagnostics generated; production strategy unchanged.");
