"use strict";
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const dir = process.argv[2] || "dukascopy-window";
global.window = global;
const dukascopy = require("./dukascopy-adapter.js");
const bridge = require("./dukascopy-historical-bridge.js");
require("./data-adapter.js");
require("./execution-cost.js");
require("./signal-engine.js");
require("./historical-integration.js");
require("./backtest-engine.js");

function load(tf, side) {
  return dukascopy.normalizeCsv(fs.readFileSync(path.join(dir, `xauusd-${tf}-${side}.csv`), "utf8"), {
    timeframe: tf.toUpperCase(), side
  });
}
const bundle = dukascopy.buildBundle({
  h1Bid: load("h1","bid"), h1Ask: load("h1","ask"),
  m15Bid: load("m15","bid"), m15Ask: load("m15","ask"),
  m5Bid: load("m5","bid"), m5Ask: load("m5","ask")
});
assert.equal(bundle.fullyAligned, true);
const ticks = dukascopy.normalizeTickCsv(fs.readFileSync(path.join(dir,"xauusd-m5-ticks.csv"),"utf8"));
const spread = dukascopy.summarizeSpread(ticks);
const bridged = bridge.build(bundle,{m5Ticks:ticks,newsBlocked:false});
assert.equal(bridged.valid,true);
assert.equal(bridged.quality.m5TickCoveragePercent,100);

const input = {
  ...bridged.data,
  executionCosts: {
    broker:"Dukascopy historical quote reference",
    account:"Historical research only",
    symbol:"XAUUSD",
    spreadMode:"PRICE",
    spreadPrice:spread.median,
    slippagePrice:0,
    commissionPerLot:0,
    commissionCurrency:"USD",
    commissionMode:"ROUND_TURN",
    lots:0.01
  }
};
const integration=global.GoldGuardHistoricalIntegration;
const originalAnalyze=integration.analyze;
const diagnostics=[];
function ema(candles,period) {
  const k=2/(period+1); let v=candles[0].close;
  for(let i=1;i<candles.length;i++) v=candles[i].close*k+v*(1-k);
  return v;
}
function atr(candles,n=14) {
  const vals=[];
  for(let i=Math.max(1,candles.length-n);i<candles.length;i++) {
    const c=candles[i],p=candles[i-1];
    vals.push(Math.max(c.high-c.low,Math.abs(c.high-p.close),Math.abs(c.low-p.close)));
  }
  return vals.length?vals.reduce((a,b)=>a+b,0)/vals.length:null;
}
integration.analyze=function(data) {
  const analysis=originalAnalyze(data);
  if(!analysis?.result || !["BUY","SELL"].includes(analysis.result.status)) return analysis;
  const h1Result=global.GoldGuardDataAdapter.convertCandles(data.h1);
  const m15Result=global.GoldGuardDataAdapter.convertCandles(data.m15);
  const m5Result=global.GoldGuardDataAdapter.convertCandles(data.m5);
  if(!h1Result.valid||!m15Result.valid||!m5Result.valid) throw new Error("Cannot normalize candles for signal diagnostics");
  const h1=h1Result.candles,m15=m15Result.candles,m5=m5Result.candles;
  const direction=analysis.result.status;
  const cur=m15[m15.length-1],prev=m15.slice(-11,-1);
  const pLow=Math.min(...prev.map(c=>c.low)),pHigh=Math.max(...prev.map(c=>c.high));
  const sweepDepth=direction==="BUY"?pLow-cur.low:cur.high-pHigh;
  const m15Atr=atr(m15);
  const h1Atr=atr(h1);
  const m5Atr=atr(m5);
  const fast=ema(h1,20),slow=ema(h1,50);
  const fastPrev=ema(h1.slice(0,-5),20);
  const m5c=m5[m5.length-1],m5p=m5[m5.length-2];
  const m5Range=m5c.high-m5c.low;
  const body=Math.abs(m5c.close-m5c.open);
  const breakout=direction==="BUY"?m5c.close-m5p.high:m5p.low-m5c.close;
  const rejection=direction==="BUY"
    ? (pLow-cur.low)>0?(cur.close-pLow)/(pLow-cur.low):null
    : (cur.high-pHigh)>0?(pHigh-cur.close)/(cur.high-pHigh):null;
  const ts=cur.timestamp;
  diagnostics.push({
    signalTime:m5c.timestamp,
    direction,
    utcHour:new Date(ts).getUTCHours(),
    h1Bias:direction==="BUY"?"BULLISH":"BEARISH",
    h1EmaGapAtr:h1Atr?Math.abs(fast-slow)/h1Atr:null,
    h1FastEmaSlope5Atr:h1Atr?(fast-fastPrev)/h1Atr:null,
    m15SweepDepthAtr:m15Atr?sweepDepth/m15Atr:null,
    m15RejectionRatio:rejection,
    m5BodyToRange:m5Range>0?body/m5Range:null,
    m5BreakoutAtr:m5Atr?breakout/m5Atr:null
  });
  return analysis;
};
const result=global.GoldGuardBacktest.run(input);
integration.analyze=originalAnalyze;
assert.equal(result.valid,true,result.reason);
function timeKey(value) {
  const ms = typeof value === "number" ? value : Date.parse(value);
  return Number.isFinite(ms) ? String(ms) : String(value);
}
const byTime=new Map(diagnostics.map(x=>[timeKey(x.signalTime),x]));
const joined=result.trades.map(t=>({...byTime.get(timeKey(t.signalTime)),signalTime:t.signalTime,outcome:t.outcome,rMultiple:t.rMultiple,direction:t.direction,exitReason:t.exitReason}));
const orphan=joined.filter(x=>x.m15SweepDepthAtr===undefined);
if(orphan.length) {
  const sample = result.trades.slice(0,3).map(t=>({tradeTime:t.signalTime,tradeKey:timeKey(t.signalTime)}));
  const signalSample = diagnostics.slice(0,3).map(x=>({signalTime:x.signalTime,signalKey:timeKey(x.signalTime)}));
  throw new Error("Trade-to-signal diagnostics join failed for "+orphan.length+" trades. Trade samples: "+JSON.stringify(sample)+"; signal samples: "+JSON.stringify(signalSample));
}
function average(rows,key) {
 const a=rows.map(x=>x[key]).filter(Number.isFinite);
 return a.length?Number((a.reduce((s,v)=>s+v,0)/a.length).toFixed(4)):null;
}
const wins=joined.filter(x=>x.outcome==="WIN"),losses=joined.filter(x=>x.outcome==="LOSS");
const summary={
  status:"PASSED",
  classification:"HISTORICAL_TRADE_FEATURE_DIAGNOSTICS_ONLY",
  rangeUtc:{fromInclusive:process.env.FROM_DATE||null,toExclusive:process.env.TO_DATE||null},
  baseline:{signalsChecked:result.statistics.signalsChecked,trades:result.totalTrades,wins:result.statistics.wins,losses:result.statistics.losses,winRatePercent:result.winRatePercent,grossReturnPercent:result.grossReturnPercent,maxDrawdownPercent:result.maxDrawdownPercent},
  featureAverages:{
    wins:Object.fromEntries(["h1EmaGapAtr","h1FastEmaSlope5Atr","m15SweepDepthAtr","m15RejectionRatio","m5BodyToRange","m5BreakoutAtr"].map(k=>[k,average(wins,k)])),
    losses:Object.fromEntries(["h1EmaGapAtr","h1FastEmaSlope5Atr","m15SweepDepthAtr","m15RejectionRatio","m5BodyToRange","m5BreakoutAtr"].map(k=>[k,average(losses,k)]))
  },
  trades:joined,
  safeguards:{historicalOnly:true,newsFilterApplied:false,slippageModeled:false,commissionIncludedInEquity:false,brokerPointSizeAssumed:false,executionReadiness:false}
};
fs.writeFileSync(path.join(dir,"signal-feature-diagnostics.json"),JSON.stringify(summary,null,2)+"\n");
const keys=["h1EmaGapAtr","h1FastEmaSlope5Atr","m15SweepDepthAtr","m15RejectionRatio","m5BodyToRange","m5BreakoutAtr"];
const md=[
 "# GoldGuard signal feature diagnostics",
 "",
 "- Range UTC: "+summary.rangeUtc.fromInclusive+" to "+summary.rangeUtc.toExclusive+" (exclusive)",
 "- Trades: "+joined.length+"; wins: "+wins.length+"; losses: "+losses.length,
 "",
 "| Feature | Winning trades avg | Losing trades avg |",
 "|---|---:|---:|",
 ...keys.map(k=>"| "+k+" | "+summary.featureAverages.wins[k]+" | "+summary.featureAverages.losses[k]+" |"),
 "",
 "Feature averages are descriptive only; small samples do not establish predictive power.",
 "No strategy parameters were changed. Historical-only; no news filter, slippage, commission conversion, or live execution."
].join("\n");
fs.writeFileSync(path.join(dir,"signal-feature-diagnostics.md"),md+"\n");
fs.appendFileSync(process.env.GITHUB_STEP_SUMMARY||path.join(dir,"signal-feature-diagnostics.md"),md+"\n");
console.log("PASS: signal-to-trade feature diagnostics generated for "+joined.length+" closed trades.");
