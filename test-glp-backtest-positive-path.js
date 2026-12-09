"use strict";
const assert=require("node:assert/strict");
global.window=global;
require("./data-adapter.js");
require("./execution-cost.js");
require("./goldguard-glp-v1.js");
require("./historical-integration.js");
require("./backtest-engine.js");
const pad=n=>String(n).padStart(2,"0");
const fmt=ms=>{const d=new Date(ms);return d.getUTCFullYear()+"."+pad(d.getUTCMonth()+1)+"."+pad(d.getUTCDate())+" "+pad(d.getUTCHours())+":"+pad(d.getUTCMinutes())+":"+pad(d.getUTCSeconds());};
const decision=Date.UTC(2026,10,30,12,0,0);
const candle=(ms,o,h,l,c,spread)=>({Timestamp:fmt(ms),Open:o,High:h,Low:l,Close:c,TickVolume:10,SpreadPrice:spread,Spread:null});
const h1=Array.from({length:60},(_,i)=>{const p=100+i*0.1;return candle(decision-(60-i)*3600000,p-0.03,p+0.15,p-0.15,p+0.08,null);});
const m15=Array.from({length:16},(_,i)=>{const t=decision-(16-i)*900000;return candle(t,100,101,99,100.5,null);});
m15[15]=candle(decision-900000,99.5,101,98,100.2,null);
const m5=Array.from({length:20},(_,i)=>candle(decision-(20-i)*300000,100,100.2,99.8,100.05,0.25));
m5[18]=candle(decision-600000,100.1,101.6,100,101.5,0.25);
m5[19]=candle(decision-300000,100.5,101.1,100.1,100.8,0.25);
m5.push(candle(decision,100.95,108,100.7,107,0.25));
const input={
 symbol:"XAUUSD",strategy:"GLP",riskPercent:0.25,rewardRiskRatio:1.5,
 h1,m15,m5,
 newsStatusAt:t=>({verified:true,coverage:"complete",blocked:false,source:"SYNTHETIC TEST FIXTURE — NOT REAL CALENDAR"}),
 executionCosts:{broker:"Dukascopy historical quote reference",account:"Synthetic test only",symbol:"XAUUSD",spreadMode:"PRICE",spreadPrice:0.25,slippagePrice:0.05,commissionPerLot:0,commissionCurrency:"USD",commissionMode:"ROUND_TURN",lots:0.01},
 glpConfig:{maxSpreadPrice:0.5}
};
const result=global.GoldGuardBacktest.run(input);
assert.equal(result.valid,true,result.reason);
assert.ok(result.statistics.signalsChecked>0);
assert.equal(result.totalTrades,1,JSON.stringify({stats:result.statistics,trades:result.trades}));
assert.equal(result.statistics.wins,1);
assert.equal(result.statistics.losses,0);
assert.equal(result.trades[0].direction,"BUY");
assert.equal(result.trades[0].entryTime,fmt(decision));
assert.equal(result.trades[0].exitReason,"TAKE_PROFIT");
assert.ok(result.trades[0].takeProfit>result.trades[0].entry);
assert.ok(Math.abs((result.trades[0].takeProfit-result.trades[0].entry)/Math.abs(result.trades[0].entry-result.trades[0].stopLoss)-1.5)<1e-9);
assert.equal(result.riskPercent,0.25);
assert.equal(result.rewardRiskRatio,"1:1.5");
assert.equal(result.performanceStatus,"NET_PERFORMANCE_AVAILABLE");
console.log("GLP positive-path historical replay passed: real BUY signal, next-M5-open entry, preserved stop, correctly recalculated 1.5R target, and conservative TP exit.");
