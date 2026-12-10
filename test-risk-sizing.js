"use strict";
const assert=require("node:assert/strict");
const risk=require("./risk-sizing.js");
let passed=0;
function test(name,fn){fn();passed++;console.log("PASS: "+name);}
const base={equity:10000,riskPercent:0.5,stopDistancePrice:10,tickSize:0.01,tickValuePerLotAccountCurrency:1,minLot:0.01,maxLot:100,lotStep:0.01,commissionPerLotRoundTurn:7,commissionCurrency:"USD",accountCurrency:"USD",commissionToAccountRate:1};
test("module loads in research-only mode",()=>{assert.equal(risk.version,"1.0");assert.match(risk.mode,/HISTORICAL/);});
test("calculates position size including round-turn commission",()=>{const r=risk.calculate(base);assert.equal(r.valid,true);assert.equal(r.priceRiskPerLotAccountCurrency,1000);assert.equal(r.commissionPerLotAccountCurrency,7);assert.ok(r.actualRiskAccountCurrency<=r.riskBudget);assert.equal(r.assumptions.commissionIncludedInRiskBudget,true);});
test("wider stop reduces volume while preserving risk budget",()=>{const a=risk.calculate(base),b=risk.calculate({...base,stopDistancePrice:20});assert.ok(b.lots<a.lots);assert.ok(b.actualRiskAccountCurrency<=b.riskBudget);});
test("equity scales risk budget",()=>{const a=risk.calculate(base),b=risk.calculate({...base,equity:20000});assert.equal(b.riskBudget,2*a.riskBudget);assert.ok(b.lots>=a.lots);});
test("cross-currency commission is converted explicitly",()=>{const r=risk.calculate({...base,commissionCurrency:"USD",accountCurrency:"ZAR",commissionToAccountRate:18});assert.equal(r.valid,true);assert.equal(r.commissionPerLotAccountCurrency,126);});
test("same-currency conversion must be identity",()=>{assert.equal(risk.calculate({...base,commissionToAccountRate:2}).valid,false);});
test("missing conversion rate fails closed",()=>{const x={...base};delete x.commissionToAccountRate;assert.equal(risk.calculate(x).valid,false);});
test("missing tick value fails closed",()=>{assert.equal(risk.calculate({...base,tickValuePerLotAccountCurrency:null}).valid,false);});
test("minimum lot is rejected when it exceeds risk budget",()=>{const r=risk.calculate({...base,equity:10,minLot:0.1,lotStep:0.1,maxLot:10});assert.equal(r.valid,false);});
test("volume is rounded down to broker step",()=>{const r=risk.calculate({...base,equity:100000,lotStep:0.1,minLot:0.1});assert.equal(r.valid,true);assert.equal(Math.round(r.lots*10),r.lots*10);assert.ok(r.actualRiskAccountCurrency<=r.riskBudget);});
test("maximum lot caps position size",()=>{const r=risk.calculate({...base,equity:1000000,maxLot:2});assert.equal(r.valid,true);assert.equal(r.lots,2);assert.ok(r.actualRiskAccountCurrency<=r.riskBudget);});
for(const [name,patch] of [["zero equity",{equity:0}],["negative stop",{stopDistancePrice:-1}],["zero tick size",{tickSize:0}],["negative commission",{commissionPerLotRoundTurn:-1}],["invalid risk percent",{riskPercent:101}],["invalid volume step",{lotStep:0}]])test("rejects "+name,()=>assert.equal(risk.calculate({...base,...patch}).valid,false));
console.log("PASSED: "+passed+"; FAILED: 0; TOTAL: "+passed);
