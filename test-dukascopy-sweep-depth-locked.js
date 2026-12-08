"use strict";
const assert=require("node:assert/strict"),fs=require("node:fs"),path=require("node:path"),NL=String.fromCharCode(10);
const dir=process.argv[2]||"dukascopy-holdout",THRESHOLD=0.20,SLIPPAGE=[0,0.05,0.10];
global.window=global;
const d=require("./dukascopy-adapter.js"),b=require("./dukascopy-historical-bridge.js");
require("./data-adapter.js");require("./execution-cost.js");require("./signal-engine.js");require("./historical-integration.js");require("./backtest-engine.js");
const load=(tf,side)=>d.normalizeCsv(fs.readFileSync(path.join(dir,`xauusd-${tf}-${side}.csv`),"utf8"),{timeframe:tf.toUpperCase(),side});
const bundle=d.buildBundle({h1Bid:load("h1","bid"),h1Ask:load("h1","ask"),m15Bid:load("m15","bid"),m15Ask:load("m15","ask"),m5Bid:load("m5","bid"),m5Ask:load("m5","ask")});
assert.equal(bundle.fullyAligned,true);
const ticks=d.normalizeTickCsv(fs.readFileSync(path.join(dir,"xauusd-m5-ticks.csv"),"utf8")),spread=d.summarizeSpread(ticks);
const bridged=b.build(bundle,{m5Ticks:ticks,newsBlocked:false});
assert.equal(bridged.valid,true);assert.equal(bridged.quality.m5TickCoveragePercent,100);assert.equal(bridged.quality.executionReadiness,false);
const base={...bridged.data,executionCosts:{broker:"Dukascopy historical quote reference",account:"Research only",symbol:"XAUUSD",spreadMode:"PRICE",spreadPrice:spread.median,slippagePrice:0,commissionPerLot:0,commissionCurrency:"USD",commissionMode:"ROUND_TURN",lots:0.01}};
const integration=global.GoldGuardHistoricalIntegration,original=integration.analyze;
function gate(data,analysis){
 const x=global.GoldGuardDataAdapter.convertCandles(data.m15);if(!x.valid||x.candles.length<15)return false;
 const c=x.candles,cur=c[c.length-1],prev=c.slice(-11,-1),lo=Math.min(...prev.map(v=>v.low)),hi=Math.max(...prev.map(v=>v.high)),buy=analysis.result.status==="BUY";
 const depth=buy?lo-cur.low:cur.high-hi,trs=[];
 for(let i=Math.max(1,c.length-14);i<c.length;i++){const q=c[i],p=c[i-1];trs.push(Math.max(q.high-q.low,Math.abs(q.high-p.close),Math.abs(q.low-p.close)));}
 const atr=trs.reduce((s,v)=>s+v,0)/trs.length;
 return atr>0&&Number.isFinite(depth/atr)&&depth/atr>=THRESHOLD;
}
function replay(slip,useFilter){
 const input=JSON.parse(JSON.stringify(base));input.executionCosts.slippagePrice=slip;let checked=0,rejected=0;
 integration.analyze=data=>{const a=original(data);if(!useFilter||!a?.result||!["BUY","SELL"].includes(a.result.status))return a;checked++;if(gate(data,a))return a;rejected++;return {...a,status:"WAIT",reason:"Locked M15 sweep depth below 0.20 ATR",result:{...a.result,status:"WAIT",reason:"Locked M15 sweep depth below 0.20 ATR"}};};
 const r=global.GoldGuardBacktest.run(input);integration.analyze=original;assert.equal(r.valid,true,r.reason);
 const t=r.trades||[],w=t.filter(x=>x.outcome==="WIN"),l=t.filter(x=>x.outcome==="LOSS"),wp=w.reduce((s,x)=>s+x.rMultiple,0),lp=Math.abs(l.reduce((s,x)=>s+x.rMultiple,0)),pf=lp?wp/lp:(wp?null:0);
 return {trades:t.length,wins:w.length,losses:l.length,winRatePercent:t.length?+(w.length/t.length*100).toFixed(2):0,profitFactorR:pf===null?null:+pf.toFixed(4),netR:+(wp-lp).toFixed(4),grossReturnPercent:r.grossReturnPercent,netReturnPercent:r.netReturnPercent,maxDrawdownPercent:r.maxDrawdownPercent,gateEvaluations:checked,gateRejections:rejected,tradeLog:t.map(x=>({direction:x.direction,signalTime:x.signalTime,outcome:x.outcome,rMultiple:x.rMultiple,exitReason:x.exitReason}))};
}
const baseline={},candidate={};for(const s of SLIPPAGE){baseline[s]=replay(s,false);candidate[s]=replay(s,true);}
const x=candidate["0.05"],verdict=x.trades<8?"INCONCLUSIVE_TOO_FEW_TRADES":x.wins<=x.losses||!(x.profitFactorR>1)||!(x.netR>0)?"REJECT_CANDIDATE":"PROVISIONAL_PASS_REQUIRES_MORE_UNTOUCHED_WINDOWS";
const report={status:"PASSED",classification:"LOCKED_SWEEP_FILTER_RESEARCH_ONLY_NOT_PRODUCTION_APPROVED",rangeUtc:{fromInclusive:process.env.FROM_DATE||null,toExclusive:process.env.TO_DATE||null},candidate:{name:"M15_MINIMUM_SWEEP_DEPTH",thresholdAtr:THRESHOLD,atrMethod:"14 most recent closed M15 true-range observations",thresholdSearchOnHoldout:false},baselineBySlippage:baseline,candidateBySlippage:candidate,verdictAt005Slippage:verdict,safeguards:{historicalOnly:true,productionEngineChanged:false,independentDeepClonePerReplay:true,tickSpreadPerM5Candle:true,slippageStressPerSide:true,commissionIncluded:false,historicalNewsFilterApplied:false,executionReadiness:false,brokerPointSizeAssumed:false}};
fs.writeFileSync(path.join(dir,"sweep-depth-locked-report.json"),JSON.stringify(report,null,2)+NL);
const rows=SLIPPAGE.map(s=>{const a=baseline[s],c=candidate[s];return "| "+s+" | "+a.wins+"/"+a.losses+" | "+a.netR+" | "+c.wins+"/"+c.losses+" | "+c.netR+" | "+c.profitFactorR+" | "+c.maxDrawdownPercent+" |";});
const md=["# GoldGuard locked M15 sweep-depth filter","", "- Range UTC: "+report.rangeUtc.fromInclusive+" to "+report.rangeUtc.toExclusive+" (exclusive)","- Frozen filter: minimum M15 sweep depth 0.20 ATR; no rejection-ratio cap","- Verdict at 0.05 slippage per side: **"+verdict+"**","","| Slippage/side | Baseline W/L | Baseline net R | Filter W/L | Filter net R | Filter PF | Filter max DD % |","|---:|---:|---:|---:|---:|---:|---:|",...rows,"","Commission and historical news filter not included. No production change; execution readiness false."].join(NL);
fs.writeFileSync(path.join(dir,"sweep-depth-locked-report.md"),md+NL);fs.appendFileSync(process.env.GITHUB_STEP_SUMMARY||path.join(dir,"sweep-depth-locked-report.md"),md+NL);
console.log("PASS: locked sweep-depth filter replay completed; verdict="+verdict);
for(const s of SLIPPAGE){const c=candidate[s];console.log(s+": "+c.wins+"W/"+c.losses+"L, PF="+c.profitFactorR+", netR="+c.netR);}
