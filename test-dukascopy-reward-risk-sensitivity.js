"use strict";
const assert=require("node:assert/strict"),fs=require("node:fs"),path=require("node:path"),vm=require("node:vm");
const dir=process.argv[2]||"dukascopy-candidate-v2";
const MIN_DEPTH_ATR=0.20,MAX_REJECTION=5.0;
const SLIPPAGE=[0,0.05,0.10],REWARD_RISK=[0.5,0.75,1.0,1.5,2.0];
global.window=global;
const d=require("./dukascopy-adapter.js"),b=require("./dukascopy-historical-bridge.js");
require("./data-adapter.js");require("./execution-cost.js");require("./signal-engine.js");require("./historical-integration.js");
const engineSource=fs.readFileSync(path.join(__dirname,"backtest-engine.js"),"utf8");
const load=(tf,side)=>d.normalizeCsv(fs.readFileSync(path.join(dir,`xauusd-${tf}-${side}.csv`),"utf8"),{timeframe:tf.toUpperCase(),side});
const bundle=d.buildBundle({h1Bid:load("h1","bid"),h1Ask:load("h1","ask"),m15Bid:load("m15","bid"),m15Ask:load("m15","ask"),m5Bid:load("m5","bid"),m5Ask:load("m5","ask")});
assert.equal(bundle.fullyAligned,true,"Bid/Ask candle bundle must be fully aligned");
const tickPath=path.join(dir,"xauusd-m5-ticks.csv");
const ticks=d.normalizeTickCsv(fs.readFileSync(tickPath,"utf8")),spread=d.summarizeSpread(ticks);
const bridge=b.build(bundle,{m5Ticks:ticks,newsBlocked:false});
assert.equal(bridge.valid,true,bridge.reason||"Historical bridge must be valid");
assert.equal(bridge.quality.m5TickCoveragePercent,100,"Every M5 candle must have synchronized tick spread");
assert.equal(bridge.quality.executionReadiness,false,"Research replay must never become execution-ready");
const base={...bridge.data,executionCosts:{broker:"Dukascopy historical quote reference",account:"Research only",symbol:"XAUUSD",spreadMode:"PRICE",spreadPrice:spread.median,slippagePrice:0,commissionPerLot:0,commissionCurrency:"USD",commissionMode:"ROUND_TURN",lots:0.01}};
const integration=global.GoldGuardHistoricalIntegration,original=integration.analyze;
function gate(data,analysis){
 const x=global.GoldGuardDataAdapter.convertCandles(data.m15);if(!x.valid||x.candles.length<15)return false;
 const c=x.candles,cur=c[c.length-1],prev=c.slice(-11,-1),lo=Math.min(...prev.map(v=>v.low)),hi=Math.max(...prev.map(v=>v.high)),buy=analysis.result.status==="BUY";
 const depth=buy?lo-cur.low:cur.high-hi,trs=[];
 for(let i=Math.max(1,c.length-14);i<c.length;i++){const q=c[i],p=c[i-1];trs.push(Math.max(q.high-q.low,Math.abs(q.high-p.close),Math.abs(q.low-p.close)));}
 const atr=trs.reduce((a,v)=>a+v,0)/trs.length,depthAtr=depth/atr;
 const rejection=buy?(cur.close-lo)/depth:(hi-cur.close)/depth;
 return Number.isFinite(depthAtr)&&depthAtr>=MIN_DEPTH_ATR&&Number.isFinite(rejection)&&rejection<=MAX_REJECTION;
}
function replay(slip,useCandidate,rr){
 const replacement="const REWARD_RISK_RATIO = "+rr+";";
 const pattern=/const REWARD_RISK_RATIO = 2;/g;
 const matches=engineSource.match(pattern)||[];
 assert.equal(matches.length,1,"Expected exactly one fixed reward-risk constant in backtest engine");
 const source=engineSource.replace(pattern,replacement);
 const context={window:global,console};
 vm.runInNewContext(source,context,{filename:"backtest-engine-rr-"+rr+".js"});
 const engine=context.window.GoldGuardBacktest;
 assert.equal(engine.rewardRiskRatio,undefined);
 const input=JSON.parse(JSON.stringify(base));input.executionCosts.slippagePrice=slip;
 let checked=0,rejected=0;
 integration.analyze=data=>{
  const a=original(data);
  if(!useCandidate||!a?.result||!["BUY","SELL"].includes(a.result.status))return a;
  checked++;
  if(gate(data,a))return a;
  rejected++;
  return {...a,status:"WAIT",reason:"Frozen V3 M15 sweep-quality gate",result:{...a.result,status:"WAIT",reason:"Frozen V3 M15 sweep-quality gate"}};
 };
 try{
  const r=engine.run(input);assert.equal(r.valid,true,r.reason);
  const t=r.trades||[],w=t.filter(v=>v.outcome==="WIN"),l=t.filter(v=>v.outcome==="LOSS"),be=t.filter(v=>v.outcome==="BREAK_EVEN");
  const grossWins=w.reduce((s,v)=>s+v.rMultiple,0),grossLoss=Math.abs(l.reduce((s,v)=>s+v.rMultiple,0));
  const pf=grossLoss?grossWins/grossLoss:(grossWins?null:0);
  const netR=grossWins-grossLoss;
  return {rewardRisk:rr,slippagePerSide:slip,signalsChecked:r.statistics.signalsChecked,trades:t.length,wins:w.length,losses:l.length,breakEven:be.length,winRatePercent:t.length?+(w.length/t.length*100).toFixed(2):0,expectancyR:t.length?+(netR/t.length).toFixed(4):0,profitFactorR:pf===null?null:+pf.toFixed(4),grossNetR:+netR.toFixed(4),grossReturnPercent:r.grossReturnPercent,netReturnPercent:r.netReturnPercent,maxDrawdownPercent:r.maxDrawdownPercent,commissionTotal:r.executionCosts.commissionTotal,commissionIncludedInEquity:r.executionCosts.commissionIncludedInEquity,gateEvaluations:checked,gateRejections:rejected,tradeLog:t.map(v=>({direction:v.direction,signalTime:v.signalTime,outcome:v.outcome,rMultiple:v.rMultiple,exitReason:v.exitReason}))};
 }finally{integration.analyze=original;}
}
const results=[];
for(const rr of REWARD_RISK){
 for(const slip of SLIPPAGE){
  const baseline=replay(slip,false,rr),candidate=replay(slip,true,rr);
  results.push({rewardRisk:rr,slippagePerSide:slip,baseline,candidate});
 }
}
const focus=results.filter(x=>x.slippagePerSide===0.05);
const report={status:"COMPLETED_RESEARCH_ONLY",classification:"FIXED_REWARD_RISK_SENSITIVITY_NOT_PRODUCTION_APPROVED",symbol:"XAUUSD",provider:"Dukascopy historical quote reference",rangeUtc:{fromInclusive:process.env.FROM_DATE||null,toExclusive:process.env.TO_DATE||null},frozenCandidate:{name:"M15_SWEEP_DEPTH_AND_REJECTION_V3",minimumSweepDepthAtr:MIN_DEPTH_ATR,maximumRejectionRatio:MAX_REJECTION,atrMethod:"14 most recent closed M15 true ranges",thresholdSearchOnHoldout:false},rewardRiskProfiles:REWARD_RISK,slippagePerSideScenarios:SLIPPAGE,results,decisionAt005Slippage:focus.map(x=>({rewardRisk:x.rewardRisk,baseline:{trades:x.baseline.trades,wins:x.baseline.wins,losses:x.baseline.losses,winRatePercent:x.baseline.winRatePercent,expectancyR:x.baseline.expectancyR,profitFactorR:x.baseline.profitFactorR,grossNetR:x.baseline.grossNetR,maxDrawdownPercent:x.baseline.maxDrawdownPercent},candidate:{trades:x.candidate.trades,wins:x.candidate.wins,losses:x.candidate.losses,winRatePercent:x.candidate.winRatePercent,expectancyR:x.candidate.expectancyR,profitFactorR:x.candidate.profitFactorR,grossNetR:x.candidate.grossNetR,maxDrawdownPercent:x.candidate.maxDrawdownPercent}})),safeguards:{historicalOnly:true,productionEngineChanged:false,independentEngineContextPerRewardRisk:true,independentInputClonePerReplay:true,tickSpreadPerM5Candle:true,slippageStressPerSide:true,commissionIncluded:false,commissionConfiguredAsZero:true,historicalNewsFilterApplied:false,newsFlagConstantFalse:true,executionReadiness:false,brokerPointSizeAssumed:false},limitations:["Workflow completion means calculations completed, not that a strategy is profitable.","Dukascopy quote history is not a verified Exness fill model.","Commission is set to zero and not deducted; results are not fully net of all trading costs.","The historical news flag is constant false; this test does not validate a news filter.","A reward-risk profile must not be selected solely by win rate; require positive expectancy, profit factor above 1, bounded drawdown, adequate trade count and repeatability across untouched windows."]};
fs.writeFileSync(path.join(dir,"reward-risk-sensitivity-report.json"),JSON.stringify(report,null,2)+"\n");
const rows=focus.map(x=>"| 1:"+x.rewardRisk+" | "+x.baseline.wins+"/"+x.baseline.losses+" | "+x.baseline.expectancyR+" | "+x.baseline.profitFactorR+" | "+x.candidate.wins+"/"+x.candidate.losses+" | "+x.candidate.expectancyR+" | "+x.candidate.profitFactorR+" | "+x.candidate.maxDrawdownPercent+" |");
const md=["# GoldGuard fixed reward-to-risk sensitivity","", "- Range UTC: "+report.rangeUtc.fromInclusive+" to "+report.rangeUtc.toExclusive+" (exclusive)","- Frozen V3 filter: sweep depth >= 0.20 ATR and rejection ratio <= 5.00","- Comparison uses the same historical signal logic at each fixed target; slippage stress is applied per side.","","| Target | Baseline W/L | Baseline expectancy R | Baseline PF | V3 W/L | V3 expectancy R | V3 PF | V3 max DD % |","|---:|---:|---:|---:|---:|---:|---:|---:|",...rows,"","Commission is set to zero and is not deducted; these are not fully net results. Historical news is not validated. Dukascopy is not an Exness execution guarantee. Research only; no production strategy changes."].join("\n");
fs.writeFileSync(path.join(dir,"reward-risk-sensitivity-report.md"),md+"\n");
if(process.env.GITHUB_STEP_SUMMARY)fs.appendFileSync(process.env.GITHUB_STEP_SUMMARY,md+"\n");
console.log("PASS: fixed reward-risk sensitivity completed for "+REWARD_RISK.length+" targets and "+SLIPPAGE.length+" slippage scenarios.");
for(const x of focus)console.log("1:"+x.rewardRisk+" | baseline "+x.baseline.wins+"W/"+x.baseline.losses+"L expR="+x.baseline.expectancyR+" PF="+x.baseline.profitFactorR+" | V3 "+x.candidate.wins+"W/"+x.candidate.losses+"L expR="+x.candidate.expectancyR+" PF="+x.candidate.profitFactorR+" DD="+x.candidate.maxDrawdownPercent);
