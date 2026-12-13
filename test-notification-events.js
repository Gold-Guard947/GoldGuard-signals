"use strict";
const assert=require("node:assert/strict");
const api=require("./notification-event.js");
const base=Date.parse("2026-12-12T12:00:00.000Z");
const now=new Date(base);
const event={
 eventId:"evt-001",eventType:"SIGNAL_READY",signalId:"sig-001",
 symbol:"XAUUSD",direction:"BUY",mode:"DEMO",
 createdAt:"2026-12-12T11:59:00.000Z",expiresAt:"2026-12-12T12:05:00.000Z",
 entry:4200,stopLoss:4190,takeProfit:4220,riskPercent:0.5,
 rewardRiskRatio:2,sourceVersion:"signal-engine-v1.0",validationState:"APPROVED"
};
const preference={channel:"SMS",recipientId:"recipient-1",destination:"+27821234567",enabled:true,verified:true,optedIn:true,revokedAt:null};
const made=api.createDeliveryJob(event,"SMS",preference,now);
assert.equal(made.valid,true);
const job=made.value;
const key=job.idempotencyKey;
function record(q,outcome,at=now) {
 const current=q.get(key);
 return q.recordProviderResult(key,outcome,at,current && current.leaseToken);
}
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
test("delivery job starts PENDING with zero attempts",()=>{assert.equal(job.state,"PENDING");assert.equal(job.attempts,0);});
test("idempotency key includes event channel recipient",()=>assert.equal(key,"evt-001:SMS:recipient-1"));
test("outbox accepts valid job and suppresses duplicate",()=>{const q=new api.NotificationOutbox();assert.equal(q.enqueue(job).valid,true);assert.equal(q.enqueue(job).reason,"Duplicate suppressed.");assert.equal(q.list().length,1);});
test("outbox rejects malformed job",()=>assert.equal(new api.NotificationOutbox().enqueue({}).valid,false));
test("claim transitions PENDING to DISPATCHING",()=>{const q=new api.NotificationOutbox();q.enqueue(job);const r=q.claim(key,now);assert.equal(r.valid,true);assert.equal(r.value.state,"DISPATCHING");});
test("second concurrent claim is rejected",()=>{const q=new api.NotificationOutbox();q.enqueue(job);q.claim(key,now);assert.equal(q.claim(key,now).valid,false);});
test("worker claim records bounded lease metadata",()=>{const q=new api.NotificationOutbox();q.enqueue(job);const r=q.claim(key,now,"worker-A",5000);assert.equal(r.value.leaseOwner,"worker-A");assert.equal(r.value.leaseUntil,new Date(base+5000).toISOString());assert.equal(r.value.leaseVersion,1);assert.ok(r.value.leaseToken);});
test("expired worker lease can be reclaimed with a new fencing token",()=>{const q=new api.NotificationOutbox();q.enqueue(job);const first=q.claim(key,now,"worker-A",1000).value;const second=q.claim(key,new Date(base+1000),"worker-B",1000);assert.equal(second.valid,true);assert.equal(second.value.leaseVersion,2);assert.notEqual(second.value.leaseToken,first.leaseToken);assert.equal(second.value.leaseOwner,"worker-B");});
test("stale worker cannot record a provider result after lease reclaim",()=>{const q=new api.NotificationOutbox();q.enqueue(job);const first=q.claim(key,now,"worker-A",1000).value;const second=q.claim(key,new Date(base+1000),"worker-B",1000).value;assert.equal(q.recordProviderResult(key,{type:"ACCEPTED",providerMessageId:"stale"},new Date(base+1000),first.leaseToken).valid,false);assert.equal(q.recordProviderResult(key,{type:"ACCEPTED",providerMessageId:"fresh"},new Date(base+1000),second.leaseToken).valid,true);});
test("worker lease expiry blocks late provider result",()=>{const q=new api.NotificationOutbox();q.enqueue(job);const claim=q.claim(key,now,"worker-A",1000).value;assert.equal(q.recordProviderResult(key,{type:"ACCEPTED",providerMessageId:"late"},new Date(base+1000),claim.leaseToken).valid,false);});
test("invalid worker lease duration rejected",()=>{const q=new api.NotificationOutbox();q.enqueue(job);assert.equal(q.claim(key,now,"worker-A",100).valid,false);});

test("transient failure schedules bounded retry",()=>{const q=new api.NotificationOutbox({baseRetryMs:1000,maxRetryMs:4000});q.enqueue(job);q.claim(key,now);const r=record(q,{type:"TRANSIENT_FAILURE",error:"temporary"},now);assert.equal(r.value.state,"RETRY_WAIT");assert.equal(r.value.attempts,1);assert.equal(Date.parse(r.value.nextAttemptAt),base+1000);});
test("retry cannot be claimed before backoff elapses",()=>{const q=new api.NotificationOutbox({baseRetryMs:1000});q.enqueue(job);q.claim(key,now);record(q,{type:"TRANSIENT_FAILURE"},now);assert.equal(q.claim(key,new Date(base+999)).valid,false);});
test("retry can be claimed after backoff elapses",()=>{const q=new api.NotificationOutbox({baseRetryMs:1000});q.enqueue(job);q.claim(key,now);record(q,{type:"TRANSIENT_FAILURE"},now);assert.equal(q.claim(key,new Date(base+1000)).valid,true);});
test("retry delay grows exponentially and is capped",()=>{const q=new api.NotificationOutbox({baseRetryMs:1000,maxRetryMs:2500,maxAttempts:5});q.enqueue(job);q.claim(key,now);let r=record(q,{type:"TRANSIENT_FAILURE"},now);assert.equal(Date.parse(r.value.nextAttemptAt),base+1000);q.claim(key,new Date(base+1000));r=record(q,{type:"TRANSIENT_FAILURE"},new Date(base+1000));assert.equal(Date.parse(r.value.nextAttemptAt),base+3000);q.claim(key,new Date(base+3000));r=record(q,{type:"TRANSIENT_FAILURE"},new Date(base+3000));assert.equal(Date.parse(r.value.nextAttemptAt),base+5500);});
test("permanent provider failure becomes FAILED without retry",()=>{const q=new api.NotificationOutbox();q.enqueue(job);q.claim(key,now);const r=record(q,{type:"PERMANENT_FAILURE",error:"invalid destination"},now);assert.equal(r.value.state,"FAILED");assert.equal(r.value.attempts,1);});
test("retry budget exhaustion becomes FAILED",()=>{const q=new api.NotificationOutbox({maxAttempts:2,baseRetryMs:1000});q.enqueue(job);q.claim(key,now);record(q,{type:"TRANSIENT_FAILURE"},now);q.claim(key,new Date(base+1000));const r=record(q,{type:"TRANSIENT_FAILURE"},new Date(base+1000));assert.equal(r.value.state,"FAILED");assert.equal(r.value.attempts,2);});
test("provider acceptance becomes SENT only with message ID",()=>{const q=new api.NotificationOutbox();q.enqueue(job);q.claim(key,now);assert.equal(record(q,{type:"ACCEPTED"},now).valid,false);const r=record(q,{type:"ACCEPTED",providerMessageId:"provider-123"},now);assert.equal(r.value.state,"SENT");});
test("only authenticated matching receipt becomes DELIVERED",()=>{const q=new api.NotificationOutbox();q.enqueue(job);q.claim(key,now);record(q,{type:"ACCEPTED",providerMessageId:"provider-123"},now);assert.equal(q.recordDeliveryReceipt(key,{providerMessageId:"wrong",status:"DELIVERED",authenticated:true},now).valid,false);assert.equal(q.recordDeliveryReceipt(key,{providerMessageId:"provider-123",status:"DELIVERED",authenticated:false},now).valid,false);assert.equal(q.recordDeliveryReceipt(key,{providerMessageId:"provider-123",status:"DELIVERED",authenticated:true},now).value.state,"DELIVERED");});
test("expired queued job never dispatches",()=>{const q=new api.NotificationOutbox();q.enqueue(job);const r=q.claim(key,new Date(Date.parse(event.expiresAt)));assert.equal(r.valid,false);assert.equal(r.value.state,"EXPIRED");});
test("signal expiry during provider dispatch suppresses completion",()=>{const q=new api.NotificationOutbox();q.enqueue(job);q.claim(key,now);const r=record(q,{type:"ACCEPTED",providerMessageId:"provider-1"},new Date(Date.parse(event.expiresAt)));assert.equal(r.valid,false);assert.equal(r.value.state,"EXPIRED");});
test("explicit consent revocation suppresses queued job",()=>{const q=new api.NotificationOutbox();q.enqueue(job);const r=q.suppress(key,"Consent revoked",now);assert.equal(r.value.state,"SUPPRESSED");});
test("terminal job cannot be claimed again",()=>{const q=new api.NotificationOutbox();q.enqueue(job);q.claim(key,now);record(q,{type:"PERMANENT_FAILURE"},now);assert.equal(q.claim(key,new Date(base+60000)).valid,false);});
test("quiet hours fail closed until timezone is known",()=>assert.equal(api.resolveChannelConsent("SMS",{...preference,quietHours:{start:"22:00",end:"07:00"}},now).valid,false));
test("outbox rejects unsupported delivery channel",()=>{const q=new api.NotificationOutbox();assert.equal(q.enqueue({...job,channel:"PIGEON"}).valid,false);});
test("outbox rejects idempotency key that does not match event channel and recipient",()=>{const q=new api.NotificationOutbox();assert.equal(q.enqueue({...job,idempotencyKey:"evt-other:SMS:recipient-1"}).valid,false);});
test("outbox rejects missing creation timestamp",()=>{const q=new api.NotificationOutbox();const malformed={...job};delete malformed.createdAt;assert.equal(q.enqueue(malformed).valid,false);});
test("outbox accepts a valid Telegram job with matching idempotency identity",()=>{const q=new api.NotificationOutbox();const telegram={...job,channel:"TELEGRAM",idempotencyKey:"evt-001:TELEGRAM:recipient-1"};assert.equal(q.enqueue(telegram).valid,true);});
console.log("PASSED: "+passed);
console.log("FAILED: 0");
