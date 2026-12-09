"use strict";
const assert=require("node:assert/strict");
const {auditBatch}=require("./historical-news-batch-audit.js");
const {sha256}=require("./historical-news-import-audit.js");
const provider="TEST FIXTURE ONLY",datasetId="synthetic-batch",sourceUrl="https://example.invalid/pit";
const retrievedAt="2026-12-09T00:00:00Z",coverageStart="2026-11-01T00:00:00Z",coverageEnd="2026-12-01T00:00:00Z";
function result(country,indicator,eventId,timestamp){
 const page={pageIndex:0,requestCursor:null,hasMore:false,nextCursor:null,events:[{eventId,timestamp,currency:"USD",impact:"HIGH",name:indicator}]};
 const rawText=JSON.stringify(page);
 return {query:{country,indicator},manifest:{provider,datasetId,sourceUrl,retrievedAt,coverageStart,coverageEnd,requestRanges:[{start:coverageStart,end:coverageEnd}],pages:[{pageIndex:0,sha256:sha256(rawText),eventCount:1}]},pages:[{pageIndex:0,rawText}]};
}
const expectedQueries=[{country:"united states",indicator:"CPI"},{country:"united states",indicator:"Federal Funds Rate"}];
const queryResults=[result("united states","CPI","te-cpi","2026-11-05T13:30:00Z"),result("united states","Federal Funds Rate","te-fed","2026-11-06T19:00:00Z")];
const manifest={provider,datasetId,sourceUrl,retrievedAt,coverageStart,coverageEnd,expectedQueries};
const good=auditBatch({manifest,queryResults});
assert.equal(good.valid,true,good.reason);
assert.equal(good.queryCount,2);
assert.equal(good.eventCount,2);
assert.equal(good.events[0].eventId,"te-cpi");
assert.equal(auditBatch({manifest,queryResults:[queryResults[0]]}).valid,false,"missing expected query must fail");
assert.equal(auditBatch({manifest,queryResults:[...queryResults,queryResults[0]]}).valid,false,"duplicate result must fail");
const altered={...queryResults[1],query:{country:"united states",indicator:"GDP"}};
assert.match(auditBatch({manifest,queryResults:[queryResults[0],altered]}).reason,/Unexpected provider query/);
const badChild={...queryResults[1],manifest:{...queryResults[1].manifest,pages:[{...queryResults[1].manifest.pages[0],sha256:"0".repeat(64)}]}};
assert.match(auditBatch({manifest,queryResults:[queryResults[0],badChild]}).reason,/failed import audit/);
const duplicateEvent=result("united states","Federal Funds Rate","te-cpi","2026-11-06T19:00:00Z");
assert.match(auditBatch({manifest,queryResults:[queryResults[0],duplicateEvent]}).reason,/Duplicate provider eventId across queries/);
console.log("Historical news batch audit tests passed: expected query inventory, missing/duplicate/unexpected query detection, child-page integrity and cross-query event ID uniqueness.");

// CI trigger: multi-query audit contract test suite.
