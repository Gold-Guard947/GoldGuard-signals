/*
 GOLDGUARD MARKET DATA V1.3 TESTS
 Run: node test-market-data-v1.3.js
*/
"use strict";
const assert = require("node:assert/strict");
const fs = require("node:fs");
const vm = require("node:vm");
const source = fs.readFileSync("market-data.js", "utf8");

function candle(timestamp, overrides = {}) {
  return { Timestamp: timestamp, Open: 2000, High: 2005, Low: 1995, Close: 2002, TickVolume: 10, Spread: 25, ...overrides };
}
function frames(rows) { return { H1: rows, M15: rows, M5: rows }; }

async function fetchResult(rows, from = "2026-10-26", to = "2026-10-27", news = false, analyze = false) {
  const context = {
    URL, console: { log() {} },
    fetch: async url => {
      const tf = new URL(url).searchParams.get("tf");
      return { ok: true, status: 200, json: async () => ({ data: rows[tf] }) };
    }
  };
  context.window = context;
  if (analyze) context.GoldGuardHistoricalIntegration = { analyze: () => ({ status: "BUY", reason: "test candidate" }) };
  vm.runInNewContext(source, context, { filename: "market-data.js" });
  return context.GoldGuardMarketData.fetchHistorical(from, to, news);
}

(async () => {
  const good = [candle("2026.10.26 00:00:00"), candle("2026.10.26 01:00:00")];
  let result = await fetchResult(frames(good));
  assert.equal(result.valid, true, "valid candles pass");
  assert.equal(result.quality.timestampBasis, "BROKER_SERVER_TIME");
  assert.equal(result.quality.utcOffset, "UNVERIFIED");
  assert.equal(result.quality.daylightSavingRules, "UNVERIFIED");
  assert.equal(result.quality.sessionBasedAnalysisReady, false);

  result = await fetchResult(frames([candle("2026.10.26 00:00:00", { Spread: undefined, TickVolume: undefined })]));
  assert.equal(result.valid, true);
  assert.equal(result.data.m5[0].Spread, null, "missing spread remains null");
  assert.equal(result.data.m5[0].TickVolume, null, "missing volume remains null");
  assert.equal(result.quality.missingSpreadCandles, 3);

  result = await fetchResult(frames([candle("2026.10.26 00:00:00", { Spread: " " })]));
  assert.equal(result.valid, true);
  assert.equal(result.data.m5[0].Spread, null, "blank spread remains missing, not zero");

  result = await fetchResult(frames([candle("2026.10.26 00:00:00"), candle("2026.10.26 00:00:00")]));
  assert.equal(result.valid, false, "duplicate timestamps fail");

  result = await fetchResult(frames([candle("2026.10.26 01:00:00"), candle("2026.10.26 00:00:00")]));
  assert.equal(result.valid, false, "out-of-order timestamps fail");

  result = await fetchResult(frames(good), "2026-02-30", "2026-03-01");
  assert.equal(result.valid, false, "impossible calendar date fails");

  result = await fetchResult(frames([candle("2026.10.26 00:00:00", { Spread: -1 })]));
  assert.equal(result.valid, false, "negative spread fails");

  result = await fetchResult(frames([candle("2026.10.26 00:00:00", { High: 1999 })]));
  assert.equal(result.valid, false, "inconsistent OHLC fails");

  result = await fetchResult(frames(good), "2026-10-26", "2026-10-27", null);
  assert.equal(result.valid, false, "unverified news flag fails");

  const missing = [candle("2026.10.26 00:00:00", { Spread: null })];
  const guardContext = {
    URL,
    console: { log() {} },
    fetch: async url => {
      const tf = new URL(url).searchParams.get("tf");
      return { ok: true, status: 200, json: async () => ({ data: [candle("2026.10.26 00:00:00", tf === "M5" ? { Spread: null } : {})] }) };
    }
  };
  guardContext.window = guardContext;
  let integrationCalls = 0;
  guardContext.GoldGuardHistoricalIntegration = { analyze() { integrationCalls++; return { status: "BUY", reason: "test candidate" }; } };
  vm.runInNewContext(source, guardContext, { filename: "market-data.js" });
  const preview = await guardContext.GoldGuardMarketData.fetchAndAnalyze("2026-10-26", "2026-10-26", false);
  assert.equal(preview.analysis.status, "WAIT", "missing M5 spread must suppress BUY preview");
  assert.equal(preview.executionReadiness.ready, false);
  assert.equal(preview.candidateAnalysis, undefined, "unqualified candidate is not exposed");
  assert.equal(integrationCalls, 0, "signal integration must not run when M5 spread is missing");

  // A complete spread series alone must not mark execution fully ready.
  const completeSpreadContext = {
    URL, console: { log() {} },
    fetch: async () => ({ ok: true, status: 200, json: async () => ({ data: [candle("2026.10.26 00:00:00")] }) })
  };
  completeSpreadContext.window = completeSpreadContext;
  completeSpreadContext.GoldGuardHistoricalIntegration = { analyze: () => ({ status: "WAIT", reason: "test" }) };
  vm.runInNewContext(source, completeSpreadContext, { filename: "market-data.js" });
  const completeSpreadPreview = await completeSpreadContext.GoldGuardMarketData.fetchAndAnalyze("2026-10-26", "2026-10-26", false);
  assert.equal(completeSpreadPreview.quality.m5SpreadComplete, true);
  assert.equal(completeSpreadPreview.executionReadiness.ready, false, "spread presence alone is not full execution readiness");

  const many = Array.from({ length: 2000 }, (_, i) => {
    const d = new Date(Date.UTC(2026, 9, 26, 0, i * 5));
    const pad = n => String(n).padStart(2, "0");
    const timestamp = d.getUTCFullYear() + "." + pad(d.getUTCMonth() + 1) + "." + pad(d.getUTCDate()) + " " +
      pad(d.getUTCHours()) + ":" + pad(d.getUTCMinutes()) + ":" + pad(d.getUTCSeconds());
    return candle(timestamp);
  });
  const limited = await fetchResult({ H1: good, M15: good, M5: many });
  assert.equal(limited.valid, false, "conservative preview row cap must be enforced");
  assert.match(limited.reason, /2,000-row preview cap/);

  // Requested date boundaries: reject records before and after the inclusive request.
  let outsideM5Timestamp = "2026.10.28 00:00:00";
  const outsideContext = {
    URL, console: { log() {} },
    fetch: async url => {
      const tf = new URL(url).searchParams.get("tf");
      return { ok: true, status: 200, json: async () => ({ data: [candle(tf === "M5" ? outsideM5Timestamp : "2026.10.26 00:00:00")] }) };
    }
  };
  outsideContext.window = outsideContext;
  vm.runInNewContext(source, outsideContext, { filename: "market-data.js" });
  const afterRange = await outsideContext.GoldGuardMarketData.fetchHistorical("2026-10-26", "2026-10-27", false);
  assert.equal(afterRange.valid, false, "candles after requested inclusive date fail");
  assert.match(afterRange.reason, /outside requested date range/);
  outsideM5Timestamp = "2026.10.25 23:55:00";
  const beforeRange = await outsideContext.GoldGuardMarketData.fetchHistorical("2026-10-26", "2026-10-27", false);
  assert.equal(beforeRange.valid, false, "candles before requested inclusive date fail");
  assert.match(beforeRange.reason, /outside requested date range/);

  // Conservative 2,000-row cap remains in force for every timeframe.
  const manyRows = Array.from({ length: 2000 }, (_, i) => {
    const d = new Date(Date.UTC(2026, 9, 26) + i * 300000);
    const pad = n => String(n).padStart(2, "0");
    return candle(d.getUTCFullYear() + "." + pad(d.getUTCMonth()+1) + "." + pad(d.getUTCDate()) + " " +
      pad(d.getUTCHours()) + ":" + pad(d.getUTCMinutes()) + ":" + pad(d.getUTCSeconds()));
  });
  const capContext = {
    URL, console: { log() {} },
    fetch: async url => {
      const tf = new URL(url).searchParams.get("tf");
      return { ok: true, status: 200, json: async () => ({ data: tf === "M5" ? manyRows : [candle("2026.10.26 00:00:00")] }) };
    }
  };
  capContext.window = capContext;
  vm.runInNewContext(source, capContext, { filename: "market-data.js" });
  const capped = await capContext.GoldGuardMarketData.fetchHistorical("2026-10-26", "2026-10-27", false);
  assert.equal(capped.valid, false);
  assert.match(capped.reason, /2,000-row preview cap/);

  console.log("PASSED: 18");
  console.log("FAILED: 0");
  console.log("TOTAL: 18");
})().catch(error => { console.error(error); process.exitCode = 1; });
