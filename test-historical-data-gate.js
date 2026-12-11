"use strict";
const assert=require("node:assert/strict");
global.window=global;
require("./data-adapter.js");
require("./historical-data-validator-v2.0.js");
require("./instrument-spec.js");
const gate=require("./historical-data-gate.js");
let passed=0;
function test(name,fn){fn();passed++;console.log("PASS: "+name);}
const spec={broker:"ExampleBroker",account:"Demo",symbol:"XAUUSD",quoteCurrency:"USD",accountCurrency:"USD",tickValueCurrency:"USD",pointSize:.01,tickSize:.01,tickValuePerLotAccountCurrency:1,contractSize:100,volumeMin:.01,volumeMax:100,volumeStep:.01,digits:2,source:"Documented fixture",verifiedAt:"2026-01-01T00:00:00Z"};
const manifest={provider:"ExampleData",sourceFeed:"XAUUSD historical export",symbol:"XAUUSD",sourceUrl:"https://example.com/data.csv",documentationUrl:"https://example.com/docs",sourceTimezone:"UTC",normalizedTimezone:"UTC",timezoneConversionVerified:true,timestampSemantics:"CANDLE_OPEN",timestampConversionMethod:"Provider-documented UTC timestamps; no offset conversion",priceBasis:"BID",spreadUnit:"POINTS",spreadPointSize:.01,rawDataSha256:"a".repeat(64),rawDataSha256Actual:"a".repeat(64),retrievedAt:"2026-12-10T00:00:00Z"};
const start=Date.UTC(2026,0,5,0,0,0);
function rows(tf,count,spread=true){const step={H1:3600000,M15:900000,M5:300000}[tf];return Array.from({length:count},(_,i)=>{const d=new Date(start+i*step);return{Timestamp:d.getUTCFullYear()+"."+String(d.getUTCMonth()+1).padStart(2,"0")+"."+String(d.getUTCDate()).padStart(2,"0")+" "+String(d.getUTCHours()).padStart(2,"0")+":"+String(d.getUTCMinutes()).padStart(2,"0")+":"+String(d.getUTCSeconds()).padStart(2,"0"),Open:4000,High:4002,Low:3998,Close:4001,TickVolume:100,...(spread?{Spread:20}:{})};});}
function data(){return{H1:rows("H1",12,false),M15:rows("M15",48,false),M5:rows("M5",144,true)};}
test("accepts explicit, aligned UTC Bid datasets with documented point spread",()=>{const r=gate.validate(manifest,data(),spec);assert.equal(r.valid,true,r.reason);assert.equal(r.status,"PASS");assert.equal(r.replayEnabled,false);});
test("rejects absent source manifest",()=>{assert.equal(gate.validate(null,data(),spec).valid,false);});

test("rejects missing actual raw-byte fingerprint evidence",()=>{const m={...manifest};delete m.rawDataSha256Actual;assert.match(gate.validate(m,data(),spec).reason,/Actual raw dataset SHA-256/);});
test("rejects raw dataset fingerprint mismatch",()=>{const m={...manifest,rawDataSha256Actual:"b".repeat(64)};assert.match(gate.validate(m,data(),spec).reason,/verification failed/);});

test("rejects unverified provider timezone conversion",()=>{const m={...manifest,timezoneConversionVerified:false};assert.match(gate.validate(m,data(),spec).reason,/timezone/);});
test("rejects candle-close timestamp semantics",()=>{const m={...manifest,timestampSemantics:"CANDLE_CLOSE"};assert.match(gate.validate(m,data(),spec).reason,/candle-open/);});
test("rejects non-Bid price basis",()=>{const m={...manifest,priceBasis:"MID"};assert.match(gate.validate(m,data(),spec).reason,/Bid/);});
test("rejects unknown or mismatched spread point size",()=>{const m={...manifest,spreadPointSize:.1};assert.match(gate.validate(m,data(),spec).reason,/point-size/);});
test("rejects missing M5 historical spread",()=>{const d=data();d.M5=rows("M5",144,false);assert.match(gate.validate(manifest,d,spec).reason,/M5 historical spread/);});
test("rejects non-chronological candles",()=>{const d=data();[d.M5[4],d.M5[5]]=[d.M5[5],d.M5[4]];assert.match(gate.validate(manifest,d,spec).reason,/chronological/);});
test("rejects timeframe timestamps not aligned to UTC boundaries",()=>{const d=data();d.M15[0].Timestamp="2026.01.05 00:01:00";assert.match(gate.validate(manifest,d,spec).reason,/aligned/);});
test("rejects disjoint timeframe coverage",()=>{const d=data();d.H1=rows("H1",12,false).map(c=>({...c,Timestamp:c.Timestamp.replace("2026.01.05","2026.02.05")}));assert.match(gate.validate(manifest,d,spec).reason,/common time interval/);});
test("rejects symbol mismatch against verified specification",()=>{const m={...manifest,symbol:"EURUSD"};assert.match(gate.validate(m,data(),spec).reason,/symbol/);});
console.log("PASSED: "+passed+"; FAILED: 0; TOTAL: "+passed);
