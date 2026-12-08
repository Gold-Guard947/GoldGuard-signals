"use strict";
const assert=require("node:assert/strict"),fs=require("node:fs"),path=require("node:path");
const dir=process.argv[2]||"dukascopy-holdout",MIN_DEPTH_ATR=0.20,MAX_REJECTION=1.50,MIN_M5_BODY_ATR=0.50,SLIPPAGE=[0,0.05,0.10];
global.window=global;
const d=require("./dukascopy-adapter.js"),b=require("./dukascopy-historical-bridge.js");
require("./data-adapter.js");require("./execution-cost.js");require("./signal-engine.js");require("./historical-integration.js");require("./backtest-engine.js");
const load=(tf,side)=>d.normalizeCsv(fs.readFileSync(path.join(dir,`xauusd-${tf}-${side}.csv`),"utf8"),{timeframe:tf.toUpperCase(),side});
const bundle=d.buildBundle({h1Bid:load("h1","bid"),h1Ask:load("h1","ask"),m15Bid:load("m15","bid"),m15Ask:load("m15","ask"),m5Bid:load("m5","bid"),m5Ask:load("m5","ask")});
assert.equal(bundle.fullyAligned,true);
const ticks=d.normalizeTickCsv(fs.readFileSync(path.join(dir,"xauusd-m5-ticks.csv"),"utf8")),spread=d.summarizeSpread(ticks);
const bridge=b.build(bundle,{m5Ticks:ticks,newsBlocked:false});
assert.equal(bridge.valid,true);assert.equal(bridge.quality.m5TickCoveragePercent,100);assert.equal(bridge.quality.executionReadiness,false);
const base={...bridge.data,executionCosts:{broker:"Dukascopy historical quote reference",account:"Research only",symbol:"XAUUSD",spreadMode:"PRICE",spreadPrice:spread.median,slippagePrice:0,commissionPerLot:0,commissionCurrency:"USD",commissionMode:"ROUND_TURN",lots:0.01}};
const integration=global.GoldGuardHistoricalIntegration,original=integration.analyze;
function gate(data,analysis){
 const x=global.GoldGuardDataAdapter.convertCandles(data.m15);if(!x.valid||x.candles.length<15)return false;
 const c=x.candles,cur=c[c.length-1],prev=c.slice(-11,-1),lo=Math.min(...prev.map(v=>v.low)),hi=Math.max(...prev.map(v=>v.high)),buy=analysis.result.status==="BUY";
 const depth=buy?lo-cur.low:cur.high-hi,trs=[];
 for(let i=Math.max(1,c.length-14);i<c.length;i++){const q=c[i],p=c[i-1];trs.push(Math.max(q.high-q.low,Math.abs(q.high-p.close),Math.abs(q.low-p.close)));}
 const atr=trs.reduce((a,v)=>a+v,0)/trs.length,depthAtr=depth/atr;
 const rejection=buy?(cur.close-lo)/depth:(hi-cur.close)/depth;
 const m5=global.GoldGuardDataAdapter.convertCandles(data.m5);if(!m5.valid||m5.candles.length<15)return false;
 const q=m5.candles,last=q[q.length-1],ranges=[];
 for(let i=Math.max(1,q.length-14);i<q.length;i++){const z=q[i],p=q[i-1];ranges.push(Math.max(z.high-z.low,Math.abs(z.high-p.close),Math.abs(z.low-p.close)));}
 const m5Atr=ranges.reduce((a,v)=>a+v,0)/ranges.length,body=Math.abs(last.close-last.open),aligned=buy?last.close>last.open:last.close<last.open;
 return Number.isFinite(depthAtr)&&depthAtr>=MIN_DEPTH_ATR&&Number.isFinite(rejection)&&rejection<=MAX_REJECTION&&m5Atr>0&&body/m5Atr>=MIN_M5_BODY_ATR&&aligned;
}
function replay(slip,candidate){
 const input=JSON.parse(JSON.stringify(base));input.executionCosts.slippagePrice=slip;let checked=0,rejected=0;
 integration.analyze=data=>{const a=original(data);if(!candidate||!a?.result||!["BUY","SELL"].includes(a.result.status))return a;checked++;if(gate(data,a))return a;rejected++;return {...a,status:"WAIT",reason:"Candidate V2 quality gate",result:{...a.result,status:"WAIT",reason:"Candidate V2 quality gate"}};};
 const r=global.GoldGuardBacktest.run(input);integration.analyze=original;assert.equal(r.valid,true,r.reason);
 const t=r.trades||[],w=t.filter(v=>v.outcome==="WIN"),l=t.filter(v=>v.outcome==="LOSS"),pos=w.reduce((s,v)=>s+v.rMultiple,0),neg=Math.abs(l.reduce((s,v)=>s+v.rMultiple,0)),pf=neg?pos/neg:(pos?null:0);
 return {signalsChecked:r.statistics.signalsChecked,trades:t.length,wins:w.length,losses:l.length,breakEven:t.length-w.length-l.length,winRatePercent:t.length?+(w.length/t.length*100).toFixed(2):0,profitFactorR:pf===null?null:+pf.toFixed(4),netR:+(pos-neg).toFixed(4),grossReturnPercent:r.grossReturnPercent,netReturnPercent:r.netReturnPercent,maxDrawdownPercent:r.maxDrawdownPercent,gateEvaluations:checked,gateRejections:rejected,tradeLog:t.map(v=>({direction:v.direction,signalTime:v.signalTime,outcome:v.outcome,rMultiple:v.rMultiple,exitReason:v.exitReason}))};
}
const baseline={},candidate={};
for(const s of SLIPPAGE){baseline[s]=replay(s,false);candidate[s]=replay(s,true);}
const stress=candidate["0.05"],verdict=stress.trades<8?"INCONCLUSIVE_TOO_FEW_TRADES":stress.wins<=stress.losses||!(stress.profitFactorR>1)||!(stress.netR>0)?"REJECT_CANDIDATE":"PROVISIONAL_PASS_REQUIRES_MORE_UNTOUCHED_WINDOWS";
const report={status:"PASSED",classification:"LOCKED_RESEARCH_CANDIDATE_ONLY_NOT_PRODUCTION_APPROVED",symbol:"XAUUSD",provider:"Dukascopy",rangeUtc:{fromInclusive:process.env.FROM_DATE||null,toExclusive:process.env.TO_DATE||null},frozenCandidate:{name:"M15_SWEEP_PLUS_M5_DISPLACEMENT_V2",minimumSweepDepthAtr:MIN_DEPTH_ATR,maximumRejectionRatio:MAX_REJECTION,minimumM5BodyAtr:MIN_M5_BODY_ATR,m15AtrMethod:"14 most recent closed M15 true ranges",m5AtrMethod:"14 most recent closed M5 true ranges",rejectionRatioMethod:"close-back-inside distance divided by sweep excursion",m5DisplacementMethod:"directional M5 candle body divided by 14-bar M5 ATR",thresholdSearchOnHoldout:false},baselineBySlippage:baseline,candidateBySlippage:candidate,candidateVerdictAt005Slippage:verdict,safeguards:{historicalOnly:true,productionEngineChanged:false,independentInputClonePerReplay:true,tickSpreadPerM5Candle:true,slippageStressPerSide:true,commissionIncluded:false,historicalNewsFilterApplied:false,executionReadiness:false,brokerPointSizeAssumed:false},interpretation:["Workflow success means data and calculation completed, not profitability.","Candidate thresholds are frozen; no optimization on holdout dates.","Reject unless wins exceed losses, profit factor exceeds 1 and net R is positive under 0.05 price-unit slippage per side.","A provisional pass still requires more untouched periods, verified news and broker costs, and demo forward testing."]};
fs.writeFileSync(path.join(dir,"candidate-v2-holdout-report.json"),JSON.stringify(report,null,2)+"\n");
const rows=SLIPPAGE.map(s=>{const a=baseline[s],c=candidate[s];return "| "+s+" | "+a.wins+"/"+a.losses+" | "+a.netR+" | "+c.wins+"/"+c.losses+" | "+c.netR+" | "+c.profitFactorR+" | "+c.maxDrawdownPercent+" |";});
const md=["# GoldGuard locked candidate V2 holdout","", "- Range UTC: "+report.rangeUtc.fromInclusive+" to "+report.rangeUtc.toExclusive+" (exclusive)","- Frozen candidate: M15 sweep depth >= 0.20 ATR, rejection ratio <= 1.50 and directional M5 body >= 0.50 ATR","- Verdict at 0.05 slippage per side: **"+verdict+"**","","| Slippage/side | Baseline W/L | Baseline net R | Candidate W/L | Candidate net R | Candidate PF | Candidate max DD % |","|---:|---:|---:|---:|---:|---:|---:|",...rows,"","Commission and historical news filter are not included. Actual tick-derived spread is used. No production changes; execution readiness remains false."].join("\n");
fs.writeFileSync(path.join(dir,"candidate-v2-holdout-report.md"),md+"\n");fs.appendFileSync(process.env.GITHUB_STEP_SUMMARY||path.join(dir,"candidate-v2-holdout-report.md"),md+"\n");
console.log("PASS: frozen candidate holdout research completed; verdict="+verdict);
for(const s of SLIPPAGE){const x=candidate[s];console.log("slippage "+s+": "+x.wins+"W/"+x.losses+"L, PF="+x.profitFactorR+", netR="+x.netR);}
