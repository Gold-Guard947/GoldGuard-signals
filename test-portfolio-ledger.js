"use strict";
const assert=require("node:assert/strict"),portfolio=require("./portfolio-ledger.js");let passed=0;
function test(n,f){f();passed++;console.log("PASS: "+n);}
const t=(p)=>({valid:true,netPnlAccountCurrency:p,accountCurrency:"USD"});
test("module is historical-only",()=>assert.match(portfolio.mode,/HISTORICAL/));
test("equity compounds from net P/L in chronological order",()=>{const r=portfolio.calculate({startingEquity:1000,accountCurrency:"USD",trades:[t(100),t(-50),t(25)]});assert.equal(r.endingEquity,1075);assert.equal(r.netProfit,75);assert.equal(r.tradeCount,3);});
test("drawdown is calculated from net equity peak",()=>{const r=portfolio.calculate({startingEquity:1000,accountCurrency:"USD",trades:[t(100),t(-200),t(50)]});assert.equal(r.maxDrawdownCash,200);assert.equal(r.maxDrawdownPercent,200/1100*100);});
test("commission-adjusted net losses affect equity",()=>{const r=portfolio.calculate({startingEquity:1000,accountCurrency:"USD",trades:[t(-10.7)]});assert.equal(r.endingEquity,989.3);assert.equal(r.losses,1);});
test("win rate classifies net outcomes",()=>{const r=portfolio.calculate({startingEquity:100,accountCurrency:"USD",trades:[t(2),t(-1),t(0)]});assert.equal(r.wins,1);assert.equal(r.losses,1);assert.equal(r.breakEven,1);assert.equal(r.winRatePercent,33.33333333);});
test("empty ledger returns unchanged equity",()=>{const r=portfolio.calculate({startingEquity:100,accountCurrency:"USD",trades:[]});assert.equal(r.valid,true);assert.equal(r.endingEquity,100);assert.equal(r.maxDrawdownPercent,0);});
test("rejects missing trade net P/L",()=>{const r=portfolio.calculate({startingEquity:100,accountCurrency:"USD",trades:[{valid:true,accountCurrency:"USD"}]});assert.equal(r.valid,false);});
test("rejects unverified trade result",()=>assert.equal(portfolio.calculate({startingEquity:100,accountCurrency:"USD",trades:[{...t(1),valid:false}]}).valid,false));
test("rejects account currency mismatch",()=>assert.equal(portfolio.calculate({startingEquity:100,accountCurrency:"USD",trades:[{...t(1),accountCurrency:"ZAR"}]}).valid,false));
test("rejects equity depletion",()=>assert.equal(portfolio.calculate({startingEquity:100,accountCurrency:"USD",trades:[t(-100)]}).valid,false));
for(const [n,p] of [["zero starting equity",{startingEquity:0}],["missing currency",{accountCurrency:""}],["non-array trades",{trades:null}]])test("rejects "+n,()=>{const base={startingEquity:100,accountCurrency:"USD",trades:[]};assert.equal(portfolio.calculate({...base,...p}).valid,false);});
console.log("PASSED: "+passed+"; FAILED: 0; TOTAL: "+passed);
