"use strict";

/*
 * Trading Economics US calendar-indicator catalogue client V1.0.
 * Endpoint and Authorization header follow official Trading Economics docs.
 * The client returns raw provider JSON and SHA-256 for a later independent
 * mapping audit. A successful response does not prove entitlement, authenticity
 * or exhaustive event coverage.
 */
const {sha256}=require("./historical-news-import-audit.js");
const ENDPOINT="https://api.tradingeconomics.com/indicators?calendar=1&country=united%20states";
function fail(reason){return {valid:false,reason,mode:"HISTORICAL RESEARCH ONLY",eligibleForSignal:false};}
async function fetchCatalogue(options){
 if(!options||typeof options!=="object")return fail("Catalogue request options are required.");
 const key=typeof options.apiKey==="string"?options.apiKey.trim():"";
 if(!key)return fail("Trading Economics API key is missing; use a protected runtime secret.");
 if(typeof options.fetchImpl!=="function")return fail("An injected fetch implementation is required.");
 let response;
 try{response=await options.fetchImpl(ENDPOINT,{method:"GET",headers:{Authorization:key,Accept:"application/json"}});}
 catch(_){return fail("Catalogue request failed at the transport layer; sensitive details were suppressed.");}
 if(!response||response.ok!==true)return fail("Trading Economics catalogue request returned a non-success HTTP response; response body and credentials are suppressed.");
 let rawText;
 try{rawText=await response.text();}catch(_){return fail("Catalogue response body could not be read.");}
 let rows;
 try{rows=JSON.parse(rawText);}catch(_){return fail("Catalogue response was not valid JSON.");}
 if(!Array.isArray(rows))return fail("Catalogue response must be a JSON array.");
 if(rows.some(x=>!x||typeof x.Category!=="string"||!x.Category.trim()||typeof x.CategoryGroup!=="string"))return fail("Catalogue rows must contain Category and CategoryGroup strings.");
 const retrievedAt=(options.now instanceof Date?options.now:new Date()).toISOString();
 return {valid:true,provider:"Trading Economics",endpoint:ENDPOINT,retrievedAt,rowCount:rows.length,rawCatalogueJson:rawText,catalogueSha256:sha256(rawText),limitations:["The catalogue lists calendar-enabled US indicator categories at retrieval time; it does not establish historical PIT availability for each category.","The raw response hash proves internal consistency, not provider authenticity or completeness.","Provider account entitlement and licensing must be confirmed separately.","No catalogue response can authorize a signal by itself."]};
}
module.exports={ENDPOINT,fetchCatalogue};
