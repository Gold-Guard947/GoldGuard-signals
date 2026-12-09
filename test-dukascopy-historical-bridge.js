"use strict";
const assert=require("node:assert/strict");
const bridge=require("./dukascopy-historical-bridge.js");
const D=300000, base=Date.UTC(2026,9,26);
function aligned(tf,rows){
  return {matched:rows.map(offset=>({bid:{timestamp:base+offset,open:4000,high:4005,low:3995,close:4002}}))};
}
const datasets={timeframes:{
 H1:aligned("H1",[0]),M15:aligned("M15",[0,900000]),M5:aligned("M5",[0,D,2*D])
}};
const ticks=[
 {timestamp:base+1000,spread:0.50},{timestamp:base+2000,spread:0.60},
 {timestamp:base+D+1000,spread:0.40},{timestamp:base+D+2000,spread:0.50}
];
const result=bridge.build(datasets,{pointSize:0.01,m5Ticks:ticks,newsBlocked:false});
assert.equal(result.valid,true);
assert.equal(result.data.h1.length,1);
assert.equal(result.data.h1[0].Timestamp,"2026.10.26 00:00:00");
assert.equal(result.data.m5[0].Spread,55);
assert.equal(result.data.m5[1].Spread,45);
assert.equal(result.data.m5[2].Spread,null);
assert.equal(result.quality.m5CandlesWithTickSpread,2);
assert.equal(result.quality.m5CandlesMissingTickSpread,1);
assert.equal(result.quality.m5TickCoveragePercent,66.67);
assert.equal(result.quality.executionReadiness,false);
assert.equal(result.data.m5[0].TickVolume,null);
const noCoverage=bridge.build(datasets,{m5Ticks:[],newsBlocked:true});
assert.equal(noCoverage.quality.pointSize,null);
assert.equal(noCoverage.quality.executionReadiness,false);
assert.equal(noCoverage.data.m5.every(c=>c.Spread===null),true);
const rawOnly=bridge.build(datasets,{m5Ticks:ticks,newsBlocked:false});
assert.equal(rawOnly.data.m5[0].SpreadPrice,0.55);
assert.equal(rawOnly.data.m5[0].Spread,null);
assert.equal(rawOnly.quality.spreadPointConversionAvailable,false);
assert.equal(rawOnly.quality.executionReadiness,false);
assert.throws(()=>bridge.build(datasets,{pointSize:0,m5Ticks:ticks,newsBlocked:false}),/pointSize/);
assert.equal(result.data.m5[0].SpreadPrice,0.55);
assert.equal(result.quality.spreadPointConversionAvailable,true);
assert.equal(result.quality.spreadPointCoveragePercent,66.67);
const noCalendarReplay=bridge.buildGlpReplayInput(result,{executionCosts:{spreadMode:"PRICE",spreadPrice:0.55,slippagePrice:0.05,commissionPerLot:0,commissionCurrency:"USD",commissionMode:"ROUND_TURN",lots:0.01}});
assert.equal(noCalendarReplay.dataProvenance.newsStatus,"UNAVAILABLE_FAIL_CLOSED");
assert.equal(noCalendarReplay.newsStatusAt(base+1000).verified,false);
assert.throws(()=>bridge.buildGlpReplayInput(result,{calendar:{valid:true},executionCosts:{}}),/statusAt function/);
const queried=[];
const calendar={valid:true,provenance:{provider:"TEST CALENDAR ONLY",datasetId:"synthetic-calendar",sourceUrl:"https://example.invalid/calendar",retrievedAt:"2026-12-01T00:00:00Z"},auditId:"a".repeat(64),statusAt:t=>{queried.push(t);return {verified:true,coverage:"complete",blocked:false,source:"TEST CALENDAR ONLY"};}};
const replay=bridge.buildGlpReplayInput(result,{calendar,executionCosts:{spreadMode:"PRICE",spreadPrice:0.55,slippagePrice:0.05,commissionPerLot:0,commissionCurrency:"USD",commissionMode:"ROUND_TURN",lots:0.01}});
assert.equal(replay.strategy,"GLP");
assert.equal(typeof replay.newsStatusAt,"function");
const sampleTime=base+12345;
assert.equal(replay.newsStatusAt(sampleTime).verified,true);
assert.deepEqual(queried,[sampleTime]);
assert.equal(replay.executionCosts.lots,0.01);
assert.equal(replay.riskPercent,0.25);
assert.equal(replay.rewardRiskRatio,1.5);
assert.equal(replay.dataProvenance.provider,"Dukascopy");
assert.throws(()=>bridge.buildGlpReplayInput(result,{calendar,executionCosts:{},riskPercent:0.75}),/riskPercent/);
assert.throws(()=>bridge.build(datasets,{pointSize:0.01,m5Ticks:[{timestamp:base,spread:-1}],newsBlocked:false}),/Invalid normalized synchronized tick/);
assert.throws(()=>bridge.build(datasets,{pointSize:0.01,m5Ticks:[{timestamp:base,spread:0.5},{timestamp:base,spread:0.6}],newsBlocked:false}),/unique and increasing/);
assert.throws(()=>bridge.build(datasets,{pointSize:0.01,m5Ticks:ticks,newsBlocked:"false"}),/newsBlocked/);
console.log("PASSED: 18");
console.log("FAILED: 0");
console.log("TOTAL: 18");
