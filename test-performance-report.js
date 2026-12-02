"use strict";
const assert = require("node:assert/strict");
const report = require("./performance-report.js");

function sample(overrides = {}) {
  const trades = [
    { direction: "BUY", rMultiple: 2, profitPercent: 1, outcome: "WIN", entryCommission: 0, exitCommission: 0, totalCommission: 0, commissionCurrency: "USD" },
    { direction: "SELL", rMultiple: -1, profitPercent: -0.5, outcome: "LOSS", entryCommission: 0, exitCommission: 0, totalCommission: 0, commissionCurrency: "USD" },
    { direction: "BUY", rMultiple: 1, profitPercent: 0.5, outcome: "WIN", entryCommission: 0, exitCommission: 0, totalCommission: 0, commissionCurrency: "USD" }
  ];
  return {
    valid: true, totalTrades: 3, trades, openTrade: null,
    statistics: { wins: 2, losses: 1, breakEven: 0 },
    executionCosts: { commissionTotal: 0, commissionCurrency: "USD" },
    grossReturnPercent: 0.9, netReturnPercent: 0.9, maxDrawdownPercent: 0.5,
    ...overrides
  };
}

let passed = 0;
function check(name, fn) {
  try { fn(); passed++; console.log("PASS: " + name); }
  catch (error) { console.error("FAIL: " + name + " — " + error.message); process.exitCode = 1; }
}

check("Builds gross metrics and zero-commission net metrics", () => {
  const r = report.create(sample());
  assert.equal(r.valid, true);
  assert.equal(r.grossWinRate, 66.67);
  assert.equal(r.grossExpectancyR, 0.6667);
  assert.equal(r.grossProfitFactor, 3);
  assert.equal(r.netMetricsAvailable, true);
  assert.equal(r.netProfitFactor, 3);
});

check("Withholds net metrics when commission is unconverted", () => {
  const trades = sample().trades.map(t => ({ ...t, entryCommission: 0.5, exitCommission: 0.5, totalCommission: 1 }));
  const r = report.create(sample({
    trades,
    executionCosts: { commissionTotal: 3, commissionCurrency: "USD" },
    netReturnPercent: null
  }));
  assert.equal(r.valid, true);
  assert.equal(r.status, "GROSS_ONLY_COMMISSION_NOT_CONVERTED");
  assert.equal(r.grossWinRate, 66.67);
  assert.equal(r.netMetricsAvailable, false);
  assert.equal(r.netWinRate, null);
  assert.equal(r.netExpectancyR, null);
  assert.equal(r.netProfitFactor, null);
  assert.equal(r.netReturnPercent, null);
});

check("Includes open-position entry commission in reconciliation", () => {
  const r = report.create(sample({
    trades: sample().trades.slice(0, 2),
    totalTrades: 2,
    statistics: { wins: 1, losses: 1, breakEven: 0 },
    openTrade: { entryCommission: 1, commissionCurrency: "USD" },
    executionCosts: { commissionTotal: 1, commissionCurrency: "USD" }
  }));
  assert.equal(r.valid, true);
  assert.equal(r.closedTrades, 2);
  assert.equal(r.netMetricsAvailable, false);
});

check("Rejects open-position commission in a different currency", () => {
  const r = report.create(sample({
    trades: sample().trades.slice(0, 2),
    totalTrades: 2,
    statistics: { wins: 1, losses: 1, breakEven: 0 },
    openTrade: { entryCommission: 1, commissionCurrency: "EUR" },
    executionCosts: { commissionTotal: 1, commissionCurrency: "USD" }
  }));
  assert.equal(r.valid, false);
  assert.match(r.reason, /open-trade commission currency/i);
});

check("Rejects commission totals that do not reconcile", () => {
  const r = report.create(sample({
    executionCosts: { commissionTotal: 2, commissionCurrency: "USD" }
  }));
  assert.equal(r.valid, false);
  assert.match(r.reason, /commission does not reconcile/i);
});

check("Rejects a trade outcome inconsistent with its R-multiple", () => {
  const trades = sample().trades.map(t => ({ ...t }));
  trades[0].outcome = "LOSS";
  const r = report.create(sample({ trades }));
  assert.equal(r.valid, false);
  assert.match(r.reason, /outcome does not match/i);
});


check("Classifies break-even trades separately and keeps them in win-rate denominator", () => {
  const trades = sample().trades.map(t => ({ ...t }));
  trades[1] = { ...trades[1], rMultiple: 0, profitPercent: 0, outcome: "BREAK_EVEN" };
  const r = report.create(sample({
    trades,
    statistics: { wins: 2, losses: 0, breakEven: 1 }
  }));
  assert.equal(r.valid, true);
  assert.equal(r.wins, 2);
  assert.equal(r.losses, 0);
  assert.equal(r.breakEven, 1);
  assert.equal(r.grossWinRate, 66.67);
  assert.equal(r.grossProfitFactor, null);
});

check("Reports no closed trades without inventing a zero win rate", () => {
  const r = report.create(sample({
    trades: [], totalTrades: 0, statistics: { wins: 0, losses: 0, breakEven: 0 }
  }));
  assert.equal(r.valid, true);
  assert.equal(r.closedTrades, 0);
  assert.equal(r.grossWinRate, null);
  assert.equal(r.grossExpectancyR, null);
  assert.equal(r.status, "NO_CLOSED_TRADES");
});

console.log("PASSED: " + passed);
console.log("FAILED: " + (process.exitCode ? 1 : 0));
console.log("TOTAL: 8");
