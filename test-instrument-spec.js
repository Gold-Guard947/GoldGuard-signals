"use strict";
const assert=require("node:assert/strict"),sizing=require("./instrument-spec.js");let passed=0;
function test(n,f){f();passed++;console.log("PASS: "+n);}
const spec={broker:"ExampleBroker",account:"Demo",symbol:"XAUUSD",quoteCurrency:"USD",accountCurrency:"USD",tickValueCurrency:"USD",pointSize:.01,tickSize:.01,tickValuePerLotAccountCurrency:1,contractSize:100,volumeMin:.01,volumeMax:100,volumeStep:.01,digits:2,source:"Illustrative test fixture; not broker data",verifiedAt:"2026-01-01T00:00:00Z"};
const base={direction:"BUY",equity:10000,riskPercent:.5,entryFillPrice:4000.2,stopLossFillPrice:3990.2,accountCurrency:"USD",spec,commissionPerLotRoundTurn:7,commissionCurrency:"USD",commissionToAccountRate:1};
test("historical-only sizing module",()=>assert.match(sizing.mode,/HISTORICAL/));
test("valid explicit instrument metadata accepted",()=>assert.equal(sizing.validate(spec).valid,true));
test("0.5% sizing includes stop cash risk and round-turn commission",()=>{const r=sizing.calculatePositionSize(base);assert.equal(r.valid,true);assert.equal(r.requestedRiskCash,50);assert.equal(r.lots,.04);assert.equal(r.estimatedPriceRiskCash,40);assert.equal(r.estimatedCommissionCash,.28);assert.ok(r.estimatedAllInRiskCash<=50);});
test("volume rounds down to step and stays inside all-in risk cap",()=>{const r=sizing.calculatePositionSize({...base,stopLossFillPrice:3991.2});assert.equal(r.valid,true);assert.equal(r.lots,.05);assert.ok(r.estimatedAllInRiskCash<=r.requestedRiskCash);});
test("rejects absent contract metadata",()=>{const x={...spec};delete x.contractSize;assert.equal(sizing.validate(x).valid,false);});
test("rejects absent tick value",()=>{const x={...spec};delete x.tickValuePerLotAccountCurrency;assert.equal(sizing.validate(x).valid,false);});
test("rejects tick value not in account currency",()=>assert.equal(sizing.validate({...spec,tickValueCurrency:"EUR"}).valid,false));
test("rejects invalid verification timestamp",()=>assert.equal(sizing.validate({...spec,verifiedAt:"not-a-date"}).valid,false));
test("rejects future verification timestamp",()=>assert.equal(sizing.validate({...spec,verifiedAt:"2999-01-01T00:00:00Z"}).valid,false));
test("rejects account currency mismatch",()=>assert.equal(sizing.calculatePositionSize({...base,accountCurrency:"ZAR"}).valid,false));
test("rejects minimum lot that would breach all-in risk",()=>{const x={...spec,volumeMin:.1};assert.equal(sizing.calculatePositionSize({...base,spec:x}).valid,false);});
test("rejects zero stop distance",()=>assert.equal(sizing.calculatePositionSize({...base,stopLossFillPrice:base.entryFillPrice}).valid,false));
test("rejects BUY stop on wrong side of entry",()=>assert.equal(sizing.calculatePositionSize({...base,stopLossFillPrice:4010}).valid,false));
test("rejects SELL stop on wrong side of entry",()=>assert.equal(sizing.calculatePositionSize({...base,direction:"SELL",stopLossFillPrice:3990}).valid,false));
test("accepts correctly placed SELL stop",()=>assert.equal(sizing.calculatePositionSize({...base,direction:"SELL",stopLossFillPrice:4010}).valid,true));
test("rejects missing trade direction",()=>assert.equal(sizing.calculatePositionSize({...base,direction:null}).valid,false));
test("caps volume at verified maximum",()=>{const x={...spec,volumeMax:.03};const r=sizing.calculatePositionSize({...base,equity:100000,riskPercent:1,spec:x});assert.equal(r.valid,true);assert.equal(r.lots,.03);assert.ok(r.estimatedAllInRiskCash<=r.requestedRiskCash);});
test("requires commission conversion metadata",()=>assert.equal(sizing.calculatePositionSize({...base,commissionToAccountRate:null}).valid,false));
test("same-currency commission requires conversion rate one",()=>assert.equal(sizing.calculatePositionSize({...base,commissionToAccountRate:2}).valid,false));

test("converts round-turn commission into account currency before sizing",()=>{const zspec={...spec,accountCurrency:"ZAR",tickValueCurrency:"ZAR",tickValuePerLotAccountCurrency:18};const r=sizing.calculatePositionSize({...base,equity:1000000,accountCurrency:"ZAR",spec:zspec,commissionCurrency:"USD",commissionToAccountRate:18});assert.equal(r.valid,true);assert.equal(r.estimatedCommissionCash,34.02);assert.ok(r.estimatedAllInRiskCash<=r.requestedRiskCash);});
test("zero commission remains valid when currency conversion is explicitly supplied",()=>{const r=sizing.calculatePositionSize({...base,commissionPerLotRoundTurn:0});assert.equal(r.valid,true);assert.equal(r.estimatedCommissionCash,0);});
console.log("PASSED: "+passed+"; FAILED: 0; TOTAL: "+passed);
