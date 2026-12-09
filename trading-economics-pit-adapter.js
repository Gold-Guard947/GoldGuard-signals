"use strict";

/*
 * Trading Economics PIT response normalizer V1.0.
 * Does not make network calls or hold credentials.
 * The PIT sample serializes timestamps without a suffix; the provider's calendar
 * schema documents Date as UTC. Require the caller to acknowledge that documented
 * contract explicitly. Estimated-time events are rejected for blackout use.
 */
function fail(reason){return {valid:false,reason,mode:"HISTORICAL RESEARCH ONLY"};}
function normalize(input){
 if(!input||typeof input!=="object")return fail("Normalizer input is required.");
 if(input.providerTimestampContract!=="UTC_PER_TRADING_ECONOMICS_SCHEMA")return fail("Caller must explicitly acknowledge Trading Economics calendar schema Date=UTC; no implicit timezone inference is allowed.");
 if(typeof input.datasetId!=="string"||!input.datasetId.trim()||typeof input.sourceUrl!=="string"||!/^https:\/\//.test(input.sourceUrl)||typeof input.retrievedAt!=="string"||!/^\\d{4}-\\d{2}-\\d{2}T.*Z$/.test(input.retrievedAt))return fail("Dataset ID, HTTPS source URL and UTC retrieval timestamp are required.");\n if(!Array.isArray(input.events))return fail("PIT response must be a JSON event array.");
 const out=[],ids=new Set();
 for(let i=0;i<input.events.length;i++){
  const e=input.events[i];
  if(!e||typeof e!=="object")return fail("Invalid event row at index "+i+".");
  const id=String(e.CalendarId??"").trim();
  if(!id)return fail("CalendarId is required at index "+i+".");
  if(ids.has(id))return fail("Duplicate CalendarId "+id+".");
  if(typeof e.Date!=="string"||!/^[0-9]{4}-[0-9]{2}-[0-9]{2}T[0-9]{2}:[0-9]{2}:[0-9]{2}(?:\\.[0-9]{1,3})?$/.test(e.Date))return fail("Date must match the documented timezone-naive PIT timestamp format at index "+i+".");
  if(e.DateSpan!=="0"&&e.DateSpan!==0)return fail("Estimated or imprecise DateSpan cannot be used for a verified news blackout at index "+i+".");
  const ms=Date.parse(e.Date+"Z");
  if(!Number.isFinite(ms)||new Date(ms).toISOString().slice(0,19)!==e.Date.slice(0,19))return fail("Invalid PIT Date at index "+i+".");
  if(e.Importance!==1&&e.Importance!==2&&e.Importance!==3)return fail("Importance must be numeric 1, 2 or 3 at index "+i+".");
  const country=String(e.Country||"").trim();
  if(country.toLowerCase()!=="united states")return fail("Only explicitly scoped United States PIT rows are supported in this XAUUSD USD-news adapter.");
  const name=String(e.Event||e.Category||"").trim();
  if(!name)return fail("Event name is required at index "+i+".");
  ids.add(id);
  if(e.Importance===3){
   out.push({eventId:id,timestamp:new Date(ms).toISOString(),currency:"USD",impact:"HIGH",name});
  }
 }
 return {valid:true,provider:"Trading Economics",datasetId:String(input.datasetId||""),sourceUrl:String(input.sourceUrl||""),retrievedAt:String(input.retrievedAt||""),timestampContract:"UTC_PER_TRADING_ECONOMICS_SCHEMA",rawEventCount:input.events.length,highImpactUsdEvents:out,limitations:["The timestamp contract must be confirmed directly with Trading Economics for this PIT endpoint before this normalizer may be used on real data.","This adapter only normalizes the supplied indicator query; it does not prove the expected indicator inventory is exhaustive.","DateSpan values other than 0 are rejected because estimated release times are unsafe for precise blackout boundaries."]};
}
module.exports={normalize};
