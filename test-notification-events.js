"use strict";
const assert=require("node:assert/strict");
const api=require("./notification-events.js");
const now=Date.parse("2026-12-12T12:00:00.000Z");
const signal={
 signalId:"signal-001",symbol:"XAUUSD",direction:"BUY",mode:"DEMO",
 validationState:"APPROVED",entry:4200,stopLoss:4190,takeProfit:4220,
 riskPercent:0.5,rewardRiskRatio:2,sourceVersion:"signal-engine-v1.0",
 expiresAt:"2026-12-12T12:05:00.000Z"
};
const pref={enabled:true,verified:true,consent:true,revoked:false};
let passed=0;
function test(name,fn){fn();passed++;console.log("PASS: "+name);}
const made=api.createSignalEvent(signal,{eventId:"evt-001",now});
test("creates immutable approved DEMO event",()=>{assert.equal(made.valid,true);assert.equal(made.event.mode,"DEMO");assert.equal(Object.isFrozen(made.event),true);});
test("BUY levels must bracket entry",()=>assert.equal(api.createSignalEvent({...signal,stopLoss:4201},{eventId:"evt",now}).valid,false));
test("SELL levels must bracket entry",()=>assert.equal(api.createSignalEvent({...signal,direction:"SELL",stopLoss:4190,takeProfit:4220},{eventId:"evt",now}).valid,false));
test("LIVE mode rejected",()=>assert.equal(api.createSignalEvent({...signal,mode:"LIVE"},{eventId:"evt",now}).valid,false));
test("historical preview cannot generate trade alert",()=>assert.equal(api.createSignalEvent({...signal,mode:"HISTORICAL_PREVIEW"},{eventId:"evt",now}).valid,false));
test("WAIT rejected",()=>assert.equal(api.createSignalEvent({...signal,direction:"WAIT"},{eventId:"evt",now}).valid,false));
test("unapproved signal rejected",()=>assert.equal(api.createSignalEvent({...signal,validationState:"PENDING"},{eventId:"evt",now}).valid,false));
test("missing price rejected",()=>assert.equal(api.createSignalEvent({...signal,entry:null},{eventId:"evt",now}).valid,false));
test("risk above 0.5 percent rejected",()=>assert.equal(api.createSignalEvent({...signal,riskPercent:0.51},{eventId:"evt",now}).valid,false));
test("expired event rejected",()=>assert.equal(api.createSignalEvent({...signal,expiresAt:"2026-12-12T11:59:00.000Z"},{eventId:"evt",now}).valid,false));
test("non-canonical timestamp rejected",()=>assert.equal(api.createSignalEvent({...signal,expiresAt:"2026-12-12T12:05:00Z"},{eventId:"evt",now}).valid,false));
test("valid SMS dispatch permitted as pending only",()=>{const r=api.dispatchDecision(made.event,"SMS",pref,"recipient-1",now);assert.equal(r.allowed,true);assert.equal(r.status,"PENDING");});
test("valid Telegram dispatch permitted as pending only",()=>assert.equal(api.dispatchDecision(made.event,"TELEGRAM",pref,"recipient-1",now).allowed,true));
test("valid email dispatch permitted as pending only",()=>assert.equal(api.dispatchDecision(made.event,"EMAIL",pref,"recipient-1",now).allowed,true));
test("missing consent suppressed",()=>assert.equal(api.dispatchDecision(made.event,"SMS",{...pref,consent:false},"recipient-1",now).status,"SUPPRESSED"));
test("unverified destination suppressed",()=>assert.equal(api.dispatchDecision(made.event,"SMS",{...pref,verified:false},"recipient-1",now).allowed,false));
test("revoked consent suppressed",()=>assert.equal(api.dispatchDecision(made.event,"SMS",{...pref,revoked:true},"recipient-1",now).allowed,false));
test("disabled channel suppressed",()=>assert.equal(api.dispatchDecision(made.event,"SMS",{...pref,enabled:false},"recipient-1",now).allowed,false));
test("expired event suppressed",()=>assert.equal(api.dispatchDecision(made.event,"SMS",pref,"recipient-1",Date.parse("2026-12-12T12:06:00.000Z")).status,"EXPIRED"));
test("unknown channel suppressed",()=>assert.equal(api.dispatchDecision(made.event,"WHATSAPP",pref,"recipient-1",now).allowed,false));
test("idempotency key is unique per event channel and recipient",()=>{const a=api.dispatchDecision(made.event,"SMS",pref,"recipient-1",now);const b=api.dispatchDecision(made.event,"SMS",pref,"recipient-2",now);assert.notEqual(a.idempotencyKey,b.idempotencyKey);});
test("different channels have independent idempotency keys",()=>{const a=api.dispatchDecision(made.event,"SMS",pref,"recipient-1",now);const b=api.dispatchDecision(made.event,"EMAIL",pref,"recipient-1",now);assert.notEqual(a.idempotencyKey,b.idempotencyKey);});
console.log("PASSED: "+passed);
console.log("FAILED: 0");
