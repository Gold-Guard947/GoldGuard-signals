"use strict";
const assert=require("node:assert/strict");
const vm=require("node:vm");
const fs=require("node:fs");
const source=fs.readFileSync("out-of-sample.js","utf8");
let calls=[];
const context={console,window:{
  GoldGuardBacktest:{run(data){calls.push(data);return {valid:true,totalTrades:1,trades:[],openTrade:null};}},
  GoldGuardPerformanceReport:{create(){return {valid:true,status:"GROSS_ONLY_COMMISSION_NOT_CONVERTED"};}}
},module:{exports:{}}};
vm.runInNewContext(source,context,{filename:"out-of-sample.js"});
const api=context.module.exports;
function candle(ms,spread=20) {
  const d=new Date(ms), p=n=>String(n).padStart(2,"0");
  return {Timestamp:d.getUTCFullYear()+"."+p(d.getUTCMonth()+1)+"."+p(d.getUTCDate())+" "+p(d.getUTCHours())+":"+p(d.getUTCMinutes())+":"+p(d.getUTCSeconds()),Spread:spread};
}
const start=Date.UTC(2026,0,1), h1=[],m15=[],m5=[];
for(let i=0;i<144;i++) h1.push(candle(start+i*3600000));
for(let i=0;i<576;i++) m15.push(candle(start+i*900000));
for(let i=0;i<1728;i++) m5.push(candle(start+i*300000));
const data={symbol:"XAUUSD",h1,m15,m5,newsBlocked:false,executionCosts:{pointSize:0.01}};
const windows=[{id:"OOS-1",start:"2026-01-01",end:"2026-01-04"},{id:"OOS-2",start:"2026-01-04",end:"2026-01-07"}];
const result=api.run(data,windows);
assert.equal(result.valid,true);
assert.equal(result.folds.length,2);
assert.equal(result.combinedMetrics,null);
assert.equal(calls.length,2);
assert.equal(calls[0].h1.length,72);
assert.equal(calls[1].h1.length,72);
assert.equal(calls[0].h1[0].Timestamp,"2026.01.01 00:00:00");
assert.equal(calls[1].h1[0].Timestamp,"2026.01.04 00:00:00");
assert.equal(calls[0].h1.at(-1).Timestamp, "2026.01.03 23:00:00");
assert.equal(calls[1].h1.at(-1).Timestamp, "2026.01.06 23:00:00");
assert.ok(calls[0].h1.every(c => c.Timestamp < "2026.01.04 00:00:00"));
assert.ok(calls[1].h1.every(c => c.Timestamp >= "2026.01.04 00:00:00" && c.Timestamp < "2026.01.07 00:00:00"));
const overlap=api.run(data,[{start:"2026-01-01",end:"2026-01-04"},{start:"2026-01-03",end:"2026-01-05"}]);
assert.equal(overlap.valid,false);
assert.match(overlap.reason,/overlap|chronological/i);
const missing={...data,m5:data.m5.map((c,i)=>i===0?{...c,Spread:null}:c)};
const badSpread=api.run(missing,windows);
assert.equal(badSpread.valid,false);
assert.match(badSpread.reason,/spread/i);
const short=api.run(data,[{start:"2026-01-01",end:"2026-01-02"},{start:"2026-01-02",end:"2026-01-03"}]);
assert.equal(short.valid,false);
assert.match(short.reason,/insufficient candles/i);
console.log("PASS: Separate chronological folds are independently backtested");
console.log("PASS: Fold inputs contain only their own date-window candles");
console.log("PASS: Overlapping windows are rejected");
console.log("PASS: Missing M5 spread is rejected");
console.log("PASS: Insufficient fold warm-up is rejected");
console.log("PASSED: 5");
console.log("FAILED: 0");