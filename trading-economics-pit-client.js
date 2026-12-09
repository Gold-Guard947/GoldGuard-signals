"use strict";

/*
 * Trading Economics PIT HTTP client V1.0.
 * Uses Authorization header so API credentials never appear in URLs, logs,
 * committed files, or returned provenance. Network transport is injectable
 * for deterministic tests. This client fetches one country/indicator/date
 * range; it does not certify a complete US macro-event inventory.
 */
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
 let url;
 try{url=buildUrl(options);}catch(e){return fail(e.message);}
 let response;
 try{
  response=await options.fetchImpl(url,{method:"GET",headers:{Authorization:key,Accept:"application/json"}});
 }catch(_){return fail("PIT request failed at the transport layer; sensitive request details were suppressed.");}
 if(!response||response.ok!==true)return fail("PIT provider returned a non-success HTTP response; response body and credentials are intentionally not echoed.");
 let events;
 try{events=await response.json();}catch(_){return fail("PIT provider response was not valid JSON.");}
 if(!Array.isArray(events))return fail("PIT provider response must be a JSON event array.");
 return {valid:true,provider:"Trading Economics",sourceUrl:url,request:{country:"United States",indicator:String(options.indicator).trim(),startDate:options.startDate,endDate:options.endDate},events,retrievedAt:(options.now instanceof Date?options.now:new Date()).toISOString(),limitations:["One indicator query only; no claim of exhaustive US high-impact event coverage.","The response must pass trading-economics-pit-adapter.js and the multi-query import audit before use.","Provider account entitlement, retention rights and completeness require independent confirmation."]};
}
module.exports={buildUrl,fetchPIT};
