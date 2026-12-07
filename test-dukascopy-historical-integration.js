"use strict";
const assert = require("node:assert/strict");
const adapter = require("./dukascopy-adapter.js");
const integration = require("./dukascopy-historical-integration.js");
const realValidator = require("./historical-data-validator-v2.0.js");
const start = Date.UTC(2026, 9, 26);
function candle(offset, delta) {
  const d = delta || 0;
  return { timestamp: start + offset, open: 4000 + d, high: 4005 + d, low: 3995 + d, close: 4002 + d, volume: 10 };
}
function normalized(tf, side, rows) { return adapter.normalizeRows(rows, { timeframe: tf, side }); }
function makeBundle() {
  const input = {};
  ["H1","M15","M5"].forEach((tf, i) => {
    const step = [3600000,900000,300000][i];
    const rows = [candle(0), candle(step)];
    const askRows = rows.map(r => ({...r, open:r.open+0.2, high:r.high+0.2, low:r.low+0.2, close:r.close+0.2}));
    const key = tf.toLowerCase();
    input[key+"Bid"] = normalized(tf,"bid",rows);
    input[key+"Ask"] = normalized(tf,"ask",askRows);
  });
  return adapter.buildBundle(input);
}
const validator = {
  validate(candles, tf, config) {
    assert.equal(config.checkGaps, false);
    return {valid:true,complete:true,status:"PASS",version:"2.0",stats:{candleCount:candles.length},warnings:[]};
  }
};
const bundle = makeBundle();
const validated = integration.validateBundle(bundle, validator);
assert.equal(validated.valid, true);
assert.equal(validated.status, "VALIDATED");
assert.equal(validated.results.H1BID.version, "2.0");
assert.equal(validated.warnings.length, 0);
assert.equal(Object.keys(validated.results).length, 6);
assert.equal(validated.executionEnabled, false);
assert.throws(() => integration.validateBundle(bundle, null), /Validator V2.0 is unavailable/);
assert.throws(() => integration.validateBundle(null, validator), /normalized Dukascopy/);
assert.throws(() => integration.validateBundle({...bundle,timeframes:{}}, validator), /no matched/);
const realValidated = integration.validateBundle(bundle, realValidator);
assert.equal(realValidated.valid, true);
assert.equal(realValidated.status, "VALIDATED_WITH_WARNINGS");
assert.ok(realValidated.warnings.length > 0);
assert.equal(realValidated.results.M5ASK.version, "2.0");
const badValidator = {validate:()=>({valid:false,complete:true,status:"FAIL"})};
assert.equal(integration.validateBundle(bundle,badValidator).valid,false);
const partial = adapter.buildBundle({
 h1Bid:normalized("H1","bid",[candle(0),candle(3600000)]),
 h1Ask:normalized("H1","ask",[candle(0,0.2)]),
 m15Bid:normalized("M15","bid",[candle(0),candle(900000)]),
 m15Ask:normalized("M15","ask",[candle(0,0.2),candle(900000,0.2)]),
 m5Bid:normalized("M5","bid",[candle(0),candle(300000)]),
 m5Ask:normalized("M5","ask",[candle(0,0.2),candle(300000,0.2)])
});
assert.equal(integration.validateBundle(partial,validator).valid,false);
assert.equal(integration.validateBundle(partial,validator).status,"INCOMPLETE_ALIGNMENT");
const sampleTicks = adapter.normalizeTicks([
 {timestamp:start,bid:4000,ask:4000.2},
 {timestamp:start+1000,bid:4000.1,ask:4000.3},
 {timestamp:start+300000,bid:4000.2,ask:4000.4}
]);
const spreadBuild = adapter.buildM5SpreadPoints(sampleTicks,bundle.timeframes.M5.matched.map(pair=>pair.bid).length ? {
 timeframe:"M5",candles:bundle.timeframes.M5.matched.map(pair=>pair.bid)
 } : null,0.01);
assert.equal(spreadBuild.candlesCovered,2);
assert.equal(spreadBuild.totalTicksUsed,3);
assert.ok(Math.abs(spreadBuild.spreadPointsByTimestamp[String(start)]-20)<1e-9);
assert.throws(()=>adapter.buildM5SpreadPoints(sampleTicks,{timeframe:"M5",candles:[]},0.01),/normalized M5/);
assert.throws(()=>adapter.buildM5SpreadPoints(sampleTicks,{timeframe:"M5",candles:[{timestamp:start}]},0.01),/No Dukascopy ticks/);

const spreads = {};
bundle.timeframes.M5.matched.forEach(pair => { spreads[String(pair.timestamp)] = 20; });
const costs = {pointSize:0.01,spreadPoints:20,slippagePoints:0,commissionPerLot:0,commissionCurrency:"USD",commissionMode:"ROUND_TURN",lots:0.01};
const input = integration.buildBacktestInput(bundle,{newsBlocked:false,executionCosts:costs,pointSize:0.01,spreadPointsByTimestamp:spreads});
assert.equal(input.h1.length,2);
assert.equal(input.m15.length,2);
assert.equal(input.m5.length,2);
assert.equal(input.m5[0].Spread,20);
assert.equal(input.m5[0].Timestamp,"2026.10.26 00:00:00");
assert.equal(input.providerCandleSide,"BID");
assert.equal(input.askCandlesPreservedSeparately,true);
assert.throws(()=>integration.buildBacktestInput(bundle,{newsBlocked:0,executionCosts:costs,pointSize:0.01,spreadPointsByTimestamp:spreads}),/newsBlocked/);
assert.throws(()=>integration.buildBacktestInput(bundle,{newsBlocked:false,pointSize:0.01,spreadPointsByTimestamp:spreads}),/executionCosts/);
assert.throws(()=>integration.buildBacktestInput(bundle,{newsBlocked:false,executionCosts:costs,pointSize:0,spreadPointsByTimestamp:spreads}),/pointSize/);
assert.throws(()=>integration.buildBacktestInput(bundle,{newsBlocked:false,executionCosts:costs,pointSize:0.01}),/spreadPointsByTimestamp/);
assert.throws(()=>integration.buildBacktestInput(bundle,{newsBlocked:false,executionCosts:costs,pointSize:0.01,spreadPointsByTimestamp:{}}),/exactly one value/);
assert.throws(()=>integration.buildBacktestInput(bundle,{newsBlocked:false,executionCosts:{...costs,pointSize:0.1},pointSize:0.01,spreadPointsByTimestamp:spreads}),/must match/);
const missing = {...spreads}; delete missing[String(bundle.timeframes.M5.matched[0].timestamp)];
assert.throws(()=>integration.buildBacktestInput(bundle,{newsBlocked:false,executionCosts:costs,pointSize:0.01,spreadPointsByTimestamp:missing}),/exactly one value/);
const invalidSpread = {...spreads,[String(bundle.timeframes.M5.matched[0].timestamp)]:-1};
assert.throws(()=>integration.buildBacktestInput(bundle,{newsBlocked:false,executionCosts:costs,pointSize:0.01,spreadPointsByTimestamp:invalidSpread}),/Missing or invalid tick-derived/);
assert.throws(()=>integration.buildBacktestInput({...bundle,fullyAligned:false},{newsBlocked:false,executionCosts:costs,pointSize:0.01,spreadPointsByTimestamp:spreads}),/must align/);
const invalidValidator = {validate:()=>({valid:true,complete:false,status:"INCOMPLETE"})};
assert.equal(integration.validateBundle(bundle,invalidValidator).valid,false);
console.log("PASSED: 22");
console.log("FAILED: 0");
console.log("TOTAL: 22");
