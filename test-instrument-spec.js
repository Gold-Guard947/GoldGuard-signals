"use strict";
const assert=require("node:assert/strict"),sizing=require("./instrument-spec.js");let passed=0;
function test(n,f){f();passed++;console.log("PASS: "+n);}
const spec={broker:"ExampleBroker",account:"Demo",symbol:"XAUUSD",quoteCurrency:"USD",accountCurrency:"USD",tickValueCurrency:"USD",pointSize:.01,tickSize:.01,tickValuePerLotAccountCurrency:1,contractSize:100,volumeMin:.01,volumeMax:100,volumeStep:.01,digits:2,source:"User-verified MT5 symbol specification",verifiedAt:"2026-12-10T00:00:00Z"};
test("historical-only sizing module",()=>assert.match(sizing.mode,/HISTORICAL/));
test("valid explicit instrument metadata accepted",()=>assert.equal(sizing.validate(spec).valid,true));
test("0.5% cash risk calculated from equity and stop ticks",()=>{const r=sizing.calculatePositionSize({equity:10000,riskPercent:.5,entryPrice:4000,stopLoss:3990,accountCurrency:"USD",spec});assert.equal(r.valid,true);assert.equal(r.requestedRiskCash,50);assert.equal(r.lots,.05);assert.equal(r.estimatedStopLossCash,50);});
test("volume rounds down to step without exceeding risk",()=>{const r=sizing.calculatePositionSize({equity:10000,riskPercent:.5,entryPrice:4000,stopLoss:3991,accountCurrency:"USD",spec});assert.equal(r.valid,true);assert.equal(r.lots,.05);assert.ok(r.estimatedStopLossCash<=r.requestedRiskCash);});
test("rejects absent contract metadata",()=>{const x={...spec};delete x.contractSize;assert.equal(sizing.validate(x).valid,false);});
test("rejects absent tick value",()=>{const x={...spec};delete x.tickValuePerLotAccountCurrency;assert.equal(sizing.validate(x).valid,false);});
test("rejects tick value not denominated in account currency",()=>assert.equal(sizing.validate({...spec,tickValueCurrency:"EUR"}).valid,false));
test("rejects stale or invalid timestamp syntax",()=>assert.equal(sizing.validate({...spec,verifiedAt:"not-a-date"}).valid,false));
test("rejects account currency mismatch",()=>assert.equal(sizing.calculatePositionSize({equity:10000,riskPercent:.5,entryPrice:4000,stopLoss:3990,accountCurrency:"ZAR",spec}).valid,false));
test("rejects minimum lot that would breach risk budget",()=>{const x={...spec,volumeMin:.1};const r=sizing.calculatePositionSize({equity:10000,riskPercent:.5,entryPrice:4000,stopLoss:3990,accountCurrency:"USD",spec:x});assert.equal(r.valid,false);});
test("rejects zero stop distance",()=>assert.equal(sizing.calculatePositionSize({equity:10000,riskPercent:.5,entryPrice:4000,stopLoss:4000,accountCurrency:"USD",spec}).valid,false));
test("caps volume at verified maximum",()=>{const x={...spec,volumeMax:.03};const r=sizing.calculatePositionSize({equity:100000,riskPercent:1,entryPrice:4000,stopLoss:3990,accountCurrency:"USD",spec:x});assert.equal(r.valid,true);assert.equal(r.lots,.03);assert.ok(r.estimatedStopLossCash<=r.requestedRiskCash);});
console.log("PASSED: "+passed+"; FAILED: 0; TOTAL: "+passed);
