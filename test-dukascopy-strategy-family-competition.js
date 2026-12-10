"use strict";
const assert=require("node:assert/strict"),fs=require("node:fs"),path=require("node:path");
const NL="\n",dir=process.argv[2]||"dukascopy-strategy-competition",SLIPPAGE=[0,0.05,0.10],RISK=0.5,RR=2;
global.window=global;
const adapter=require("./dukascopy-adapter.js"),bridge=require("./dukascopy-historical-bridge.js");
require("./data-adapter.js");require("./execution-cost.js");require("./signal-engine.js");require("./historical-integration.js");require("./backtest-engine.js");
const read=(tf,side)=>adapter.normalizeCsv(fs.readFileSync(path.join(dir,`xauusd-${tf}-${side}.csv`),"utf8"),{timeframe:tf.toUpperCase(),side});
const bundle=adapter.buildBundle({h1Bid:read("h1","bid"),h1Ask:read("h1","ask"),m15Bid:read("m15","bid"),m15Ask:read("m15","ask"),m5Bid:read("m5","bid"),m5Ask:read("m5","ask")});
assert.equal(bundle.fullyAligned,true,"Bid/Ask candles must align and pass quote integrity");
const ticks=adapter.normalizeTickCsv(fs.readFileSync(path.join(dir,"xauusd-m5-ticks.csv"),"utf8"));
const spreadStats=adapter.summarizeSpread(ticks);
const converted=bridge.build(bundle,{m5Ticks:ticks,newsBlocked:false});
assert.equal(converted.valid,true);assert.equal(converted.quality.m5TickCoveragePercent,100);assert.equal(converted.quality.executionReadiness,false);
const base={...converted.data,executionCosts:{broker:"Dukascopy historical quote reference",account:"Research only",symbol:"XAUUSD",spreadMode:"PRICE",spreadPrice:spreadStats.median,slippagePrice:0,commissionPerLot:0,commissionCurrency:"USD",commissionMode:"ROUND_TURN",lots:0.01}};
const integration=global.GoldGuardHistoricalIntegration,original=integration.analyze;
function ema(c,n){if(c.length<n)return null;const k=2/(n+1);let v=c[0].close;for(let i=1;i<c.length;i++)v=c[i].close*k+v*(1-k);return v;}
function atr(c,n=14){if(c.length<n+1)return null;let s=0;for(let i=c.length-n;i<c.length;i++){const x=c[i],p=c[i-1];s+=Math.max(x.high-x.low,Math.abs(x.high-p.close),Math.abs(x.low-p.close));}return s/n;}
function bias(h){const fast=ema(h.slice(-100),20),slow=ema(h.slice(-100),50),prior=ema(h.slice(-100,-5),20),a=atr(h,14);if(!a||!fast||!slow||!prior)return null;const last=h[h.length-1];if(fast>slow&&last.close>fast&&fast>prior)return "BUY";if(fast<slow&&last.close<fast&&fast<prior)return "SELL";return null;}
function wait(reason){return {status:"WAIT",reason,result:{status:"WAIT",reason},mode:"HISTORICAL DATA ONLY"};}
function signal(direction,entry,stop,reason){const risk=Math.abs(entry-stop);if(!Number.isFinite(risk)||risk<=0)return wait("Invalid stop distance");return {status:direction,reason,result:{status:direction,symbol:"XAUUSD",entry,stopLoss:stop,takeProfit:direction==="BUY"?entry+RR*risk:entry-RR*risk,riskPercent:RISK,rewardRiskRatio:"1:2",execution:"MANUAL DEMO ONLY",strategyReason:reason},mode:"HISTORICAL DATA ONLY"};}
function trendPullback(data){
 const h=global.GoldGuardDataAdapter.convertCandles(data.h1),m=global.GoldGuardDataAdapter.convertCandles(data.m15),f=global.GoldGuardDataAdapter.convertCandles(data.m5);
 if(!h.valid||!m.valid||!f.valid)return wait("Invalid candles");
 const H=h.candles,M=m.candles,F=f.candles,dir=bias(H);if(!dir)return wait("No aligned H1 trend");
 const cur=M.at(-1),prev=M.at(-2),e=ema(M,20),ep=ema(M.slice(0,-1),20),a=atr(M,14);
 const pull=dir==="BUY"?prev.close<=ep&&cur.low<=e&&cur.close>e:prev.close>=ep&&cur.high>=e&&cur.close<e;
 if(!pull)return wait("No M15 EMA20 pullback reclaim");
 const last=F.at(-1),prior=F.at(-2),confirm=dir==="BUY"?last.close>last.open&&last.close>prior.high:last.close<last.open&&last.close<prior.low;
 if(!confirm)return wait("No M5 breakout confirmation");
 const stop=dir==="BUY"?Math.min(...M.slice(-5).map(x=>x.low)):Math.max(...M.slice(-5).map(x=>x.high)),risk=Math.abs(last.close-stop);
 if(!a||risk<0.25*a||risk>1.5*a)return wait("Stop outside ATR risk band");
 return signal(dir,last.close,stop,"H1 trend + M15 EMA20 pullback + M5 breakout");
}
function meanReversion(data){
 const h=global.GoldGuardDataAdapter.convertCandles(data.h1),m=global.GoldGuardDataAdapter.convertCandles(data.m15),f=global.GoldGuardDataAdapter.convertCandles(data.m5);
 if(!h.valid||!m.valid||!f.valid)return wait("Invalid candles");
 const H=h.candles,M=m.candles,F=f.candles,cur=M.at(-1),prev=M.at(-2),a=atr(M,14),hA=atr(H,14);
 if(!a||!hA)return wait("Insufficient ATR history");
 const hFast=ema(H.slice(-100),20),hSlow=ema(H.slice(-100),50),hPrior=ema(H.slice(-100,-5),20);
 if(!hFast||!hSlow||Math.abs(hFast-hSlow)/hA>0.65||Math.abs(hFast-hPrior)/hA>0.25)return wait("H1 not sufficiently range-bound");
 const window=M.slice(-20,-1),mean=window.reduce((s,x)=>s+x.close,0)/window.length;
 const variance=window.reduce((s,x)=>s+(x.close-mean)**2,0)/window.length,sd=Math.sqrt(variance);
 const lower=mean-2*sd,upper=mean+2*sd;
 const priorWindow=M.slice(-21,-1),pm=priorWindow.reduce((s,x)=>s+x.close,0)/priorWindow.length,ps=Math.sqrt(priorWindow.reduce((s,x)=>s+(x.close-pm)**2,0)/priorWindow.length);
 const prevLower=pm-2*ps,prevUpper=pm+2*ps;
 let dir=null;
 if(prev.close<prevLower&&cur.low<lower&&cur.close>lower)dir="BUY";
 if(prev.close>prevUpper&&cur.high>upper&&cur.close<upper)dir="SELL";
 if(!dir)return wait("No Bollinger outer-band rejection and re-entry");
 const last=F.at(-1),prior=F.at(-2),confirm=dir==="BUY"?last.close>last.open&&last.close>prior.high:last.close<last.open&&last.close<prior.low;
 if(!confirm)return wait("No M5 reversal confirmation");
 const stop=dir==="BUY"?Math.min(...M.slice(-5).map(x=>x.low)):Math.max(...M.slice(-5).map(x=>x.high)),risk=Math.abs(last.close-stop);
 if(risk<0.25*a||risk>1.5*a)return wait("Stop outside ATR risk band");
 return signal(dir,last.close,stop,"H1 range regime + M15 Bollinger rejection + M5 reversal");
}
function volatilityBreakout(data){
 const h=global.GoldGuardDataAdapter.convertCandles(data.h1),m=global.GoldGuardDataAdapter.convertCandles(data.m15),f=global.GoldGuardDataAdapter.convertCandles(data.m5);
 if(!h.valid||!m.valid||!f.valid)return wait("Invalid candles");
 const H=h.candles,M=m.candles,F=f.candles,dir=bias(H),cur=M.at(-1),prev=M.slice(-13,-1),a=atr(M,14);
 if(!dir||!a)return wait("No aligned H1 bias or ATR");
 const rangeHigh=Math.max(...prev.map(x=>x.high)),rangeLow=Math.min(...prev.map(x=>x.low)),width=rangeHigh-rangeLow;
 if(width>4*a)return wait("Pre-breakout range not compressed");
 const broke=dir==="BUY"?cur.close>rangeHigh+0.05*a&&M.at(-2).close<=rangeHigh:cur.close<rangeLow-0.05*a&&M.at(-2).close>=rangeLow;
 if(!broke)return wait("No confirmed M15 range breakout");
 const last=F.at(-1),prior=F.at(-2),confirm=dir==="BUY"?last.close>last.open&&last.close>prior.high:last.close<last.open&&last.close<prior.low;
 if(!confirm)return wait("No M5 breakout confirmation");
 const stop=dir==="BUY"?Math.min(...M.slice(-4).map(x=>x.low)):Math.max(...M.slice(-4).map(x=>x.high)),risk=Math.abs(last.close-stop);
 if(risk<0.25*a||risk>1.5*a)return wait("Stop outside ATR risk band");
 return signal(dir,last.close,stop,"H1 trend + compressed M15 range breakout + M5 confirmation");
}
const strategies={SMC_ICT_BASELINE:original,TREND_PULLBACK:trendPullback,MEAN_REVERSION:meanReversion,VOLATILITY_BREAKOUT:volatilityBreakout};
function replay(analyzer,slip){
 const input=JSON.parse(JSON.stringify(base));input.executionCosts.slippagePrice=slip;
 let r;
 try{integration.analyze=analyzer;r=global.GoldGuardBacktest.run(input);}
 finally{integration.analyze=original;}
 assert.equal(r.valid,true,r.reason);
 const t=r.trades||[],w=t.filter(x=>x.outcome==="WIN"),l=t.filter(x=>x.outcome==="LOSS"),winsR=w.reduce((s,x)=>s+x.rMultiple,0),lossR=Math.abs(l.reduce((s,x)=>s+x.rMultiple,0)),pf=lossR?winsR/lossR:(winsR?null:0);
 return {trades:t.length,wins:w.length,losses:l.length,breakEven:t.length-w.length-l.length,winRatePercent:t.length?+(w.length/t.length*100).toFixed(2):0,profitFactorR:pf===null?null:+pf.toFixed(4),priceCostAdjustedR:+(winsR-lossR).toFixed(4),commissionIncluded:false,commissionStatus:"UNVERIFIED_ZERO_PLACEHOLDER_NOT_INCLUDED",grossReturnPercent:r.grossReturnPercent,maxDrawdownPercent:r.maxDrawdownPercent,commissionTotal:r.executionCosts.commissionTotal,tradeLog:t.map(x=>({direction:x.direction,signalTime:x.signalTime,entryTime:x.entryTime,exitTime:x.exitTime,outcome:x.outcome,rMultiple:x.rMultiple,exitReason:x.exitReason}))};
}
const results={};for(const [name,fn] of Object.entries(strategies)){results[name]={};for(const s of SLIPPAGE)results[name][s]=replay(fn,s);}
const stress={};for(const name of Object.keys(strategies))stress[name]=results[name]["0.05"];
const report={status:"PASSED",classification:"STRATEGY_FAMILY_COMPARISON_RESEARCH_ONLY_NOT_PRODUCTION_APPROVED",symbol:"XAUUSD",provider:"Dukascopy",rangeUtc:{fromInclusive:process.env.FROM_DATE||null,toExclusive:process.env.TO_DATE||null},candles:{h1:converted.data.h1.length,m15:converted.data.m15.length,m5:converted.data.m5.length,ticks:ticks.length},spread:{median:spreadStats.median,p95:spreadStats.p95,p99:spreadStats.p99,max:spreadStats.max,m5CoveragePercent:converted.quality.m5TickCoveragePercent},fixedRules:{riskPercent:RISK,rewardRiskRatio:"1:2",entry:"next M5 candle open",spread:"per-M5 median of synchronized Dukascopy tick Ask-Bid spreads",slippagePricePerSide:[0,0.05,0.10],commissionPerLot:0,commissionIncludedInPerformance:false,commissionStatus:"UNVERIFIED_ZERO_PLACEHOLDER_NOT_INCLUDED",commissionNote:"Zero commission is a placeholder; not verified or deducted.",newsFilter:"Not applied; historical event data not connected",stopPolicy:"Backtest Engine V1.3 conservative SL-first and gap handling",thresholdOptimizationOnTestPeriods:false},strategies:results,safeguards:{productionSignalEngineChanged:false,independentDeepClonePerReplay:true,executionReadiness:false,manualMt5Only:true,newsBlockedAssumption:false,allStrategiesUseSameHistoricalBarsAndCostInputs:true}};
fs.writeFileSync(path.join(dir,"strategy-family-comparison.json"),JSON.stringify(report,null,2)+NL);
const order=Object.keys(strategies),rows=order.map(n=>{const x=stress[n];return "| "+n+" | "+x.trades+" | "+x.wins+" | "+x.losses+" | "+x.winRatePercent+"% | "+x.profitFactorR+" | "+x.priceCostAdjustedR+"R | "+x.maxDrawdownPercent+"% |";});
const md=["# GoldGuard XAUUSD strategy-family comparison","", "- UTC range: "+report.rangeUtc.fromInclusive+" inclusive to "+report.rangeUtc.toExclusive+" exclusive","- Dukascopy M5 tick spread coverage: "+converted.quality.m5TickCoveragePercent+"%","- All strategies: 0.5% risk, 1:2 target, 0.05 price-unit adverse slippage per side","- Entries: next M5 open; conservative SL-first/gap handling","","| Strategy | Trades | Wins | Losses | Win rate | Profit factor | Net R | Max DD |","|---|---:|---:|---:|---:|---:|---:|---:|",...rows,"","**Limitations:** commission is zero/unverified and not deducted; historical news filter unavailable; Dukascopy is not Exness execution; no production engine change; no strategy is approved from one window."].join(NL);
fs.writeFileSync(path.join(dir,"strategy-family-comparison.md"),md+NL);fs.appendFileSync(process.env.GITHUB_STEP_SUMMARY||path.join(dir,"strategy-family-comparison.md"),md+NL);
console.log("PASS: all four strategy families evaluated with identical data and cost assumptions.");
for(const n of order){const x=stress[n];console.log(n+": "+x.wins+"W/"+x.losses+"L, PF="+x.profitFactorR+", priceCostAdjustedR="+x.priceCostAdjustedR);}
