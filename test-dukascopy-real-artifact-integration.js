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

const converted = bridge.build(bundle, {
  m5Ticks: [],
  newsBlocked: false
});
assert.equal(converted.valid, true);
assert.equal(converted.data.h1.length, 113);
assert.equal(converted.data.m15.length, 452);
assert.equal(converted.data.m5.length, 1356);
assert.equal(converted.quality.m5TickCoveragePercent, 0);
assert.equal(converted.quality.executionReadiness, false);
assert.equal(converted.data.m5.every(c => c.Spread === null), true);

const result = global.GoldGuardHistoricalIntegration.analyze(converted.data);
assert.ok(["WAIT","BUY","SELL"].includes(result.status));
assert.equal(result.mode, "HISTORICAL DATA ONLY");
assert.equal(result.symbol, "XAUUSD");
assert.equal(converted.data.newsBlocked, false);
console.log("PASS: real Dukascopy CSV -> adapter -> Bid/Ask bundle -> historical bridge -> GoldGuard data adapter -> signal engine");
console.log("Candles: H1=113, M15=452, M5=1356");
console.log("M5 tick spread coverage: 0% (missing values remain null)");
console.log("Execution readiness: false; manual/historical research only");
console.log("Signal engine result: " + result.status + " — " + result.reason);
