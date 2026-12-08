"use strict";
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");

const dir = process.argv[2] || "dukascopy-multiday";
global.window = global;

const adapter = require("./dukascopy-adapter.js");
const bridge = require("./dukascopy-historical-bridge.js");
require("./data-adapter.js");
require("./signal-engine.js");
require("./historical-integration.js");

function read(tf, side) {
  const file = path.join(dir, `xauusd-${tf}-${side}.csv`);
  return adapter.normalizeCsv(fs.readFileSync(file, "utf8"), {
    timeframe: tf.toUpperCase(),
    side
  });
}
const bundle = adapter.buildBundle({
  h1Bid: read("h1","bid"), h1Ask: read("h1","ask"),
  m15Bid: read("m15","bid"), m15Ask: read("m15","ask"),
  m5Bid: read("m5","bid"), m5Ask: read("m5","ask")
});
assert.equal(bundle.fullyAligned, true);

const tickFile = path.join(dir, "xauusd-m5-ticks.csv");
assert.equal(fs.existsSync(tickFile), true, "Synchronized M5 tick CSV is required");
const ticks = adapter.normalizeTickCsv(fs.readFileSync(tickFile, "utf8"));
assert.ok(ticks.length > 0);
const converted = bridge.build(bundle, {
  m5Ticks: ticks,
  newsBlocked: false
});
assert.equal(converted.valid, true);
assert.equal(converted.data.h1.length, bundle.timeframes.H1.matched.length);
assert.equal(converted.data.m15.length, bundle.timeframes.M15.matched.length);
assert.equal(converted.data.m5.length, bundle.timeframes.M5.matched.length);
assert.ok(converted.quality.m5TickCoveragePercent > 0);
assert.ok(converted.quality.m5CandlesWithTickSpread > 0);
assert.equal(converted.quality.spreadPointConversionAvailable, false);
assert.equal(converted.quality.executionReadiness, false);
assert.ok(converted.data.m5.some(c => c.SpreadPrice !== null));
assert.ok(converted.data.m5.every(c => c.Spread === null));
assert.equal(converted.quality.executionReadiness, false);

const result = global.GoldGuardHistoricalIntegration.analyze(converted.data);
assert.ok(["WAIT","BUY","SELL"].includes(result.status));
assert.equal(result.mode, "HISTORICAL DATA ONLY");
assert.equal(result.symbol, "XAUUSD");
assert.equal(converted.data.newsBlocked, false);
console.log("PASS: real Dukascopy CSV -> adapter -> Bid/Ask bundle -> historical bridge -> GoldGuard data adapter -> signal engine");
console.log("Candles: H1=" + converted.data.h1.length + ", M15=" + converted.data.m15.length + ", M5=" + converted.data.m5.length);
console.log("Synchronized tick records: " + ticks.length);
console.log("M5 tick spread coverage: " + converted.quality.m5TickCoveragePercent + "%");
console.log("M5 candles with tick spread: " + converted.quality.m5CandlesWithTickSpread + "/" + converted.quality.m5Candles);
console.log("Execution readiness: false; manual/historical research only");
console.log("Signal engine result: " + result.status + " — " + result.reason);
