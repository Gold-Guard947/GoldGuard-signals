/*
 GOLDGUARD DUKASCOPY HISTORICAL BRIDGE V1.1
 Converts validated Dukascopy Bid/Ask candle datasets into the existing
 GoldGuard historical-integration input shape.
 M5 spread is the median of synchronized tick spreads inside each candle.
 Missing tick coverage remains null and blocks execution readiness.
 Historical research only. No live feed or trade execution.
*/
(function(root,factory){
  "use strict";
  const api=factory();
  if(typeof module==="object"&&module.exports) module.exports=api;
  if(root) root.GoldGuardDukascopyHistoricalBridge=api;
})(typeof globalThis!=="undefined"?globalThis:this,function(){
  "use strict";
  const VERSION="1.1";
  const DURATIONS={H1:3600000,M15:900000,M5:300000};
  function fail(message){throw new Error(message);}
  function validPointSize(value){
    const n=Number(value);
    if(!Number.isFinite(n)||n<=0) fail("Explicit positive pointSize is required");
    return n;
  }
  function formatUtc(ms){
    const d=new Date(ms);
    if(!Number.isFinite(d.getTime())) fail("Invalid UTC candle timestamp");
    const p=n=>String(n).padStart(2,"0");
    return d.getUTCFullYear()+"."+p(d.getUTCMonth()+1)+"."+p(d.getUTCDate())+" "+
      p(d.getUTCHours())+":"+p(d.getUTCMinutes())+":"+p(d.getUTCSeconds());
  }
  function median(values){
    if(!values.length) return null;
    const sorted=values.slice().sort((a,b)=>a-b);
    const mid=Math.floor(sorted.length/2);
    return sorted.length%2?sorted[mid]:(sorted[mid-1]+sorted[mid])/2;
  }
  function buildGlpReplayInput(converted,options){
    const opts=options||{};
    if(!converted||converted.valid!==true||!converted.data) fail("A valid Dukascopy bridge result is required");
    const calendar=opts.calendar||null;
    if(calendar!==null&&typeof calendar.statusAt!=="function") fail("Calendar input must expose a timestamped statusAt function");
    if(!opts.executionCosts||typeof opts.executionCosts!=="object") fail("Explicit executionCosts are required for GLP replay");
    const riskPercent=opts.riskPercent===undefined?0.25:opts.riskPercent;
    const rewardRiskRatio=opts.rewardRiskRatio===undefined?1.5:opts.rewardRiskRatio;
    if(!Number.isFinite(riskPercent)||riskPercent<=0||riskPercent>0.5) fail("riskPercent must be positive and no greater than 0.5");
    if(![1,1.5,2].includes(rewardRiskRatio)) fail("rewardRiskRatio must be 1, 1.5 or 2");
    const d=converted.data;
    for(const tf of ["h1","m15","m5"]){
      if(!Array.isArray(d[tf])||d[tf].length===0) fail("Dukascopy "+tf.toUpperCase()+" candles are required");
    }
    const newsStatusAt=timestamp=>calendar
      ? calendar.statusAt(timestamp)
      : {verified:false,coverage:"incomplete",blocked:false,source:"NO HISTORICAL NEWS DATA",reason:"No independently reviewed historical calendar is connected; GLP must WAIT."};
    return Object.freeze({
      symbol:"XAUUSD",strategy:"GLP",
      h1:d.h1,m15:d.m15,m5:d.m5,
      newsStatusAt,
      executionCosts:opts.executionCosts,
      riskPercent,
      rewardRiskRatio,
      glpConfig:Object.assign({},opts.glpConfig||{}),
      researchOnly:true,
      dataProvenance:Object.freeze({provider:"Dukascopy",newsStatus:calendar?"CALENDAR_CALLBACK_CONNECTED":"UNAVAILABLE_FAIL_CLOSED",newsProvider:calendar&&calendar.provenance?calendar.provenance.provider:null,newsDatasetId:calendar&&calendar.provenance?calendar.provenance.datasetId:null,newsSourceUrl:calendar&&calendar.provenance?calendar.provenance.sourceUrl:null,newsAuditId:calendar&&calendar.auditId||null})
    });
  }
  function build(data,options){
    if(!data||typeof data!=="object") fail("Validated Dukascopy datasets are required");
    const opts=options||{};
    if(typeof opts.newsBlocked!=="boolean") fail("Verified boolean newsBlocked status is required");
    const tickInput=opts.m5Ticks;
    if(!Array.isArray(tickInput)) fail("M5 synchronized tick array is required; pass an empty array if unavailable");
    const ticks=tickInput;
    const pointSize=opts.pointSize===undefined||opts.pointSize===null?null:validPointSize(opts.pointSize);
    let previous=-Infinity;
    const byBucket=new Map();
    for(let i=0;i<ticks.length;i++){
      const t=ticks[i];
      if(!t||!Number.isFinite(t.timestamp)||!Number.isFinite(t.spread)||t.spread<0)
        fail("Invalid normalized synchronized tick at index "+i);
      if(t.timestamp<=previous) fail("M5 tick timestamps must be unique and increasing");
      previous=t.timestamp;
      const bucket=Math.floor(t.timestamp/DURATIONS.M5)*DURATIONS.M5;
      if(!byBucket.has(bucket)) byBucket.set(bucket,[]);
      byBucket.get(bucket).push(t.spread);
    }
    function convert(aligned,tf){
      if(!aligned||!Array.isArray(aligned.matched)) fail(tf+" Bid/Ask aligned candle dataset is required");
      return aligned.matched.map(pair=>{
        const c=pair.bid;
        const tickSpreads=tf==="M5"?(byBucket.get(c.timestamp)||[]):[];
        const spreadPrice=tf==="M5"?median(tickSpreads):null;
        return {
          Timestamp:formatUtc(c.timestamp),
          Open:c.open,High:c.high,Low:c.low,Close:c.close,
          TickVolume:null,
          SpreadPrice:tf==="M5"?spreadPrice:null,
          Spread:tf==="M5"&&spreadPrice!==null&&pointSize!==null?spreadPrice/pointSize:null
        };
      });
    }
    const h1=convert(data.timeframes&&data.timeframes.H1,"H1");
    const m15=convert(data.timeframes&&data.timeframes.M15,"M15");
    const m5=convert(data.timeframes&&data.timeframes.M5,"M5");
    const missing=m5.filter(c=>c.SpreadPrice===null).length;
    const missingPoints=m5.filter(c=>c.Spread===null).length;
    return Object.freeze({
      valid:true,
      data:Object.freeze({symbol:"XAUUSD",h1,m15,m5,newsBlocked:opts.newsBlocked}),
      quality:Object.freeze({
        provider:"Dukascopy",
        adapterVersion:VERSION,
        mode:"HISTORICAL RESEARCH ONLY",
        pointSize,
        m5Candles:m5.length,
        m5CandlesWithTickSpread:m5.length-missing,
        m5CandlesMissingTickSpread:missing,
        m5TickCoveragePercent:m5.length?Number(((m5.length-missing)/m5.length*100).toFixed(2)):0,
        m5CandlesWithSpreadPoints:m5.length-missingPoints,
        spreadPointCoveragePercent:m5.length?Number(((m5.length-missingPoints)/m5.length*100).toFixed(2)):0,
        spreadMethod:"MEDIAN OF SYNCHRONIZED ASK-BID TICK SPREADS WITHIN EACH UTC M5 CANDLE",
        missingSpreadPolicy:"MISSING VALUES PRESERVED AS NULL; NO ZERO OR FORWARD-FILL",
        executionReadiness:false,
        executionReadinessReason:"HISTORICAL PROVIDER VALIDATION ONLY; BROKER POINT SIZE, EXECUTION COSTS AND LIVE FEED NOT VERIFIED",
        spreadPointConversionAvailable:pointSize!==null
      }),
      mode:"HISTORICAL DATA ONLY"
    });
  }
  return Object.freeze({version:VERSION,mode:"HISTORICAL RESEARCH ONLY",build,buildGlpReplayInput});
});
