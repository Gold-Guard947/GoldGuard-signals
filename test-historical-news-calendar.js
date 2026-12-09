"use strict";
const assert=require("node:assert/strict");
const calendar=require("./historical-news-calendar.js");
const {audit,sha256}=require("./historical-news-import-audit.js");
const providerEvents=[
 {eventId:"fixture-cpi",timestamp:"2026-11-05T13:30:00Z",currency:"USD",impact:"HIGH",name:"Synthetic CPI event"},
 {eventId:"fixture-medium",timestamp:"2026-11-06T13:30:00Z",currency:"USD",impact:"MEDIUM",name:"Synthetic medium event"},
 {eventId:"fixture-eur",timestamp:"2026-11-07T13:30:00Z",currency:"EUR",impact:"HIGH",name:"Synthetic EUR high event"}
];
const page={pageIndex:0,requestCursor:null,hasMore:false,nextCursor:null,events:providerEvents};
const rawText=JSON.stringify(page);
const provenance={provider:"TEST FIXTURE ONLY",datasetId:"synthetic-news-2026",sourceUrl:"https://example.invalid/calendar.csv",retrievedAt:"2026-12-01T00:00:00Z"};
const coverageStart="2026-01-01T00:00:00Z",coverageEnd="2027-01-01T00:00:00Z";
const manifest={
 ...provenance,coverageStart,coverageEnd,
 requestRanges:[{start:coverageStart,end:coverageEnd}],
 pages:[{pageIndex:0,sha256:sha256(rawText),eventCount:providerEvents.length}]
};
const report=audit({manifest,pages:[{rawText,pageIndex:0}]});
assert.equal(report.valid,true,report.reason);
const base={
 coverageStatus:"COMPLETE",coverageStart,coverageEnd,
 provenance,auditReport:report,minutesBefore:30,minutesAfter:30
};
const missing=calendar.create({...base,coverageStatus:"PARTIAL"});
assert.equal(missing.valid,false);
assert.match(missing.reason,/not declared COMPLETE/);
const noProvenance=calendar.create({...base,provenance:undefined});
assert.equal(noProvenance.valid,false);
const booleanOnly=calendar.create({...base,auditReport:undefined,eventsCoverageVerified:true,events:providerEvents});
assert.equal(booleanOnly.valid,false,"a self-declared boolean must not authorize the calendar");
assert.match(booleanOnly.reason,/import audit report is required/);
const mismatchedAudit=calendar.create({...base,provenance:{...provenance,datasetId:"different-id"}});
assert.equal(mismatchedAudit.valid,false);
assert.match(mismatchedAudit.reason,/does not match/);
const c=calendar.create(base);
assert.equal(c.valid,true,c.reason);
assert.equal(c.eventCount,3);
const during=c.statusAt(Date.parse("2026-11-05T13:15:00Z"));
assert.equal(during.verified,true);
assert.equal(during.blocked,true);
assert.equal(during.events[0].name,"Synthetic CPI event");
const after=c.statusAt(Date.parse("2026-11-05T14:01:00Z"));
assert.equal(after.verified,true);
assert.equal(after.blocked,false);
const medium=c.statusAt(Date.parse("2026-11-06T13:30:00Z"));
assert.equal(medium.blocked,false);
const eur=c.statusAt(Date.parse("2026-11-07T13:30:00Z"));
assert.equal(eur.blocked,false);
const outside=c.statusAt(Date.parse("2027-01-01T00:00:00Z"));
assert.equal(outside.verified,false);
assert.equal(outside.coverage,"incomplete");
const startBoundary=c.statusAt(Date.parse("2026-01-01T00:29:59Z"));
assert.equal(startBoundary.verified,false);
const safeAfterStart=c.statusAt(Date.parse("2026-01-01T00:30:00Z"));
assert.equal(safeAfterStart.verified,true);
const endBoundary=c.statusAt(Date.parse("2026-12-31T23:30:00Z"));
assert.equal(endBoundary.verified,false);
const safeBeforeEnd=c.statusAt(Date.parse("2026-12-31T23:29:59Z"));
assert.equal(safeBeforeEnd.verified,true);
console.log("Historical news calendar adapter tests passed: audited import required, provenance matching, USD high-impact blackout, filters and fail-closed coverage boundaries.");
