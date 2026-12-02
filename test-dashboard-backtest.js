"use strict";
const assert = require("node:assert/strict");
const fs = require("node:fs");
const vm = require("node:vm");

const html = fs.readFileSync("index.html", "utf8");
const app = fs.readFileSync("app.js", "utf8");

const requiredIds = [
  "cost-point-size", "cost-slippage", "cost-commission", "cost-currency",
  "cost-mode", "cost-lots", "acknowledge-news-off", "run-historical-test", "performance-results",
  "performance-status", "performance-trades-body", "historical-test-status"
];
for (const id of requiredIds) {
  assert.ok(html.includes('id="' + id + '"'), "Dashboard is missing element " + id);
}
assert.ok(html.indexOf('src="performance-report.js"') < html.indexOf('src="app.js"'),
  "Performance report module must load before app.js");
assert.ok(app.includes("engine.run("), "Dashboard must call the historical backtest engine");
assert.ok(app.includes("reporter.create(backtest)"), "Dashboard must validate the backtest ledger");
assert.ok(app.includes("NET METRICS WITHHELD"), "Dashboard must clearly withhold unverified net metrics");
console.log("PASS: Dashboard includes backtest inputs, report panel and module order");
console.log("PASS: Dashboard connects fetched history to the backtest and report engines");

const nodes = new Map();
function node(id, value) {
  const n = {
    id, value: value || "", textContent: "", hidden: false, disabled: false,
    children: [], handlers: {},
    addEventListener(name, fn) { this.handlers[name] = fn; },
    appendChild(child) { this.children.push(child); },
    replaceChildren() { this.children = []; }
  };
  nodes.set(id, n);
  return n;
}
node("run-historical-test");
node("acknowledge-news-off").checked = false;
node("test-from", "2026-10-26");
node("test-to", "2026-10-30");
node("historical-test-status");
node("cost-point-size", "0.01");
node("cost-slippage", "2");
node("cost-commission", "0");
node("cost-currency", "USD");
node("cost-mode", "ROUND_TURN");
node("cost-lots", "0.01");
node("performance-results");
for (const id of [
  "performance-status", "performance-trades", "performance-win-rate",
  "performance-expectancy", "performance-factor", "performance-drawdown",
  "performance-return", "performance-commission", "performance-net",
  "performance-explanation", "performance-open-trade", "performance-trade-count"
]) node(id);
const body = node("performance-trades-body");
const signal = { textContent: "" };
const reason = { textContent: "" };
const metricNodes = Array.from({length:4}, () => ({textContent:""}));
let capturedCosts = null;
let engineCalls = 0;
const trade = {
  direction:"BUY", entryTime:"2026.10.26 10:00:00", exitTime:"2026.10.26 10:15:00",
  outcome:"WIN", rMultiple:2, entry:4000, exitPrice:4020,
  totalCommission:0, commissionCurrency:"USD"
};
const context = {
  console,
  Number,
  document: {
    readyState:"complete",
    getElementById(id) { return nodes.get(id) || null; },
    querySelector(selector) { return selector === ".wait" ? signal : reason; },
    querySelectorAll() { return metricNodes; },
    createElement() { return { children:[], appendChild(child){this.children.push(child);} }; },
    addEventListener() {}
  },
  window: {
    GoldGuardHistoricalIntegration: { analyze(){ return {status:"WAIT",reason:"test"}; } },
    GoldGuardMarketData: {
      async fetchHistorical() {
        return {valid:true,data:{symbol:"XAUUSD",h1:[{}],m15:[{}],m5:[{Spread:20}],newsBlocked:false},
          quality:{spreadPolicy:"MISSING VALUES PRESERVED; NEVER DEFAULTED TO ZERO"}};
      }
    },
    GoldGuardBacktest: {
      run(data) {
        engineCalls++;
        capturedCosts = data.executionCosts;
        return {valid:true,totalTrades:1,trades:[trade],openTrade:null};
      }
    },
    GoldGuardPerformanceReport: {
      create() {
        return {valid:true,status:"NET_EQUALS_GROSS_ZERO_COMMISSION",closedTrades:1,
          grossWinRate:100,grossExpectancyR:2,grossProfitFactor:null,
          grossMaxDrawdownPercent:0,grossReturnPercent:1,
          commission:{total:0,currency:"USD"},netMetricsAvailable:true,
          netReturnPercent:1,explanation:"Zero commission test."};
      }
    }
  }
};
vm.runInNewContext(app, context, {filename:"app.js"});
(async () => {
  await nodes.get("run-historical-test").handlers.click();
  assert.equal(engineCalls, 0, "Backtest must be blocked until news-off status is acknowledged");
  assert.match(nodes.get("historical-test-status").textContent, /Backtest blocked: acknowledge/);
  nodes.get("acknowledge-news-off").checked = true;
  await nodes.get("run-historical-test").handlers.click();
  assert.equal(engineCalls, 1, "Dashboard should run the backtest engine after explicit acknowledgement");
  assert.equal(capturedCosts.pointSize, 0.01);
  assert.equal(capturedCosts.lots, 0.01);
  assert.equal(nodes.get("performance-results").hidden, false);
  assert.equal(nodes.get("performance-trades-body").children.length, 1);
  assert.match(nodes.get("historical-test-status").textContent, /Historical backtest completed/);
  assert.equal(signal.textContent, "WAIT", "Historical backtest must not be presented as a live signal");
  console.log("PASS: Dashboard requires explicit acknowledgement that news blocking is OFF");
  console.log("PASS: Dashboard runs backtest with explicit costs and renders its trade ledger");

  // A failed or invalid subsequent report must never leave the previous
  // successful report visible as though it belonged to the new run.
  context.window.GoldGuardPerformanceReport.create = () => ({
    valid: false, reason: "Synthetic report validation failure for regression test."
  });
  await nodes.get("run-historical-test").handlers.click();
  assert.equal(nodes.get("performance-results").hidden, true,
    "Invalid report must remain hidden");
  assert.equal(nodes.get("performance-trades-body").children.length, 0,
    "Previous trade ledger must be cleared");
  assert.match(nodes.get("historical-test-status").textContent, /Backtest not completed/,
    "Invalid report must not be described as completed");
  console.log("PASS: Invalid report cannot leave stale results or a false completion status");
  console.log("PASSED: 5");
  console.log("FAILED: 0");
})().catch(error => {
  console.error(error);
  process.exitCode = 1;
});
