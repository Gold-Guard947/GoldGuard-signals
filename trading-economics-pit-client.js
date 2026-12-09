"use strict";

/*
 * Trading Economics PIT HTTP client V1.2.
 * Fetches one US country/indicator/date-range response and produces an
 * integrity-auditable import bundle. No API credentials are placed in URLs,
 * returned provenance, error text, or logs. Hashes prove internal consistency,
 * not provider authenticity or completeness.
 * Calendar API responses are capped at 1,000 events per request; this client
 * refuses a full-cap response rather than silently claiming complete coverage.
 */
const {normalize}=require("./trading-economics-pit-adapter.js");
const {sha256}=require("./historical-news-import-audit.js");
const MAX_CALENDAR_EVENTS_PER_REQUEST=1000;
function fail(reason){return {valid:false,reason,mode:"HISTORICAL RESEARCH ONLY"};}
function validDate(s){
 if(typeof s!=="string"||!/^\d{4}-\d{2}-\d{2}$/.test(s))return false;
 const d=new Date(s+"T00:00:00.000Z");
 return Number.isFinite(d.getTime())&&d.toISOString().slice(0,10)===s;
}
function buildUrl({country,indicator,startDate,endDate}){
 const c=String(country||"").trim(),i=String(indicator||"").trim();
 if(c.toLowerCase()!=="united states")throw new Error("Only United States PIT requests are enabled for the XAUUSD USD-news research adapter.");
 if(!i||i.length>120)throw new Error("A valid single indicator name is required.");
 if(!validDate(startDate)||!validDate(endDate)||endDate<startDate)throw new Error("PIT startDate and endDate must be valid YYYY-MM-DD values in ascending order.");
 return "https://api.tradingeconomics.com/calendar/country/"+encodeURIComponent(c.toLowerCase())+"/indicator/"+encodeURIComponent(i.toLowerCase())+"/"+startDate+"/"+endDate;
}
async function fetchPIT(options){
 if(!options||typeof options!=="object")return fail("PIT request options are required.");
 const key=typeof options.apiKey==="string"?options.apiKey.trim():"";
 if(!key)return fail("Trading Economics API key is missing; provide it through a protected runtime secret.");
 if(typeof options.fetchImpl!=="function")return fail("An injected fetch implementation is required.");
 const clock=options.now===undefined?new Date():options.now;
 if(!(clock instanceof Date)||!Number.isFinite(clock.getTime()))return fail("PIT retrieval clock must be a valid Date object.");
 let url;try{url=buildUrl(options);}catch(e){return fail(e.message);}
 let response;try{response=await options.fetchImpl(url,{method:"GET",headers:{Authorization:key,Accept:"application/json"}});}
 catch(_){return fail("PIT request failed at the transport layer; sensitive request details were suppressed.");}
 if(!response||response.ok!==true)return fail("PIT provider returned a non-success HTTP response; response body and credentials are intentionally not echoed.");
 let rawText;try{rawText=await response.text();}catch(_){return fail("PIT provider response body could not be read.");}
 let events;try{events=JSON.parse(rawText);}catch(_){return fail("PIT provider response was not valid JSON.");}
 if(!Array.isArray(events))return fail("PIT provider response must be a JSON event array.");
 if(events.length>=MAX_CALENDAR_EVENTS_PER_REQUEST)return fail("PIT response reached the provider's 1,000-event calendar request cap; split the date range into smaller requests before claiming complete coverage.");
 const retrievedAt=clock.toISOString();
 const datasetId=String(options.datasetId||"").trim();
 if(!datasetId)return fail("A stable datasetId is required for an auditable import.");
 const normalized=normalize({providerTimestampContract:"UTC_PER_TRADING_ECONOMICS_SCHEMA",datasetId,sourceUrl:url,retrievedAt,events});
 if(normalized.valid!==true)return fail("PIT response failed normalization: "+normalized.reason);
 const coverageStart=options.startDate+"T00:00:00.000Z";
 const endExclusive=new Date(Date.parse(options.endDate+"T00:00:00.000Z")+86400000).toISOString();
 const auditEvents=normalized.highImpactUsdEvents;
 const page={pageIndex:0,requestCursor:null,hasMore:false,nextCursor:null,events:auditEvents};
 const pageText=JSON.stringify(page);
 const bundle={
  query:{country:"United States",indicator:String(options.indicator).trim()},
  manifest:{provider:"Trading Economics",datasetId,sourceUrl:url,retrievedAt,coverageStart,coverageEnd:endExclusive,requestRanges:[{start:coverageStart,end:endExclusive}],pages:[{pageIndex:0,sha256:sha256(pageText),eventCount:auditEvents.length}]},
  pages:[{pageIndex:0,rawText:pageText}],
  rawResponseSha256:sha256(rawText),
  rawResponseText:rawText,
  rawEventCount:events.length,
  normalizedHighImpactUsdCount:auditEvents.length,
  limitations:["This bundle covers one indicator query only; no claim of exhaustive US high-impact event coverage.","The exact raw PIT response is included in this in-memory bundle for independent audit; store it only in access-controlled storage if provider terms permit.","The request is rejected at the 1,000-event calendar API cap; smaller date ranges must be fetched separately and independently audited.","Provider account entitlement, terms, PIT availability and timestamp contract require independent confirmation."]
 };
 return {valid:true,provider:"Trading Economics",request:bundle.query,sourceUrl:url,retrievedAt,normalized,importBundle:bundle};
}
module.exports={buildUrl,fetchPIT,MAX_CALENDAR_EVENTS_PER_REQUEST};
