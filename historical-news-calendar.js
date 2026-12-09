/* GoldGuard Historical News Calendar Adapter V1.2
 * Converts an audited, imported historical event dataset into the timestamp
 * lookup contract required by the GLP backtest. This module does not fetch,
 * authenticate, or certify third-party calendar data.
 */
(function(root,factory){
"use strict";
const api=factory();
if(typeof module==="object"&&module.exports)module.exports=api;
if(root)root.GoldGuardHistoricalNewsCalendar=api;
})(typeof globalThis!=="undefined"?globalThis:this,function(){
"use strict";
const VERSION="1.2";
const IMPACTS=["HIGH","MEDIUM","LOW"];
function fail(reason){return {valid:false,reason,version:VERSION,mode:"HISTORICAL RESEARCH ONLY"};}
function parseUtc(value){
 if(typeof value!=="string"||!/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(\.\d{1,3})?Z$/.test(value))return null;
 const ms=Date.parse(value);
 return Number.isFinite(ms)&&new Date(ms).toISOString().startsWith(value.replace(/\.\d+Z$/,"").replace("Z",""))?ms:null;
}
function create(config){
 if(!config||typeof config!=="object")return fail("Calendar dataset configuration is required.");
 const p=config.provenance;
 if(!p||typeof p.provider!=="string"||!p.provider.trim()||typeof p.datasetId!=="string"||!p.datasetId.trim()||typeof p.sourceUrl!=="string"||!/^https:\/\//.test(p.sourceUrl)||typeof p.retrievedAt!=="string"||parseUtc(p.retrievedAt)===null)return fail("Auditable provenance requires provider, datasetId, HTTPS sourceUrl and UTC retrievedAt.");
 if(config.coverageStatus!=="COMPLETE")return fail("Historical calendar coverage is not declared COMPLETE; signals must WAIT.");
 const audit=config.auditReport;
 if(!audit||audit.valid!==true||typeof audit.auditId!=="string"||!/^[a-f0-9]{64}$/.test(audit.auditId))return fail("A successful historical import audit report is required; a boolean coverage flag is insufficient.");
 if(audit.provider!==p.provider||audit.datasetId!==p.datasetId||audit.sourceUrl!==p.sourceUrl||audit.retrievedAt!==p.retrievedAt||audit.coverageStart!==config.coverageStart||audit.coverageEnd!==config.coverageEnd||!Array.isArray(audit.events))return fail("Import audit report does not match calendar provenance or coverage.");
 const start=parseUtc(config.coverageStart),end=parseUtc(config.coverageEnd);
 if(start===null||end===null||end<=start)return fail("Valid UTC coverageStart and coverageEnd are required.");
 const before=config.minutesBefore===undefined?30:config.minutesBefore;
 const after=config.minutesAfter===undefined?30:config.minutesAfter;
 if(!Number.isInteger(before)||before<0||before>240||!Number.isInteger(after)||after<0||after>360)return fail("News blackout windows must be whole minutes within supported limits.");
 const importedEvents=audit.events;
 const events=[];let previous=-Infinity;const seen=new Set();
 for(let i=0;i<importedEvents.length;i++){
  const e=importedEvents[i],ts=e&&parseUtc(e.timestamp);
  if(!e||ts===null)return fail("Invalid UTC event timestamp at index "+i+".");
  if(ts<start||ts>=end)return fail("Event falls outside declared dataset coverage at index "+i+".");
  if(ts<previous)return fail("Events must be sorted chronologically.");
  const key=e.timestamp+"|"+e.currency+"|"+e.name;
  if(seen.has(key))return fail("Duplicate calendar event at index "+i+".");
  if(typeof e.currency!=="string"||!/^[A-Z]{3}$/.test(e.currency))return fail("Invalid event currency at index "+i+".");
  if(!IMPACTS.includes(e.impact))return fail("Invalid event impact at index "+i+".");
  if(typeof e.name!=="string"||!e.name.trim())return fail("Event name is required at index "+i+".");
  events.push(Object.freeze({timestamp:e.timestamp,timestampMs:ts,currency:e.currency,impact:e.impact,name:e.name.trim()}));
  previous=ts;seen.add(key);
 }
 const relevant=events.filter(e=>e.currency==="USD"&&e.impact==="HIGH");
 function statusAt(timestamp){
  const earliestSafeDecision=start+before*60000;
  const latestSafeDecision=end-after*60000;
  if(!Number.isFinite(timestamp)||timestamp<earliestSafeDecision||timestamp>=latestSafeDecision)return {verified:false,coverage:"incomplete",blocked:false,source:p.provider,datasetId:p.datasetId,reason:"Decision timestamp is too close to a calendar coverage boundary to verify the full news blackout window."};
  const matches=relevant.filter(e=>timestamp>=e.timestampMs-before*60000&&timestamp<=e.timestampMs+after*60000);
  return {verified:true,coverage:"complete",blocked:matches.length>0,source:p.provider,datasetId:p.datasetId,coverageStart:config.coverageStart,coverageEnd:config.coverageEnd,blackout:{minutesBefore:before,minutesAfter:after},events:matches.map(e=>({timestamp:e.timestamp,currency:e.currency,impact:e.impact,name:e.name}))};
 }
 return Object.freeze({valid:true,version:VERSION,mode:"HISTORICAL RESEARCH ONLY",coverageStart:config.coverageStart,coverageEnd:config.coverageEnd,eventCount:events.length,relevantUsdHighImpactCount:relevant.length,auditId:audit.auditId,provenance:Object.freeze({...p}),statusAt});
}
return Object.freeze({version:VERSION,create});
});
