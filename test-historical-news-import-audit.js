"use strict";
const assert=require("node:assert/strict");
const {audit,sha256}=require("./historical-news-import-audit.js");
const page0={pageIndex:0,requestCursor:null,hasMore:true,nextCursor:"cursor-2",events:[
 {eventId:"te-001",timestamp:"2026-11-05T13:30:00Z",currency:"USD",impact:"HIGH",name:"CPI"}
]};
const page1={pageIndex:1,requestCursor:"cursor-2",hasMore:false,nextCursor:null,events:[
 {eventId:"te-002",timestamp:"2026-11-06T13:30:00Z",currency:"USD",impact:"MEDIUM",name:"Claims"}
]};
const raw=[JSON.stringify(page0),JSON.stringify(page1)];
const manifest={
 provider:"TEST FIXTURE ONLY",datasetId:"synthetic-import-audit",sourceUrl:"https://example.invalid/calendar",
 retrievedAt:"2026-12-01T00:00:00Z",coverageStart:"2026-11-01T00:00:00Z",coverageEnd:"2026-12-01T00:00:00Z",
 requestRanges:[{start:"2026-11-01T00:00:00Z",end:"2026-12-01T00:00:00Z"}],
 pages:raw.map((rawText,i)=>({pageIndex:i,sha256:sha256(rawText),eventCount:JSON.parse(rawText).events.length}))
};
const input={manifest,pages:raw.map((rawText,pageIndex)=>({rawText,pageIndex}))};
const good=audit(input);
assert.equal(good.valid,true,good.reason);
assert.equal(good.eventCount,2);
assert.equal(good.pageCount,2);
assert.equal(good.events[0].eventId,"te-001");
assert.equal(good.auditLimitations.length,3);
const tampered={...input,pages:[{...input.pages[0],rawText:input.pages[0].rawText+" "},input.pages[1]]};
assert.equal(audit(tampered).valid,false,"tampered raw bytes must fail hash check");
const brokenCursor={...input,pages:[input.pages[0],{...input.pages[1],rawText:JSON.stringify({...page1,requestCursor:"wrong"})}]};
brokenCursor.manifest={...manifest,pages:brokenCursor.pages.map((p,i)=>({pageIndex:i,sha256:sha256(p.rawText),eventCount:JSON.parse(p.rawText).events.length}))};
assert.match(audit(brokenCursor).reason,/cursor chain/);
const incomplete={...input,manifest:{...manifest,pages:[{...manifest.pages[0]}]}};
assert.equal(audit(incomplete).valid,false,"missing raw page must fail");
const duplicatePage={...page1,events:[{...page0.events[0]}]};
const duplicateRaw=[JSON.stringify(page0),JSON.stringify(duplicatePage)];
const duplicate={manifest:{...manifest,pages:duplicateRaw.map((rawText,i)=>({pageIndex:i,sha256:sha256(rawText),eventCount:JSON.parse(rawText).events.length}))},pages:duplicateRaw.map((rawText,pageIndex)=>({rawText,pageIndex}))};
assert.match(audit(duplicate).reason,/Duplicate provider eventId/);
const unfinished={...page1,hasMore:true,nextCursor:"cursor-3"};
const unfinishedRaw=[raw[0],JSON.stringify(unfinished)];
const unfinishedInput={manifest:{...manifest,pages:unfinishedRaw.map((rawText,i)=>({pageIndex:i,sha256:sha256(rawText),eventCount:JSON.parse(rawText).events.length}))},pages:unfinishedRaw.map((rawText,pageIndex)=>({rawText,pageIndex}))};
assert.match(audit(unfinishedInput).reason,/Pagination is incomplete/);
console.log("Historical news import audit tests passed: hashes, page ordering, cursor chain, event IDs, UTC coverage, duplicate detection, and incomplete pagination.");
