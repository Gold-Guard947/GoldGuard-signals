"use strict";
const assert=require("node:assert/strict"),fs=require("node:fs"),path=require("node:path");
const NL=String.fromCharCode(10),dir=process.argv[2]||"dukascopy-v3";
const SLIPPAGE=[0,0.05,0.10],RISK_PERCENT=0.5,RR=2;
global.window=global;
const d=require("./dukascopy-adapter.js"),b=require("./dukascopy-historical-bridge.js");
require("./data-adapter.js");require("./execution-cost.js");require("./signal-engine.js");require("./historical-integration.js");require("./backtest-engine.js");
const load=(tf,side)=>d.normalizeCsv(fs.readFileSync(path.join(dir,`xauusd-${tf}-${side}.csv`),"utf8"),{timeframe:tf.toUpperCase(),side});
const bundle=d.buildBundle({h1Bid:load("h1","bid"),h1Ask:load("h1","ask"),m15Bid:load("m15","bid"),m15Ask:load("m15","ask"),m5Bid:load("m5","bid"),m5Ask:load("m5","ask")});
assert.equal(bundle.fullyAligned,true,"Bid/Ask data must align");
const ticks=d.normalizeTickCsv(fs.readFileSync(path.join(dir,"xauusd-m5-ticks.csv"),"utf8")),spread=d.summarizeSpread(ticks);
const bridged=b.build(bundle,{m5Ticks:ticks,newsBlocked:false});
assert.equal(bridged.valid,true);assert.equal(bridged.quality.m5TickCoveragePercent,100);assert.equal(bridged.quality.executionReadiness,false);
const base={...bridged.data,executionCosts:{broker:"Dukascopy historical quote reference",account:"Historical research only",symbol:"XAUUSD",spreadMode:"PRICE",spreadPrice:spread.median,slippagePrice:0,commissionPerLot:0,commissionCurrency:"USD",commissionMode:"ROUND_TURN",lots:0.01}};
const integration=global.GoldGuardHistoricalIntegration,original=integration.analyze;
function ema(candles,n){const k=2/(n+1);let v=candles[0].close;for(let i=1;i<candles.length;i++)v=candles[i].close*k+v*(1-k);return v;}
function tr(c,p){return Math.max(c.high-c.low,Math.abs(c.high-p.close),Math.abs(c.low-p.close));}
function analyzeV3(data){
 if(!data||data.newsBlocked!==false)return {status:"WAIT",reason:"News state not clear",result:{status:"WAIT",reason:"News state not clear"},mode:"HISTORICAL DATA ONLY"};
 const H=global.GoldGuardDataAdapter.convertCandles(data.h1),M=global.GoldGuardDataAdapter.convertCandles(data.m15),F=global.GoldGuardDataAdapter.convertCandles(data.m5);
 if(!H.valid||!M.valid||!F.valid||H.candles.length<55||M.candles.length<25||F.candles.length<3)return {status:"WAIT",reason:"Insufficient validated candles",result:{status:"WAIT",reason:"Insufficient validated candles"},mode:"HISTORICAL DATA ONLY"};
 const h=H.candles,m=M.candles,f=F.candles;
 const hFast=ema(h,20),hSlow=ema(h,50),hFastPrior=ema(h.slice(0,-5),20),hClose=h[h.length-1].close;
 let direction=null;
 if(hFast>hSlow&&hClose>hFast&&hFast>hFastPrior)direction="BUY";
 if(hFast<hSlow&&hClose<hFast&&hFast<hFastPrior)direction="SELL";
 if(!direction)return {status:"WAIT",reason:"No aligned H1 trend and EMA slope",result:{status:"WAIT",reason:"No aligned H1 trend and EMA slope"},mode:"HISTORICAL DATA ONLY"};
 const current=m[m.length-1],previous=m[m.length-2],mEma=ema(m,20),mEmaPrior=ema(m.slice(0,-1),20);
 const pullback=direction==="BUY"
   ? previous.close<=mEmaPrior&&current.low<=mEma&&current.close>mEma
   : previous.close>=mEmaPrior&&current.high>=mEma&&current.close<mEma;
 if(!pullback)return {status:"WAIT",reason:"No M15 EMA20 pullback reclaim",result:{status:"WAIT",reason:"No M15 EMA20 pullback reclaim"},mode:"HISTORICAL DATA ONLY"};
 const last=f[f.length-1],prior=f[f.length-2];
 const confirm=direction==="BUY"
   ? last.close>last.open&&last.close>prior.high
   : last.close<last.open&&last.close<prior.low;
 if(!confirm)return {status:"WAIT",reason:"No M5 breakout confirmation",result:{status:"WAIT",reason:"No M5 breakout confirmation"},mode:"HISTORICAL DATA ONLY"};
 const atrValues=[];
 for(let i=Math.max(1,m.length-14);i<m.length;i++)atrValues.push(tr(m[i],m[i-1]));
 const atr=atrValues.reduce((s,v)=>s+v,0)/atrValues.length;
 const swing=m.slice(-5);
 const stop=direction==="BUY"?Math.min(...swing.map(c=>c.low)):Math.max(...swing.map(c=>c.high));
 const entry=last.close,risk=Math.abs(entry-stop);
 if(!(atr>0&&risk>=0.25*atr&&risk<=1.5*atr))return {status:"WAIT",reason:"M15 swing stop outside 0.25–1.50 ATR risk band",result:{status:"WAIT",reason:"M15 swing stop outside 0.25–1.50 ATR risk band"},mode:"HISTORICAL DATA ONLY"};
 const takeProfit=direction==="BUY"?entry+RR*risk:entry-RR*risk;
 const result={status:direction,symbol:"XAUUSD",entry,stopLoss:stop,takeProfit,riskPercent:RISK_PERCENT,rewardRiskRatio:"1:2",h1Bias:direction==="BUY"?"BULLISH":"BEARISH",m15PullbackReclaim:true,m5Confirmation:true,newsBlocked:false,execution:"MANUAL DEMO ONLY",strategyVersion:"TREND_PULLBACK_V3"};
 return {status:direction,result,mode:"HISTORICAL DATA ONLY",symbol:"XAUUSD"};
}
function metrics(r){
 const t=r.trades||[],w=t.filter(x=>x.outcome==="WIN"),l=t.filter(x=>x.outcome==="LOSS");
 const winR=w.reduce((s,x)=>s+x.rMultiple,0),lossR=Math.abs(l.reduce((s,x)=>s+x.rMultiple,0));
 const pf=lossR?winR/lossR:(winR?null:0);
 return {signalsChecked:r.statistics.signalsChecked,trades:t.length,wins:w.length,losses:l.length,breakEven:t.length-w.length-l.length,winRatePercent:t.length?+(w.length/t.length*100).toFixed(2):0,profitFactorR:pf===null?null:+pf.toFixed(4),netR:+(winR-lossR).toFixed(4),grossReturnPercent:r.grossReturnPercent,netReturnPercent:r.netReturnPercent,maxDrawdownPercent:r.maxDrawdownPercent,tradeLog:t.map(x=>({direction:x.direction,signalTime:x.signalTime,outcome:x.outcome,rMultiple:x.rMultiple,exitReason:x.exitReason}))};
}
function replay(slip,useV3){
 const input=JSON.parse(JSON.stringify(base));input.executionCosts.slippagePrice=slip;
 integration.analyze=useV3?analyzeV3:original;
 const r=global.GoldGuardBacktest.run(input);integration.analyze=original;assert.equal(r.valid,true,r.reason);
 return metrics(r);
}
const baseline={},candidate={};
for(const s of SLIPPAGE){baseline[s]=replay(s,false);candidate[s]=replay(s,true);}
const stress=candidate["0.05"],verdict=stress.trades<8?"INCONCLUSIVE_TOO_FEW_TRADES":stress.wins<=stress.losses||!(stress.profitFactorR>1)||!(stress.netR>0)?"REJECT_CANDIDATE":"PROVISIONAL_PASS_REQUIRES_MORE_UNTOUCHED_WINDOWS";
const report={status:"PASSED",classification:"ALTERNATIVE_STRATEGY_RESEARCH_ONLY_NOT_PRODUCTION_APPROVED",symbol:"XAUUSD",provider:"Dukascopy",rangeUtc:{fromInclusive:process.env.FROM_DATE||null,toExclusive:process.env.TO_DATE||null},strategy:{name:"TREND_PULLBACK_CONTINUATION_V3",h1:"EMA20/EMA50 alignment, close beyond EMA20 and positive/negative EMA20 slope over five closed H1 bars",m15:"EMA20 pullback touch and close reclaim with prior close on the other side",m5:"directional candle closes beyond previous M5 high/low",stop:"last five closed M15 swing extreme",stopBand:"0.25 to 1.50 M15 ATR14",target:"2R",riskPercent:RISK_PERCENT,parameterSearch:false},baselineBySlippage:baseline,candidateBySlippage:candidate,candidateVerdictAt005Slippage:verdict,safeguards:{historicalOnly:true,productionSignalEngineChanged:false,independentInputClonePerReplay:true,actualSynchronizedTickSpreadPerM5Candle:true,slippageStressPerSide:true,commissionIncluded:false,historicalNewsFilterApplied:false,executionReadiness:false,brokerPointSizeAssumed:false},interpretation:["This is a new research hypothesis, not a claim of a proven profitable strategy.","The fixed rules are evaluated as written; no parameter sweep or tuning is performed on these windows.","A green workflow indicates valid calculations, not a profitable strategy.","Candidate must have more wins than losses, profit factor above 1 and positive net R under 0.05 adverse slippage per side; low trade counts are inconclusive.","Even a provisional pass requires further chronological holdout testing, verified news controls, broker-specific costs and demo forward testing."]};
fs.writeFileSync(path.join(dir,"trend-pullback-v3-report.json"),JSON.stringify(report,null,2)+NL);
const rows=SLIPPAGE.map(s=>{const a=baseline[s],c=candidate[s];return "| "+s+" | "+a.wins+"/"+a.losses+" | "+a.netR+" | "+c.wins+"/"+c.losses+" | "+c.netR+" | "+c.profitFactorR+" | "+c.maxDrawdownPercent+" |";});
const md=["# GoldGuard alternative trend-pullback V3 research","", "- Range UTC: "+report.rangeUtc.fromInclusive+" to "+report.rangeUtc.toExclusive+" (exclusive)","- Candidate: H1 trend + M15 EMA20 pullback reclaim + M5 breakout","- Fixed target: 1:2; risk: 0.5%","- Verdict at 0.05 slippage per side: **"+verdict+"**","","| Slippage/side | Baseline W/L | Baseline net R | V3 W/L | V3 net R | V3 PF | V3 max DD % |","|---:|---:|---:|---:|---:|---:|---:|",...rows,"","Commission and historical news filter are not included. Actual synchronized tick spread is used. No production changes; execution readiness remains false."].join(NL);
fs.writeFileSync(path.join(dir,"trend-pullback-v3-report.md"),md+NL);fs.appendFileSync(process.env.GITHUB_STEP_SUMMARY||path.join(dir,"trend-pullback-v3-report.md"),md+NL);
console.log("PASS: alternative V3 research completed; verdict="+verdict);
for(const s of SLIPPAGE){const x=candidate[s];console.log("slippage "+s+": "+x.wins+"W/"+x.losses+"L, PF="+x.profitFactorR+", netR="+x.netR);}
