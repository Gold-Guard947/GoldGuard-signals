"use strict";
const assert = require("node:assert/strict");
const adapter = require("./dukascopy-adapter.js");
const base = Date.UTC(2026, 9, 26);
function row(offset, extra) {
  return { timestamp: base + offset, open: 4000, high: 4005, low: 3995, close: 4002, volume: 12, ...(extra || {}) };
}
function dataset(side, tf, rows) { return adapter.normalizeRows(rows, { side, timeframe: tf }); }
let bid = dataset("bid", "M5", [row(0), row(300000)]);
let ask = dataset("ask", "M5", [row(0, {open:4000.2,high:4005.2,low:3995.2,close:4002.2}), row(300000,{open:4000.3,high:4005.3,low:3995.3,close:4002.3})]);
assert.equal(bid.candles.length, 2);
assert.equal(bid.candles[0].isoTime, "2026-10-26T00:00:00.000Z");
assert.equal(adapter.alignBidAsk(bid, ask).fullyAligned, true);
assert.equal(adapter.alignBidAsk(bid, ask).counts.matched, 2);
assert.equal(adapter.normalizeRows([{timestamp:base/1000,open:1,high:2,low:1,close:2}],{side:"bid",timeframe:"H1"}).candles[0].timestamp,base);
assert.equal(adapter.normalizeCsv("timestamp,open,high,low,close\n1792972800000,4000,4005,3995,4002",{side:"bid",timeframe:"M5"}).candles.length,1);
assert.equal(adapter.parseCsv('timestamp,open,high,low,close\n"2026-10-26T00:00:00Z",4000,4005,3995,4002')[0].open,"4000");
assert.throws(()=>dataset("bid","M2",[row(0)]),/Unsupported timeframe/);
assert.throws(()=>dataset("mid","M5",[row(0)]),/Side must be Bid or Ask/);
assert.throws(()=>dataset("bid","M5",[]),/No bid candle rows/);
assert.throws(()=>dataset("bid","M5",[row(0),row(0)]),/strictly increasing/);
assert.throws(()=>dataset("bid","M5",[row(300000),row(0)]),/strictly increasing/);
assert.throws(()=>dataset("bid","M5",[row(0,{open:0})]),/positive finite/);
assert.throws(()=>dataset("bid","M5",[row(0,{high:3999})]),/OHLC relationship/);
assert.throws(()=>dataset("bid","M5",[row(0,{volume:-1})]),/Invalid volume/);
assert.throws(()=>adapter.parseCsv(""),/empty/);
assert.throws(()=>adapter.parseCsv('a,b\n"broken,1'),/unterminated/);
const partialAsk = dataset("ask","M5",[row(0,{open:4000.2,high:4005.2,low:3995.2,close:4002.2})]);
const alignment = adapter.alignBidAsk(bid,partialAsk);
assert.equal(alignment.fullyAligned,false);
assert.equal(alignment.counts.bidOnly,1);
assert.throws(()=>adapter.alignBidAsk(bid,dataset("ask","M15",[row(0)])),/timeframes do not match/);
assert.throws(()=>adapter.alignBidAsk(bid,dataset("ask","M5",[row(0,{open:3999,high:4005,low:3994,close:4001})])),/must not be below/);
const ticks=adapter.normalizeTicks([{timestamp:base,bid:4000,ask:4000.2},{timestamp:base+1,bid:4000.1,ask:4000.4}]);
assert.ok(Math.abs(ticks[0].spread - 0.2) < 1e-9, "spread calculation tolerates IEEE-754 floating-point representation");
assert.throws(()=>adapter.normalizeTicks([{timestamp:base,bid:4001,ask:4000}]),/Crossed quote/);
assert.throws(()=>adapter.normalizeTicks([{timestamp:base,bid:4000,ask:4001},{timestamp:base,bid:4000,ask:4001}]),/unique and increasing/);
const gaps=adapter.summarizeGaps(bid);
assert.equal(gaps.gapCount,0);
const gapData=dataset("bid","M5",[row(0),row(900000)]);
assert.equal(adapter.summarizeGaps(gapData).gaps[0].missingIntervalsEstimate,2);
const bundle=adapter.buildBundle({
 h1Bid:dataset("bid","H1",[row(0)]),h1Ask:dataset("ask","H1",[row(0,{open:4000.1,high:4005.1,low:3995.1,close:4002.1})]),
 m15Bid:dataset("bid","M15",[row(0)]),m15Ask:dataset("ask","M15",[row(0,{open:4000.1,high:4005.1,low:3995.1,close:4002.1})]),
 m5Bid:bid,m5Ask:ask
});
assert.equal(bundle.symbol,"XAUUSD");
assert.equal(bundle.fullyAligned,true);
assert.equal(bundle.executionEnabled,false);
assert.match(bundle.spreadPolicy,/SYNCHRONIZED TICK QUOTES/);

const tickCsv = "timestamp,askPrice,bidPrice,askVolume,bidVolume\\n1793008800049,4017.955,4017.445,0.00012,0.00012\\n1793008800150,4017.955,4017.565,0.00012,0.00012";
const parsedTicks = adapter.normalizeTickCsv(tickCsv);
assert.equal(parsedTicks.length, 2);
assert.equal(parsedTicks[0].isoTime, "2026-10-26T10:00:00.049Z");
assert.ok(Math.abs(parsedTicks[0].spread - 0.510) < 1e-9);
const spreadSummary = adapter.summarizeSpread(parsedTicks);
assert.equal(spreadSummary.count, 2);
assert.ok(Math.abs(spreadSummary.min - 0.390) < 1e-9);
assert.ok(Math.abs(spreadSummary.max - 0.510) < 1e-9);
assert.ok(Math.abs(spreadSummary.mean - 0.450) < 1e-9);
assert.throws(()=>adapter.normalizeTickCsv("timestamp,askPrice,bidPrice\\n1,4000,4001"),/Crossed quote/);
assert.throws(()=>adapter.summarizeSpread([]),/Non-empty normalized tick array/);
console.log("PASSED: 32");
console.log("FAILED: 0");
console.log("TOTAL: 32");
