"use strict";
const assert=require("node:assert/strict");
global.window=global;
require("./data-adapter.js");
require("./signal-engine.js");
require("./historical-integration.js");
require("./execution-cost.js");
require("./instrument-spec.js");
require("./trade-accounting.js");
require("./portfolio-ledger.js");
require("./backtest-accounting-bridge.js");
require("./backtest-engine.js");
require("./backtest-engine-v1.3.js");
const engine=global.GoldGuardBacktestV13;
let passed=0;function test(n,f){f();passed++;console.log("PASS: "+n);}
const spec={broker:"ExampleBroker",account:"Demo",symbol:"XAUUSD",quoteCurrency:"USD",accountCurrency:"USD",tickValueCurrency:"USD",pointSize:.01,tickSize:.01,tickValuePerLotAccountCurrency:1,contractSize:100,volumeMin:.01,volumeMax:100,volumeStep:.01,digits:2,source:"Illustrative fixture only",verifiedAt:"2026-01-01T00:00:00Z"};
const executionCosts={broker:"ExampleBroker",account:"Demo",symbol:"XAUUSD",pointSize:.01,spreadPoints:20,slippagePoints:1,commissionPerLot:3.5,commissionCurrency:"USD",commissionMode:"PER_SIDE"};
const accountingConfig={spec,accountCurrency:"USD",commissionToAccountRate:1,startingEquity:10000};
function candles(n,start,step){return Array.from({length:n},(_,i)=>{const d=new Date(start+i*step);return{Timestamp:d.getUTCFullYear()+"."+String(d.getUTCMonth()+1).padStart(2,"0")+"."+String(d.getUTCDate()).padStart(2,"0")+" "+String(d.getUTCHours()).padStart(2,"0")+":"+String(d.getUTCMinutes()).padStart(2,"0")+":"+String(d.getUTCSeconds()).padStart(2,"0"),Open:4000,High:4002,Low:3998,Close:4001,TickVolume:100,Spread:20};});}
function input(m5){const start=Date.UTC(2026,0,1);return{symbol:"XAUUSD",h1:candles(100,start,3600000),m15:candles(400,start,900000),m5,newsBlocked:false,executionCosts,accountingConfig,riskPercent:.5};}
test("V1.3 engine is isolated from V1.2",()=>{assert.equal(engine.version,"1.3");assert.equal(global.GoldGuardBacktest.version,"1.2");});
test("rejects missing verified account configuration",()=>{global.GoldGuardHistoricalIntegration={analyze:()=>({result:{status:"WAIT"}})};const x=input(candles(1200,Date.UTC(2026,0,1),300000));delete x.accountingConfig;assert.equal(engine.run(x).valid,false);});
test("rejects a historical symbol that differs from verified contract",()=>{global.GoldGuardHistoricalIntegration={analyze:()=>({result:{status:"WAIT"}})};const x=input(candles(1200,Date.UTC(2026,0,1),300000));x.symbol="EURUSD";assert.equal(engine.run(x).valid,false);});
test("WAIT-only replay preserves starting cash equity",()=>{global.GoldGuardHistoricalIntegration={analyze:()=>({result:{status:"WAIT"}})};const r=engine.run(input(candles(1200,Date.UTC(2026,0,1),300000)));assert.equal(r.valid,true);assert.equal(r.totalTrades,0);assert.equal(r.startingEquity,10000);assert.equal(r.endingEquity,10000);assert.equal(r.performanceStatus,"NET_ACCOUNT_CURRENCY_PNL");});
test("one closed trade sizes dynamically and reconciles net account PnL",()=>{let issued=false;global.GoldGuardHistoricalIntegration={analyze:()=>{if(issued)return{result:{status:"WAIT"}};issued=true;return{result:{status:"BUY",entry:4000,stopLoss:3990,takeProfit:4020}};}};const m5=candles(1200,Date.UTC(2026,0,1),300000);m5[602].High=4025;m5[602].Close=4022;const r=engine.run(input(m5));assert.equal(r.valid,true);assert.equal(r.totalTrades,1);const t=r.trades[0];assert.equal(t.lots,.04);assert.ok(t.netPnlAccountCurrency>0);assert.equal(t.totalCommission,.28);assert.equal(t.outcome,"WIN");assert.equal(r.endingEquity,10000+t.netPnlAccountCurrency);assert.equal(r.returnBasis,"COMPOUNDED_ACCOUNT_CURRENCY_NET_PNL_FROM_PER_TRADE_LOTS");assert.equal(r.portfolioReconciliation.valid,true);assert.equal(r.portfolioReconciliation.endingEquity,r.endingEquity);assert.equal(r.portfolioReconciliation.tradeCount,1);});
test("risk sizing compounds and recalculates lots after a profitable closed trade",()=>{let n=0;global.GoldGuardHistoricalIntegration={analyze:()=>{n++;return n<=2?{result:{status:"BUY",entry:4000,stopLoss:3992.21,takeProfit:4016}}:{result:{status:"WAIT"}};}};const m5=candles(1200,Date.UTC(2026,0,1),300000);m5[602].High=4017;m5[605].High=4017;const x=input(m5);x.accountingConfig={...accountingConfig,startingEquity:11299};const r=engine.run(x);assert.equal(r.valid,true);assert.equal(r.totalTrades,2);assert.equal(r.trades[0].lots,.06);assert.equal(r.trades[1].lots,.07);assert.ok(r.trades[1].requestedRiskCash>r.trades[0].requestedRiskCash);assert.equal(r.portfolioReconciliation.valid,true);assert.equal(r.portfolioReconciliation.tradeCount,2);assert.equal(r.portfolioReconciliation.endingEquity,r.endingEquity);});
test("suppresses headline performance when a position remains open at data end",()=>{let issued=false;global.GoldGuardHistoricalIntegration={analyze:()=>{if(issued)return{result:{status:"WAIT"}};issued=true;return{result:{status:"BUY",entry:4000,stopLoss:3990,takeProfit:4020}};}};const r=engine.run(input(candles(1200,Date.UTC(2026,0,1),300000)));assert.equal(r.valid,true);assert.equal(r.totalTrades,0);assert.notEqual(r.openTrade,null);assert.equal(r.headlinePerformanceComplete,false);assert.equal(r.openPositionExcludedFromHeadlineMetrics,true);assert.equal(r.performanceStatus,"INCOMPLETE_OPEN_POSITION_EXCLUDED_FROM_PERFORMANCE_METRICS");assert.equal(r.netReturnPercent,null);assert.equal(r.netWinRate,null);assert.equal(r.maxDrawdownPercent,null);assert.equal(r.closedTradeNetReturnPercent,0);assert.equal(r.openPositionStatus,"OPEN_AT_DATA_END_NOT_INCLUDED_IN_CLOSED_TRADE_EQUITY");});
console.log("PASSED: "+passed+"; FAILED: 0; TOTAL: "+passed);
