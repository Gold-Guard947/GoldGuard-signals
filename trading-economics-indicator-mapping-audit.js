"use strict";

/*
 * Trading Economics indicator mapping evidence gate V1.0.
 * Requires preserved, raw provider catalogue and PIT sample JSON strings.
 * This checks that every declared candidate has a literal catalogue Category
 * and at least one matching US PIT sample event. It does not authenticate
 * provider origin, establish entitlement/licensing, or prove completeness.
 */
const {sha256}=require("./historical-news-import-audit.js");
const {getInventory,INVENTORY_ID,INVENTORY_VERSION}=require("./usd-macro-event-inventory.js");
function fail(reason){return {valid:false,reason,mode:"HISTORICAL RESEARCH ONLY",eligibleForSignal:false};}
function isHash(s){return typeof s==="string"&&/^[a-f0-9]{64}$/.test(s);}
function parseArray(raw,label){
 if(typeof raw!=="string"||!raw.trim())throw new Error(label+" raw JSON is required.");
 const v=JSON.parse(raw);
 if(!Array.isArray(v))throw new Error(label+" must be a JSON array.");
 return v;
}
function auditMappings(input){
 if(!input||input.inventoryId!==INVENTORY_ID||input.inventoryVersion!==INVENTORY_VERSION)return fail("Exact supported inventory ID and version are required.");
 if(input.catalogueEndpoint!=="https://api.tradingeconomics.com/indicators?calendar=1&country=united%20states")return fail("Catalogue endpoint must be the official Trading Economics indicators endpoint without credentials.");
 if(typeof input.retrievedAt!=="string"||!/^\d{4}-\d{2}-\d{2}T.*Z$/.test(input.retrievedAt)||!Number.isFinite(Date.parse(input.retrievedAt)))return fail("UTC retrieval timestamp is required.");
 let catalogue,pit;
 try{catalogue=parseArray(input.rawCatalogueJson,"Catalogue");pit=parseArray(input.rawPitSampleJson,"PIT sample");}catch(e){return fail(e.message);}
 const catalogueHash=sha256(input.rawCatalogueJson),pitHash=sha256(input.rawPitSampleJson);
 if(input.catalogueSha256!==catalogueHash||input.pitSampleSha256!==pitHash)return fail("Raw evidence SHA-256 mismatch.");
 const categories=new Set(catalogue.map(x=>String(x&&x.Category||"").trim().toLowerCase()).filter(Boolean));
 const inventory=getInventory(),mapped=[],unmapped=[];
 for(const item of inventory.items){
  const exact=item.providerIndicator.trim().toLowerCase();
  const inCatalogue=categories.has(exact);
  const samples=pit.filter(e=>e&&String(e.Country||"").trim().toLowerCase()==="united states"&&String(e.Category||"").trim().toLowerCase()===exact&&String(e.CalendarId||"").trim()&&typeof e.Date==="string"&&(e.Importance===1||e.Importance===2||e.Importance===3)&&(e.DateSpan==="0"||e.DateSpan===0));
  if(inCatalogue&&samples.length)mapped.push({inventoryId:item.id,providerCategory:item.providerIndicator,sampleCount:samples.length,calendarIds:samples.map(x=>String(x.CalendarId))});
  else unmapped.push({inventoryId:item.id,providerCategory:item.providerIndicator,reason:!inCatalogue?"No exact category in catalogue snapshot":"No matching precise-time US PIT sample event"});
 }
 return {valid:true,inventoryId:INVENTORY_ID,inventoryVersion:INVENTORY_VERSION,provider:"Trading Economics",retrievedAt:input.retrievedAt,catalogueSha256:catalogueHash,pitSampleSha256:pitHash,catalogueRows:catalogue.length,pitSampleRows:pit.length,mappedCount:mapped.length,unmappedCount:unmapped.length,mapped,unmapped,allCandidateMappingsObserved:mapped.length===inventory.items.length,providerCoverageVerified:false,eligibleForSignal:false,limitations:["Raw JSON hashes prove consistency of supplied evidence, not provider authenticity.","A catalogue category and one PIT sample event do not prove historical availability across every requested date.","A zero-event PIT response cannot by itself prove that an indicator mapping is valid or that no events occurred.","Inventory scope, PIT entitlements, licensing and source-side completeness remain subject to independent review."]};
}
module.exports={auditMappings};
