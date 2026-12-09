"use strict";

/*
 * GoldGuard Historical News Import Audit V1.0
 * Node-only integrity and pagination audit for locally obtained provider pages.
 * This verifies internal consistency, not provider authenticity or completeness.
 */
const crypto=require("node:crypto");

function fail(reason){return {valid:false,reason,mode:"HISTORICAL RESEARCH ONLY"};}
function utc(value){
 if(typeof value!=="string"||!/^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2}):(\d{2})(\.\d{1,3})?Z$/.test(value))return null;
 const n=Date.parse(value);
 return Number.isFinite(n)&&new Date(n).toISOString().startsWith(value.replace(/\.\d+Z$/,"").replace("Z",""))?n:null;
}
function sha256(text){return crypto.createHash("sha256").update(text,"utf8").digest("hex");}
function audit(input){
 if(!input||typeof input!=="object")return fail("Audit input is required.");
 const m=input.manifest;
 if(!m||typeof m!=="object")return fail("Import manifest is required.");
 if(typeof m.provider!=="string"||!m.provider.trim()||typeof m.datasetId!=="string"||!m.datasetId.trim()||typeof m.sourceUrl!=="string"||!/^https:\/\//.test(m.sourceUrl))return fail("Provider, datasetId and HTTPS sourceUrl are required.");
 if(utc(m.retrievedAt)===null||utc(m.coverageStart)===null||utc(m.coverageEnd)===null||utc(m.coverageEnd)<=utc(m.coverageStart))return fail("Manifest timestamps and coverage must be valid UTC values.");
 if(!Array.isArray(m.requestRanges)||m.requestRanges.length!==1)return fail("Exactly one audited half-open request range is required for V1.0.");
 const requestRange=m.requestRanges[0];
 if(!requestRange||utc(requestRange.start)===null||utc(requestRange.end)===null||utc(requestRange.end)<=utc(requestRange.start))return fail("The provider request range must have valid UTC start/end.");
 if(requestRange.start!==m.coverageStart||requestRange.end!==m.coverageEnd)return fail("The provider request range must exactly cover the declared half-open dataset range.");
 if(!Array.isArray(m.pages)||m.pages.length===0||!Array.isArray(input.pages)||input.pages.length!==m.pages.length)return fail("Every manifest page must have a matching raw page.");
 const events=[],seenIds=new Set();
 let expectedCursor=null,lastPageHasMore=null;
 for(let i=0;i<m.pages.length;i++){
  const spec=m.pages[i],provided=input.pages[i];
  if(!spec||!provided||spec.pageIndex!==i||provided.pageIndex!==i)return fail("Pages must be contiguous and ordered from index zero.");
  if(typeof provided.rawText!=="string"||typeof spec.sha256!=="string"||!/^[a-f0-9]{64}$/.test(spec.sha256))return fail("Each raw page requires text and a lowercase SHA-256 digest.");
  if(sha256(provided.rawText)!==spec.sha256)return fail("Raw page SHA-256 mismatch at page "+i+".");
  let page;try{page=JSON.parse(provided.rawText);}catch(e){return fail("Raw page "+i+" is not valid JSON.");}
  if(!page||page.pageIndex!==i||!Array.isArray(page.events)||page.events.length!==spec.eventCount)return fail("Raw page index or event count mismatch at page "+i+".");
  if((page.requestCursor??null)!==expectedCursor)return fail("Pagination cursor chain mismatch at page "+i+".");
  if(typeof page.hasMore!=="boolean")return fail("Pagination hasMore flag is required at page "+i+".");
  lastPageHasMore=page.hasMore;
  if(page.hasMore){
   if(typeof page.nextCursor!=="string"||!page.nextCursor.trim())return fail("A page marked hasMore must provide nextCursor.");
   expectedCursor=page.nextCursor;
  }else{
   if(page.nextCursor!==null&&page.nextCursor!==undefined)return fail("Final page must not advertise a nextCursor.");
   expectedCursor=null;
   if(i!==m.pages.length-1)return fail("A page ended pagination before the final manifest page.");
  }
  for(const e of page.events){
   if(!e||typeof e.eventId!=="string"||!e.eventId.trim())return fail("Every event requires a stable provider eventId.");
   if(seenIds.has(e.eventId))return fail("Duplicate provider eventId: "+e.eventId);
   if(utc(e.timestamp)===null||utc(e.timestamp)<utc(m.coverageStart)||utc(e.timestamp)>=utc(m.coverageEnd))return fail("Invalid or out-of-coverage event timestamp: "+e.eventId);
   if(typeof e.currency!=="string"||!/^[A-Z]{3}$/.test(e.currency)||!["HIGH","MEDIUM","LOW"].includes(e.impact)||typeof e.name!=="string"||!e.name.trim())return fail("Invalid normalized event fields: "+e.eventId);
   seenIds.add(e.eventId);events.push({eventId:e.eventId,timestamp:e.timestamp,currency:e.currency,impact:e.impact,name:e.name.trim()});
  }
 }
 if(lastPageHasMore!==false)return fail("Pagination is incomplete: final page still advertises more data.");
 if(expectedCursor!==null)return fail("Pagination cursor remains unresolved.");
 events.sort((a,b)=>Date.parse(a.timestamp)-Date.parse(b.timestamp)||a.eventId.localeCompare(b.eventId));
 const pageHashes=m.pages.map(p=>p.sha256);
 const auditId=sha256(JSON.stringify({provider:m.provider,datasetId:m.datasetId,coverageStart:m.coverageStart,coverageEnd:m.coverageEnd,pageHashes,eventIds:events.map(e=>e.eventId)}));
 return {valid:true,mode:"HISTORICAL RESEARCH ONLY",auditId,provider:m.provider,datasetId:m.datasetId,sourceUrl:m.sourceUrl,retrievedAt:m.retrievedAt,coverageStart:m.coverageStart,coverageEnd:m.coverageEnd,pageCount:m.pages.length,eventCount:events.length,pageHashes,events,auditLimitations:["SHA-256 verifies raw-page consistency against the supplied manifest; it does not authenticate the provider or manifest.","Pagination checks verify the supplied cursor chain; they cannot prove the provider returned every matching event.","Provider terms, endpoint entitlements, timezone semantics and date-range completeness require independent review."]};
}
module.exports={audit,sha256};
