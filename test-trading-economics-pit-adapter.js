"use strict";
const assert=require("node:assert/strict");
const {normalize}=require("./trading-economics-pit-adapter.js");
const events=[
 {CalendarId:"101",Date:"2026-11-05T13:30:00",Country:"United States",Event:"Consumer Price Index",Category:"Inflation Rate",Importance:3,DateSpan:"0"},
 {CalendarId:"102",Date:"2026-11-06T13:30:00",Country:"United States",Event:"Employment Change",Importance:2,DateSpan:"0"}
];
const sourceUrl="https://api.tradingeconomics.com/calendar/country/united%20states/indicator/cpi/2026-11-01/2026-12-01";
const base={events,providerTimestampContract:"UTC_PER_TRADING_ECONOMICS_SCHEMA",datasetId:"synthetic-fixture",sourceUrl,retrievedAt:"2026-12-09T00:00:00Z"};
assert.match(normalize({events}).reason,/explicitly acknowledge/);
const good=normalize(base);
assert.equal(good.valid,true,good.reason);
assert.equal(good.rawEventCount,2);
assert.equal(good.highImpactUsdEvents.length,1);
assert.equal(good.highImpactUsdEvents[0].timestamp,"2026-11-05T13:30:00.000Z");
assert.equal(good.highImpactUsdEvents[0].impact,"HIGH");
assert.equal(normalize({...base,sourceUrl:"https://evil.example/calendar/country/united%20states/indicator/cpi/2026-11-01/2026-12-01"}).valid,false);
assert.equal(normalize({...base,sourceUrl:sourceUrl+"?c=SECRET"}).valid,false);
assert.equal(normalize({...base,sourceUrl:"https://api.tradingeconomics.com/calendar/country/canada/indicator/cpi/2026-11-01/2026-12-01"}).valid,false);
assert.equal(normalize({...base,sourceUrl:"https://api.tradingeconomics.com/calendar/country/united%20states/indicator/cpi/not-a-date/2026-12-01"}).valid,false);
assert.equal(normalize({...base,events:[{...events[0],DateSpan:"1"}]}).valid,false);
assert.match(normalize({...base,events:[{...events[0],Importance:4}]}).reason,/Importance/);
assert.match(normalize({...base,events:[{...events[0],Country:"Canada"}]}).reason,/United States/);
assert.match(normalize({...base,events:[events[0],events[0]]}).reason,/Duplicate CalendarId/);
assert.match(normalize({...base,events:[{...events[0],Date:"2026-02-30T13:30:00"}]}).reason,/Invalid PIT Date/);
assert.match(normalize({...base,events:[{...events[0],Date:"2026-11-05T13:30:00Z"}]}).reason,/timezone-naive/);
console.log("Trading Economics PIT adapter tests passed: explicit UTC contract, official credential-free PIT endpoint shape, high-impact mapping, DateSpan, date validity, country, importance and duplicate IDs.");
