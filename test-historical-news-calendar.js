"use strict";
const assert=require("node:assert/strict");
const calendar=require("./historical-news-calendar.js");
const base={
 coverageStatus:"COMPLETE",coverageStart:"2026-01-01T00:00:00Z",coverageEnd:"2027-01-01T00:00:00Z",eventsCoverageVerified:true,
 provenance:{provider:"TEST FIXTURE ONLY",datasetId:"synthetic-news-2026",sourceUrl:"https://example.invalid/calendar.csv",retrievedAt:"2026-12-01T00:00:00Z"},
 events:[
  {timestamp:"2026-11-05T13:30:00Z",currency:"USD",impact:"HIGH",name:"Synthetic CPI event"},
  {timestamp:"2026-11-06T13:30:00Z",currency:"USD",impact:"MEDIUM",name:"Synthetic medium event"},
  {timestamp:"2026-11-07T13:30:00Z",currency:"EUR",impact:"HIGH",name:"Synthetic EUR high event"}
 ]
};
const missing=calendar.create({...base,coverageStatus:"PARTIAL"});
assert.equal(missing.valid,false);
assert.match(missing.reason,/not declared COMPLETE/);
const noProvenance=calendar.create({...base,provenance:undefined});
assert.equal(noProvenance.valid,false);
const c=calendar.create(base);
assert.equal(c.valid,true,c.reason);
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
assert.equal(startBoundary.verified,false,"full pre-event blackout must fit inside coverage");
const safeAfterStart=c.statusAt(Date.parse("2026-01-01T00:30:00Z"));
assert.equal(safeAfterStart.verified,true,"decision is safe once full pre-event window is covered");
const endBoundary=c.statusAt(Date.parse("2026-12-31T23:30:00Z"));
assert.equal(endBoundary.verified,false,"full post-event blackout must fit inside coverage");
const safeBeforeEnd=c.statusAt(Date.parse("2026-12-31T23:29:59Z"));
assert.equal(safeBeforeEnd.verified,true,"decision is safe while full post-event window is covered");
assert.equal(calendar.create({...base,events:[...base.events].reverse()}).valid,false);
assert.equal(calendar.create({...base,events:[{...base.events[0],timestamp:"2026-11-05 13:30:00"}]}).valid,false);
assert.equal(calendar.create({...base,events:[{...base.events[0],impact:"CRITICAL"}]}).valid,false);
assert.equal(calendar.create({...base,events:[base.events[0],base.events[0]]}).valid,false);
console.log("Historical news calendar adapter tests passed: provenance, coverage, UTC timestamps, high-impact USD blackout, non-USD/medium filtering, and fail-closed boundaries and blackout-window coverage margins.");
