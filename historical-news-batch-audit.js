"use strict";

/*
 * GoldGuard Historical News Multi-Query Audit V1.0
 * Aggregates independently audited, normalized provider query exports.
 * Useful for point-in-time APIs that require one country/indicator per request.
 * It checks query-inventory completeness and internal integrity only; it cannot
 * prove that the declared inventory is the provider's complete event universe.
 */
const crypto=require("node:crypto");
const {audit}=require("./historical-news-import-audit.js");
function fail(reason){return {valid:false,reason,mode:"HISTORICAL RESEARCH ONLY"};}
function key(q){return String(q.country||"").trim().toLowerCase()+"|"+String(q.indicator||"").trim().toLowerCase();}
function auditBatch(input){
 if(!input||typeof input!=="object")return fail("Batch audit input is required.");
 const m=input.manifest;
 if(!m||typeof m!=="object")return fail("Batch manifest is required.");
 for(const k of ["provider","datasetId","sourceUrl","retrievedAt","coverageStart","coverageEnd"]){
  if(typeof m[k]!=="string"||!m[k].trim())return fail("Batch manifest requires "+k+".");
 }
 if(!Array.isArray(m.expectedQueries)||m.expectedQueries.length===0)return fail("A non-empty explicit expectedQueries inventory is required.");
 if(!Array.isArray(input.queryResults)||input.queryResults.length!==m.expectedQueries.length)return fail("Every expected provider query must have exactly one result.");
 const expected=new Set();
 for(const q of m.expectedQueries){
  if(!q||typeof q.country!=="string"||!q.country.trim()||typeof q.indicator!=="string"||!q.indicator.trim())return fail("Each expected query requires country and indicator.");
  const k=key(q);if(expected.has(k))return fail("Duplicate expected query: "+k);expected.add(k);
 }
 const actual=new Set(),events=[],queryAudits=[],seenIds=new Set();
 for(const result of input.queryResults){
  if(!result||!result.query||typeof result.query.country!=="string"||typeof result.query.indicator!=="string")return fail("Each query result requires its declared country and indicator.");
  const k=key(result.query);
  if(!expected.has(k))return fail("Unexpected provider query: "+k);
  if(actual.has(k))return fail("Duplicate provider query result: "+k);
  actual.add(k);
  const child=audit({manifest:result.manifest,pages:result.pages});
  if(child.valid!==true)return fail("Query "+k+" failed import audit: "+child.reason);
  if(child.provider!==m.provider||child.datasetId!==m.datasetId||child.sourceUrl!==m.sourceUrl||child.retrievedAt!==m.retrievedAt||child.coverageStart!==m.coverageStart||child.coverageEnd!==m.coverageEnd)return fail("Query "+k+" provenance or coverage does not match batch manifest.");
  for(const e of child.events){
   if(seenIds.has(e.eventId))return fail("Duplicate provider eventId across queries: "+e.eventId);
   seenIds.add(e.eventId);events.push(e);
  }
  queryAudits.push({query:{country:result.query.country,indicator:result.query.indicator},auditId:child.auditId,pageCount:child.pageCount,eventCount:child.eventCount,pageHashes:child.pageHashes});
 }
 if(actual.size!==expected.size)return fail("One or more expected provider queries are missing.");
 events.sort((a,b)=>Date.parse(a.timestamp)-Date.parse(b.timestamp)||a.eventId.localeCompare(b.eventId));
 const auditId=crypto.createHash("sha256").update(JSON.stringify({provider:m.provider,datasetId:m.datasetId,coverageStart:m.coverageStart,coverageEnd:m.coverageEnd,queryAudits}),"utf8").digest("hex");
 return {valid:true,mode:"HISTORICAL RESEARCH ONLY",auditId,provider:m.provider,datasetId:m.datasetId,sourceUrl:m.sourceUrl,retrievedAt:m.retrievedAt,coverageStart:m.coverageStart,coverageEnd:m.coverageEnd,queryCount:queryAudits.length,pageCount:queryAudits.reduce((n,q)=>n+q.pageCount,0),eventCount:events.length,queryAudits,events,limitations:["Every expected query in the caller-supplied inventory has one internally audited result; the audit cannot prove the inventory itself covers every relevant provider indicator.","Child hashes and cursor checks prove consistency against supplied manifests, not provider authenticity or source-side completeness.","Provider point-in-time semantics, impact mapping, timezone and licensing require independent review."]};
}
module.exports={auditBatch};
