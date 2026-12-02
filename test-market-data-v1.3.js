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

async function fetchResult(rows, from = "2026-10-26", to = "2026-10-27", news = false) {
  const context = {
    URL, console: { log() {} },
    fetch: async url => {
      const tf = new URL(url).searchParams.get("tf");
      return { ok: true, status: 200, json: async () => ({ data: rows[tf] }) };
    }
  };
  context.window = context;
  vm.runInNewContext(source, context, { filename: "market-data.js" });
  return context.GoldGuardMarketData.fetchHistorical(from, to, news);
}

(async () => {
  const good = [candle("2026.10.26 00:00:00"), candle("2026.10.26 01:00:00")];
  let result = await fetchResult(frames(good));
  assert.equal(result.valid, true, "valid candles pass");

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

  // Requested-range boundaries are enforced even when provider data is otherwise valid.
  result = await fetchResult(frames([candle("2026.10.25 23:59:00")]));
  assert.equal(result.valid, false, "candles before requested range fail");

  // A missing M5 spread must withhold signal preview, not pass an unqualified setup.
  const missingSpread = [candle("2026.10.26 00:00:00", { Spread: null })];
  const context = {
    URL, console: { log() {} },
    fetch: async url => ({ ok: true, status: 200, json: async () => ({ data: missingSpread }) }),
    GoldGuardHistoricalIntegration: { analyze() { throw new Error("must not analyze without M5 spread"); } }
  };
  context.window = context;
  vm.runInNewContext(source, context, { filename: "market-data.js" });
  const preview = await context.GoldGuardMarketData.fetchAndAnalyze("2026-10-26", "2026-10-26", false);
  assert.equal(preview.valid, true);
  assert.equal(preview.analysis.status, "WAIT");
  assert.match(preview.analysis.reason, /spread is missing/i);
  assert.equal(preview.quality.m5SpreadComplete, false);

  // Per-timeframe safe row limits are distinct and explicitly enforced.
  const tooManyM5 = [];
  const start = Date.UTC(2026, 9, 1);
  for (let i = 0; i < 10001; i++) {
    const d = new Date(start + i * 60000);
    const stamp = d.getUTCFullYear() + "." + String(d.getUTCMonth()+1).padStart(2,"0") + "." + String(d.getUTCDate()).padStart(2,"0") + " " + String(d.getUTCHours()).padStart(2,"0") + ":" + String(d.getUTCMinutes()).padStart(2,"0") + ":00";
    tooManyM5.push(candle(stamp));
  }
  const limitContext = {
    URL, console: { log() {} },
    fetch: async url => {
      const tf = new URL(url).searchParams.get("tf");
      return { ok: true, status: 200, json: async () => ({ data: tf === "M5" ? tooManyM5 : [candle("2026.10.01 00:00:00")] }) };
    }
  };
  limitContext.window = limitContext;
  vm.runInNewContext(source, limitContext, { filename: "market-data.js" });
  const capped = await limitContext.GoldGuardMarketData.fetchHistorical("2026-10-01", "2026-10-31", false);
  assert.equal(capped.valid, false);
  assert.match(capped.reason, /M5 exceeds safe row limit/);

  console.log("GoldGuard Market Data V1.4: 11 test groups passed.");
})().catch(error => { console.error(error); process.exitCode = 1; });
