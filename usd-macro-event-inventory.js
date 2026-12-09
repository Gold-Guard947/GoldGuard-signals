"use strict";

/*
 * GoldGuard USD Macro Event Inventory V1.0
 *
 * This is a conservative research checklist, NOT a claim that the provider
 * exposes these exact indicator labels or that this list is exhaustive.
 * Every providerIndicator value must be mapped and reviewed against the
 * provider's current catalogue before a real import is accepted.
 *
 * The inventory audit can prove only that every item in this declared
 * checklist has one audited query result. It cannot prove provider-side
 * completeness, PIT entitlement, timestamp semantics, licensing, or that
 * the checklist contains every market-moving USD event.
 */
const {auditBatch}=require("./historical-news-batch-audit.js");
const INVENTORY_ID="GG-USD-MACRO-CORE";
const INVENTORY_VERSION="1.0.0";
const ITEMS=Object.freeze([
 ["us_cpi","Consumer Price Index","Inflation"],
 ["us_core_cpi","Core Consumer Price Index","Inflation"],
 ["us_pce","Personal Consumption Expenditures Price Index","Inflation"],
 ["us_core_pce","Core Personal Consumption Expenditures Price Index","Inflation"],
 ["us_nfp","Nonfarm Payrolls","Employment"],
 ["us_unemployment","Unemployment Rate","Employment"],
 ["us_hourly_earnings","Average Hourly Earnings","Employment"],
 ["us_fed_rate","Federal Funds Rate Decision","Monetary Policy"],
 ["us_fomc_minutes","FOMC Meeting Minutes","Monetary Policy"],
 ["us_gdp","Gross Domestic Product","Growth"],
 ["us_retail_sales","Retail Sales","Consumption"],
 ["us_ppi","Producer Price Index","Inflation"],
 ["us_ism_manufacturing","ISM Manufacturing PMI","Business Activity"],
 ["us_ism_services","ISM Services PMI","Business Activity"],
 ["us_initial_claims","Initial Jobless Claims","Employment"]
].map(([id,providerIndicator,category])=>Object.freeze({id,country:"United States",providerIndicator,category,impactScope:"REVIEW_HIGH_IMPACT_USD"})));
function fail(reason){return {valid:false,reason,mode:"HISTORICAL RESEARCH ONLY",eligibleForSignal:false};}
function normalize(s){return String(s||"").trim().toLowerCase().replace(/\s+/g," ");}
function getInventory(){
 return {inventoryId:INVENTORY_ID,version:INVENTORY_VERSION,status:"DRAFT_REQUIRES_PROVIDER_MAPPING",provider:"Trading Economics candidate",items:ITEMS.map(x=>({...x})),limitations:["Indicator labels are candidate mappings, not verified provider catalogue identifiers.","The list is a core macro checklist, not an exhaustive inventory of all USD events.","High-impact classification and event naming must be checked against the provider's PIT response semantics.","No result from this module can authorize live or demo signal execution."]};
}
function auditInventory(input){
 if(!input||typeof input!=="object")return fail("Inventory audit input is required.");
 const inventory=getInventory();
 if(input.inventoryId!==INVENTORY_ID||input.inventoryVersion!==INVENTORY_VERSION)return fail("Unknown or unsupported USD macro inventory version.");
 if(!Array.isArray(input.queryResults))return fail("Audited query results are required.");
 const expected=ITEMS.map(x=>({country:x.country,indicator:x.providerIndicator}));
 const actual=input.queryResults.map(x=>x&&x.query?{country:x.query.country,indicator:x.query.indicator}:null);
 if(actual.some(x=>!x))return fail("Every result must declare its provider country and indicator.");
 const keys=expected.map(x=>normalize(x.country)+"|"+normalize(x.indicator));
 const actualKeys=actual.map(x=>normalize(x.country)+"|"+normalize(x.indicator));
 if(new Set(actualKeys).size!==actualKeys.length)return fail("Duplicate query result in USD inventory.");
 const missing=keys.filter(k=>!actualKeys.includes(k));
 const unexpected=actualKeys.filter(k=>!keys.includes(k));
 if(missing.length||unexpected.length)return fail("USD inventory mismatch; missing="+missing.length+", unexpected="+unexpected.length+".");
 const batch=auditBatch({manifest:{...input.batchManifest,expectedQueries:expected},queryResults:input.queryResults});
 if(batch.valid!==true)return fail("USD inventory child audit failed: "+batch.reason);
 return {valid:true,mode:"HISTORICAL RESEARCH ONLY",inventoryId:INVENTORY_ID,inventoryVersion:INVENTORY_VERSION,inventoryStatus:inventory.status,scopeCompleteForDeclaredInventory:true,providerCoverageVerified:false,eligibleForSignal:false,queryCount:batch.queryCount,eventCount:batch.eventCount,auditId:batch.auditId,events:batch.events,limitations:inventory.limitations.concat(["Passing this checklist proves only that all 15 declared candidate queries were supplied and internally audited.","Provider indicator mapping, source authenticity, point-in-time semantics, source-side completeness and licensing remain unverified."])};
}
module.exports={INVENTORY_ID,INVENTORY_VERSION,getInventory,auditInventory};
