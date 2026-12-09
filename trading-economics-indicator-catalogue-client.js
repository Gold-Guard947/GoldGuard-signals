"use strict";

/*
 * Trading Economics indicator catalogue client V1.0.
 * Reads the official US calendar indicator catalogue. Credentials are sent
 * only in the Authorization header. Raw response is preserved for review.
 * This does not prove catalogue completeness or entitlement.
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
 catch(_){return fail("Catalogue request failed at transport layer; sensitive request details suppressed.");}
 if(!response||response.ok!==true)return fail("Provider catalogue request returned a non-success HTTP response.");
 let rawText;
 try{rawText=await response.text();}catch(_){return fail("Provider catalogue response body could not be read.");}
 let rows;
 try{rows=JSON.parse(rawText);}catch(_){return fail("Provider catalogue response was not valid JSON.");}
 if(!Array.isArray(rows))return fail("Provider catalogue response must be a JSON array.");
 if(rows.some(x=>!x||typeof x!=="object"||Array.isArray(x)||typeof x.Category!=="string"||typeof x.CategoryGroup!=="string"))return fail("Catalogue rows must contain string Category and CategoryGroup fields.");
 const categories=rows.map(x=>x.Category.trim()).filter(Boolean);
 if(categories.length!==rows.length||new Set(categories.map(x=>x.toLowerCase())).size!==categories.length)return fail("Catalogue contains blank or duplicate category labels; manual reconciliation required.");
 const retrievedAt=(options.now instanceof Date?options.now:new Date()).toISOString();
 return {valid:true,provider:"Trading Economics",endpoint:ENDPOINT,retrievedAt,rawText,sha256:sha256(rawText),rowCount:rows.length,categories:rows.map(x=>({Category:x.Category,CategoryGroup:x.CategoryGroup})),limitations:["A successful response proves only that this request returned a parseable catalogue snapshot.","It does not prove the provider catalogue is exhaustive, account entitlement, historical PIT availability or licensing.","Do not infer missing events from absence in this catalogue."]};
}
module.exports={ENDPOINT,fetchCatalogue};
