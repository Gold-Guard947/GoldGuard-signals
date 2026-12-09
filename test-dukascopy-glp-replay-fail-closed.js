"use strict";
const assert=require("node:assert/strict");
const fs=require("node:fs");
const path=require("node:path");
const dir=process.argv[2]||"dukascopy-glp";
global.window=global;
const adapter=require("./dukascopy-adapter.js");
const bridge=require("./dukascopy-historical-bridge.js");
require("./data-adapter.js");
require("./execution-cost.js");
require("./goldguard-glp-v1.js");
require("./historical-integration.js");
require("./backtest-engine.js");
function read(tf,side){
 const file=path.join(dir,"xauusd-"+tf+"-"+side+".csv");
 assert.equal(fs.existsSync(file),true,"Missing "+file);
 return adapter.normalizeCsv(fs.readFileSync(file,"utf8"),{timeframe:tf.toUpperCase(),side});
}
const bundle=adapter.buildBundle({
 h1Bid:read("h1","bid"),h1Ask:read("h1","ask"),
 m15Bid:read("m15","bid"),m15Ask:read("m15","ask"),
 m5Bid:read("m5","bid"),m5Ask:read("m5","ask")
});
assert.equal(bundle.fullyAligned,true);
const ticks=adapter.normalizeTickCsv(fs.readFileSync(path.join(dir,"xauusd-m5-ticks.csv"),"utf8"));
const bridged=bridge.build(bundle,{m5Ticks:ticks,newsBlocked:false});
assert.equal(bridged.valid,true);
assert.equal(bridged.quality.m5TickCoveragePercent,100,"All replay M5 candles require observed tick spreads");
const costs={
 broker:"Dukascopy historical quote reference — not Exness",
 account:"Historical research only",
 symbol:"XAUUSD",
 spreadMode:"PRICE",
 spreadPrice:0.55,
 slippagePrice:0.05,
 commissionPerLot:0,
 commissionCurrency:"USD",
 commissionMode:"ROUND_TURN",
 lots:0.01
};
const input=bridge.buildGlpReplayInput(bridged,{executionCosts:costs,riskPercent:0.25,rewardRiskRatio:1.5,glpConfig:{maxSpreadPrice:1.5}});
assert.equal(input.strategy,"GLP");
assert.equal(input.dataProvenance.newsStatus,"UNAVAILABLE_FAIL_CLOSED");
let lookups=0;
const original=input.newsStatusAt;
const replayInput=Object.assign({},input,{
 newsStatusAt:timestamp=>{lookups++;return original(timestamp);}
});
const result=global.GoldGuardBacktest.run(replayInput);
assert.equal(result.valid,true,result.reason);
assert.ok(lookups>0,"Every GLP decision must query timestamped news status");
assert.equal(result.totalTrades,0,"Missing real historical news coverage must block every GLP trade");
assert.ok(result.statistics.waitSignals>0);
assert.equal(result.performanceStatus,"INSUFFICIENT_CLOSED_TRADES");
assert.equal(result.executionCosts.executionReadiness,false);
const summary={
 status:"PASS — FAIL-CLOSED PLUMBING ONLY",
 mode:"HISTORICAL RESEARCH ONLY",
 symbol:"XAUUSD",
 provider:"Dukascopy",
 candles:{h1:bridged.data.h1.length,m15:bridged.data.m15.length,m5:bridged.data.m5.length},
 synchronizedTicks:ticks.length,
 m5TickSpreadCoveragePercent:bridged.quality.m5TickCoveragePercent,
 strategy:"GLP",
 newsStatus:"UNAVAILABLE — FAIL CLOSED",
 timestampedNewsLookups:lookups,
 trades:result.totalTrades,
 waitSignals:result.statistics.waitSignals,
 invalidSignals:result.statistics.invalidSignals,
 executionReadiness:false,
 limitations:[
  "No independently reviewed historical economic calendar was supplied; all GLP decisions must WAIT.",
  "No strategy performance result is claimed; zero trades are expected under fail-closed news protection.",
  "Dukascopy quote spreads are not Exness executable spreads.",
  "Slippage and commission settings are placeholders, not verified broker costs.",
  "This workflow tests real-market-data plumbing and fail-closed behaviour only."
 ]
};
fs.writeFileSync(path.join(dir,"glp-fail-closed-replay-report.json"),JSON.stringify(summary,null,2)+"\n");
console.log(JSON.stringify(summary,null,2));
