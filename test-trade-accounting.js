"use strict";
const assert=require("node:assert/strict"),ledger=require("./trade-accounting.js");let passed=0;
function test(n,f){f();passed++;console.log("PASS: "+n);}
const base={direction:"BUY",entryFillPrice:2000,exitFillPrice:2010,lots:.1,tickSize:.01,tickValuePerLotAccountCurrency:1,commissionPerLotRoundTurn:7,commissionCurrency:"USD",accountCurrency:"USD",commissionToAccountRate:1,plannedRiskCash:100};
test("historical-only module",()=>{assert.match(ledger.mode,/HISTORICAL/);});
test("BUY gross, commission, net and R reconcile",()=>{const r=ledger.calculate(base);assert.equal(r.grossPricePnlAccountCurrency,100);assert.equal(r.roundTurnCommissionAccountCurrency,.7);assert.equal(r.netPnlAccountCurrency,99.3);assert.equal(r.netR,.993);});
test("SELL direction reverses price move",()=>assert.equal(ledger.calculate({...base,direction:"SELL",entryFillPrice:2010,exitFillPrice:2000}).netPnlAccountCurrency,99.3));
test("losing BUY includes commission",()=>{const r=ledger.calculate({...base,exitFillPrice:1999});assert.equal(r.netPnlAccountCurrency,-10.7);assert.equal(r.netOutcome,"LOSS");});
test("cross-currency commission conversion",()=>assert.equal(ledger.calculate({...base,accountCurrency:"ZAR",commissionToAccountRate:18}).roundTurnCommissionAccountCurrency,12.6));
test("commission deducted once",()=>assert.equal(ledger.calculate(base).assumptions.commissionDeductedOnce,true));
test("zero commission leaves gross and net equal",()=>{const r=ledger.calculate({...base,commissionPerLotRoundTurn:0});assert.equal(r.grossPricePnlAccountCurrency,r.netPnlAccountCurrency);});
test("commission can turn a small gross winner into a net loss",()=>{const r=ledger.calculate({...base,exitFillPrice:2000.05});assert.equal(r.grossPricePnlAccountCurrency,0.5);assert.equal(r.netOutcome,"LOSS");});
test("flat trade loses commission",()=>assert.equal(ledger.calculate({...base,exitFillPrice:2000}).netPnlAccountCurrency,-.7));
test("missing planned risk leaves net R unavailable",()=>{const x={...base};delete x.plannedRiskCash;assert.equal(ledger.calculate(x).netR,null);});
for(const [n,p] of [["missing FX",{commissionToAccountRate:null}],["bad direction",{direction:"LONG"}],["zero lots",{lots:0}],["zero tick size",{tickSize:0}],["wrong same currency rate",{commissionToAccountRate:2}],["negative commission",{commissionPerLotRoundTurn:-1}],["invalid planned risk",{plannedRiskCash:0}],["missing fill",{entryFillPrice:null}]])test("rejects "+n,()=>assert.equal(ledger.calculate({...base,...p}).valid,false));
console.log("PASSED: "+passed+"; FAILED: 0; TOTAL: "+passed);
