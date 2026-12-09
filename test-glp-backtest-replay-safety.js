"use strict";
const assert=require("node:assert/strict");
global.window=global;
require("./data-adapter.js");
require("./execution-cost.js");
require("./goldguard-glp-v1.js");
require("./historical-integration.js");
require("./backtest-engine.js");
const fmt=ms=>{const d=new Date(ms),p=n=>String(n).padStart(2,"0");return d.getUTCFullYear()+"."+p(d.getUTCMonth()+1)+"."+p(d.getUTCDate())+" "+p(d.getUTCHours())+":"+p(d.getUTCMinutes())+":"+p(d.getUTCSeconds());};
const start=Date.UTC(2026,10,1,0,0,0);
const make=(n,step,spread)=>Array.from({length:n},(_,i)=>({Timestamp:fmt(start+i*step),Open:2650,High:2651,Low:2649,Close:2650.2,TickVolume:10,SpreadPrice:spread,Spread:null}));
const input={
 symbol:"XAUUSD",strategy:"GLP",riskPercent:0.25,rewardRiskRatio:1.5,
 h1:make(60,3600000,null),m15:make(240,900000,null),m5:make(720,300000,0.25),
 executionCosts:{broker:"Dukascopy historical research",account:"Research only",symbol:"XAUUSD",spreadMode:"PRICE",spreadPrice:0.25,slippagePrice:0.05,commissionPerLot:0,commissionCurrency:"USD",commissionMode:"ROUND_TURN",lots:0.01},
 glpConfig:{maxSpreadPrice:0.5}
};
const missingProvider=global.GoldGuardBacktest.run({...input,newsStatusAt:undefined});
assert.equal(missingProvider.valid,false);
assert.match(missingProvider.reason,/time-indexed verified historical news provider/);
let calls=0,first=null,last=null;
const noEvidence=global.GoldGuardBacktest.run({...input,newsStatusAt:t=>{calls++;first??=t;last=t;return null;}});
assert.equal(noEvidence.valid,true,noEvidence.reason);
assert.ok(calls>0,"news provider must be consulted at decision timestamps");
assert.equal(noEvidence.totalTrades,0,"unverified news must never allow trades");
assert.ok(noEvidence.statistics.waitSignals>0);
assert.equal(noEvidence.riskPercent,0.25);
assert.equal(noEvidence.rewardRiskRatio,"1:1.5");
assert.ok(first<last,"news provider must receive chronological decision timestamps");
let blockedCalls=0;
const blocked=global.GoldGuardBacktest.run({...input,newsStatusAt:t=>{blockedCalls++;return {verified:true,coverage:"complete",blocked:true,source:"TEST CALENDAR FIXTURE"};}});
assert.equal(blocked.valid,true,blocked.reason);
assert.equal(blocked.totalTrades,0);
assert.ok(blockedCalls>0);
assert.ok(blocked.statistics.waitSignals>0);
console.log("GLP full historical replay safety passed: timestamped news lookup, fail-closed missing coverage, major-news block, 0.25% risk, and 1.5R configuration.");
