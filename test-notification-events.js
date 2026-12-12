"use strict";
const assert = require("node:assert/strict");
const api = require("./notification-event.js");
const now = new Date("2026-12-12T12:00:00.000Z");
const event = {
  eventId:"evt-001", eventType:"SIGNAL_READY", signalId:"sig-001",
  symbol:"XAUUSD", direction:"BUY", mode:"DEMO",
  createdAt:"2026-12-12T11:59:00.000Z", expiresAt:"2026-12-12T12:05:00.000Z",
  entry:4200, stopLoss:4190, takeProfit:4220, riskPercent:0.5,
  rewardRiskRatio:2, sourceVersion:"signal-engine-v1.0", validationState:"APPROVED"
};
const preference = {
  channel:"SMS", recipientId:"recipient-1", destination:"+27821234567",
  enabled:true, verified:true, optedIn:true, revokedAt:null
};
let passed=0;
function test(name,fn){fn();passed++;console.log("PASS: "+name);}
test("valid DEMO event accepted",()=>assert.equal(api.validateNotificationEvent(event,now).valid,true));
test("LIVE mode rejected",()=>assert.equal(api.validateNotificationEvent({...event,mode:"LIVE"},now).valid,false));
test("historical preview trade alert rejected",()=>assert.equal(api.validateNotificationEvent({...event,mode:"HISTORICAL_PREVIEW"},now).valid,false));
test("unapproved signal rejected",()=>assert.equal(api.validateNotificationEvent({...event,validationState:"PENDING"},now).valid,false));
test("WAIT direction rejected",()=>assert.equal(api.validateNotificationEvent({...event,direction:"WAIT"},now).valid,false));
test("invalid BUY stop loss rejected",()=>assert.equal(api.validateNotificationEvent({...event,stopLoss:4201},now).valid,false));
test("invalid SELL levels rejected",()=>assert.equal(api.validateNotificationEvent({...event,direction:"SELL"},now).valid,false));
test("missing prices rejected",()=>assert.equal(api.validateNotificationEvent({...event,takeProfit:null},now).valid,false));
test("risk above 0.5 percent rejected",()=>assert.equal(api.validateNotificationEvent({...event,riskPercent:0.51},now).valid,false));
test("expired event rejected",()=>assert.equal(api.validateNotificationEvent({...event,expiresAt:"2026-12-12T11:59:00.000Z"},now).valid,false));
test("non-canonical timestamp rejected",()=>assert.equal(api.validateNotificationEvent({...event,expiresAt:"2026-12-12T12:05:00Z"},now).valid,false));
test("future creation time beyond tolerance rejected",()=>assert.equal(api.validateNotificationEvent({...event,createdAt:"2026-12-12T12:02:00.000Z"},now).valid,false));
test("reward risk must match actual price levels",()=>assert.equal(api.validateNotificationEvent({...event,rewardRiskRatio:3},now).valid,false));
test("valid SMS consent accepted",()=>assert.equal(api.resolveChannelConsent("SMS",preference,now).valid,true));
test("invalid SMS E.164 rejected",()=>assert.equal(api.resolveChannelConsent("SMS",{...preference,destination:"0821234567"},now).valid,false));
test("unverified recipient rejected",()=>assert.equal(api.resolveChannelConsent("SMS",{...preference,verified:false},now).valid,false));
test("missing opt-in rejected",()=>assert.equal(api.resolveChannelConsent("SMS",{...preference,optedIn:false},now).valid,false));
test("revoked consent rejected",()=>assert.equal(api.resolveChannelConsent("SMS",{...preference,revokedAt:"2026-12-12T11:00:00.000Z"},now).valid,false));
test("disabled channel rejected",()=>assert.equal(api.resolveChannelConsent("SMS",{...preference,enabled:false},now).valid,false));
test("email format checked",()=>assert.equal(api.resolveChannelConsent("EMAIL",{...preference,channel:"EMAIL",destination:"bad-email"},now).valid,false));
test("telegram chat binding required",()=>assert.equal(api.resolveChannelConsent("TELEGRAM",{...preference,channel:"TELEGRAM",chatBinding:""},now).valid,false));
test("valid delivery job prepared as PENDING",()=>{const r=api.createDeliveryJob(event,"SMS",preference,now);assert.equal(r.valid,true);assert.equal(r.value.state,"PENDING");assert.equal(r.value.attempts,0);});
test("idempotency key includes event channel recipient",()=>{const r=api.createDeliveryJob(event,"SMS",preference,now);assert.equal(r.value.idempotencyKey,"evt-001:SMS:recipient-1");});
test("duplicate outbox enqueue suppressed",()=>{const q=new api.NotificationOutbox();const job=api.createDeliveryJob(event,"SMS",preference,now).value;assert.equal(q.enqueue(job).valid,true);assert.equal(q.enqueue(job).reason,"Duplicate suppressed.");assert.equal(q.list().length,1);});
test("outbox rejects malformed jobs",()=>assert.equal(new api.NotificationOutbox().enqueue({}).valid,false));
test("quiet hours fail closed until timezone is known",()=>assert.equal(api.resolveChannelConsent("SMS",{...preference,quietHours:{start:"22:00",end:"07:00"}},now).valid,false));
console.log("PASSED: "+passed);
console.log("FAILED: 0");
