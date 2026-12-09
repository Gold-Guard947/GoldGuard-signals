"use strict";
const assert=require("node:assert/strict");
const {normalize}=require("./trading-economics-pit-adapter.js");
const events=[
 {CalendarId:"101",Date:"2026-11-05T13:30:00",Country:"United States",Event:"Consumer Price Index",Category:"Inflation Rate",Importance:3,DateSpan:"0"},
 {CalendarId:"102",Date:"2026-11-06T13:30:00",Country:"United States",Event:"Employment Change",Importance:2,DateSpan:"0"}
];
assert.match(normalize({events}).reason,/timezone is not explicitly confirmed/);
const good=normalize({events,providerTimestampContract:"UTC_PER_TRADING_ECONOMICS_SCHEMA",datasetId:"synthetic",sourceUrl:"https://api.tradingeconomics.com/calendar/country/united%20states/indicator/cpi/2026-11-01/2026-12-01",retrievedAt:"2026-12-09T00:00:00Z"});
assert.equal(good.valid,true,good.reason);
assert.equal(good.rawEventCount,2);
assert.equal(good.highImpactUsdEvents.length,1);
assert.equal(good.highImpactUsdEvents[0].timestamp,"2026-11-05T13:30:00.000Z");
assert.equal(good.highImpactUsdEvents[0].impact,"HIGH");
assert.equal(normalize({events:[{...events[0],DateSpan:"1"}],providerTimestampContract:"UTC_PER_TRADING_ECONOMICS_SCHEMA",datasetId:"synthetic",sourceUrl:"https://api.tradingeconomics.com/calendar",retrievedAt:"2026-12-09T00:00:00Z"}).valid,false);
assert.match(normalize({events:[{...events[0],Importance:4}],providerTimestampContract:"UTC_PER_TRADING_ECONOMICS_SCHEMA",datasetId:"synthetic",sourceUrl:"https://api.tradingeconomics.com/calendar",retrievedAt:"2026-12-09T00:00:00Z"}).reason,/Importance/);
assert.match(normalize({events:[{...events[0],Country:"Canada"}],providerTimestampContract:"UTC_PER_TRADING_ECONOMICS_SCHEMA",datasetId:"synthetic",sourceUrl:"https://api.tradingeconomics.com/calendar",retrievedAt:"2026-12-09T00:00:00Z"}).reason,/United States/);
assert.match(normalize({events:[events[0],events[0]],providerTimestampContract:"UTC_PER_TRADING_ECONOMICS_SCHEMA",datasetId:"synthetic",sourceUrl:"https://api.tradingeconomics.com/calendar",retrievedAt:"2026-12-09T00:00:00Z"}).reason,/Duplicate CalendarId/);
assert.match(normalize({events:[{...events[0],Date:"2026-11-05T13:30:00Z"}],providerTimestampContract:"UTC_PER_TRADING_ECONOMICS_SCHEMA",datasetId:"synthetic",sourceUrl:"https://api.tradingeconomics.com/calendar",retrievedAt:"2026-12-09T00:00:00Z"}).reason,/timezone-naive/);
console.log("Trading Economics PIT adapter tests passed: timezone fail-closed, explicit contract, high-impact mapping, DateSpan, importance, country and duplicate IDs.");
