"use strict";

/*
 * Trading Economics PIT response normalizer V1.1.
 * No network calls and no credentials. The PIT response example uses a
 * timezone-naive Date string; the provider's calendar schema documents Date
 * as UTC. Caller must explicitly acknowledge that documented UTC contract.
 * This normalizer validates shape and endpoint identity only; it cannot
 * authenticate a response or prove query-inventory completeness.
 */
function fail(reason){return {valid:false,reason,mode:"HISTORICAL RESEARCH ONLY"};}
function validPITSourceUrl(value){
 if(typeof value!=="string")return false;
 try{
  const u=new URL(value);
  if(u.protocol!=="https:"||u.hostname!=="api.tradingeconomics.com"||u.username||u.password||u.search||u.hash)return false;
  const p=u.pathname.split("/").filter(Boolean).map(decodeURIComponent);
  return p.length===7&&p[0]==="calendar"&&p[1]==="country"&&p[2].toLowerCase()==="united states"&&p[3]==="indicator"&&p[4].trim().length>0&&/^\d{4}-\d{2}-\d{2}$/.test(p[5])&&/^\d{4}-\d{2}-\d{2}$/.test(p[6]);
 }catch(_){return false;}
}
function normalize(input){
 if(!input||typeof input!=="object")return fail("Normalizer input is required.");
 if(input.providerTimestampContract!=="UTC_PER_TRADING_ECONOMICS_SCHEMA")return fail("Caller must explicitly acknowledge Trading Economics calendar schema Date=UTC; no implicit timezone inference is allowed.");
 if(typeof input.datasetId!=="string"||!input.datasetId.trim()||!validPITSourceUrl(input.sourceUrl)||typeof input.retrievedAt!=="string"||!/^[0-9]{4}-[0-9]{2}-[0-9]{2}T.*Z$/.test(input.retrievedAt)||!Number.isFinite(Date.parse(input.retrievedAt)))return fail("Dataset ID, credential-free official US PIT HTTPS endpoint URL and UTC retrieval timestamp are required.");
 if(!Array.isArray(input.events))return fail("PIT response must be a JSON event array.");
 const out=[],ids=new Set();
 for(let i=0;i<input.events.length;i++){
  const e=input.events[i];
  if(!e||typeof e!=="object")return fail("Invalid event row at index "+i+".");
  const id=String(e.CalendarId??"").trim();
  if(!id)return fail("CalendarId is required at index "+i+".");
  if(ids.has(id))return fail("Duplicate CalendarId "+id+".");
  if(typeof e.Date!=="string"||!/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d{1,3})?$/.test(e.Date))return fail("Date must match the documented timezone-naive PIT timestamp format at index "+i+".");
  if(e.DateSpan!=="0"&&e.DateSpan!==0)return fail("Estimated or imprecise DateSpan cannot be used for a verified news blackout at index "+i+".");
  const ms=Date.parse(e.Date+"Z");
  if(!Number.isFinite(ms)||new Date(ms).toISOString().slice(0,19)!==e.Date.slice(0,19))return fail("Invalid PIT Date at index "+i+".");
  if(e.Importance!==1&&e.Importance!==2&&e.Importance!==3)return fail("Importance must be numeric 1, 2 or 3 at index "+i+".");
  if(String(e.Country||"").trim().toLowerCase()!=="united states")return fail("Only explicitly scoped United States PIT rows are supported in this XAUUSD USD-news adapter.");
  const name=String(e.Event||e.Category||"").trim();
  if(!name)return fail("Event name is required at index "+i+".");
  ids.add(id);
  if(e.Importance===3)out.push({eventId:id,timestamp:new Date(ms).toISOString(),currency:"USD",impact:"HIGH",name});
 }
 return {valid:true,provider:"Trading Economics",datasetId:input.datasetId,sourceUrl:input.sourceUrl,retrievedAt:input.retrievedAt,timestampContract:"UTC_PER_TRADING_ECONOMICS_SCHEMA",rawEventCount:input.events.length,highImpactUsdEvents:out,limitations:["The PIT API timestamp contract and endpoint entitlement must be confirmed for the user's account before real use.","The source URL is structurally checked and must be credential-free; this does not authenticate the response.","This adapter normalizes one supplied indicator query; it does not prove the expected indicator inventory is exhaustive.","DateSpan values other than 0 are rejected because estimated release times are unsafe for precise blackout boundaries."]};
}
module.exports={normalize};
