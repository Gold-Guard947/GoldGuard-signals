/* GoldGuard Liquidity Precision (GLP) V1 — RESEARCH CANDIDATE
 * Closed candles only. Manual demo research only. Never places orders.
 */
(function (root) {
"use strict";
const VERSION="GLP-1.0.1";
const DEFAULTS=Object.freeze({riskPercent:0.5,targetR:1.5,minSweepAtr:0.20,maxRejectionRatio:5,minDisplacementAtr:0.50});
const finite=Number.isFinite;
function wait(reason,extra){return Object.assign({status:"WAIT",strategy:"GLP",version:VERSION,reason,entry:null,stopLoss:null,takeProfit:null,riskPercent:0,execution:"MANUAL DEMO ONLY",researchOnly:true},extra||{});}
function valid(a,n){return Array.isArray(a)&&a.length>=n&&a.every(c=>c&&[c.open,c.high,c.low,c.close].every(finite)&&c.high>=Math.max(c.open,c.close)&&c.low<=Math.min(c.open,c.close)&&c.high>=c.low);}
function ema(a,n){const k=2/(n+1);let v=a[0].close;for(let i=1;i<a.length;i++)v=a[i].close*k+v*(1-k);return v;}
function atr(a,n){if(a.length<n+1)return NaN;const tr=[];for(let i=1;i<a.length;i++){const p=a[i-1].close,c=a[i];tr.push(Math.max(c.high-c.low,Math.abs(c.high-p.close),Math.abs(c.low-p.close)));}return tr.slice(-n).reduce((s,x)=>s+x,0)/n;}
function analyze(data,options){
const cfg=Object.assign({},DEFAULTS,options||{});
if(!data||!valid(data.h1,51)||!valid(data.m15,16)||!valid(data.m5,20))return wait("Missing, invalid, or insufficient H1/M15/M5 candles.");
if(data.closedCandles!==true)return wait("Closed-candle confirmation is required.");
const news=data.newsStatus;
if(!news||news.verified!==true||news.coverage!=="complete"||typeof news.blocked!=="boolean"||typeof news.source!=="string"||!news.source.trim())return wait("Historical economic-news status is not verified or coverage is incomplete.");
if(news.blocked)return wait("Major economic-news protection is active.");
if(!finite(data.spreadPrice)||data.spreadPrice<0||!finite(cfg.maxSpreadPrice)||cfg.maxSpreadPrice<=0)return wait("Observed spread and an explicit positive spread-price limit are required.");
if(data.spreadPrice>cfg.maxSpreadPrice)return wait("Observed spread exceeds the configured research limit.");
if(![1,1.5,2].includes(cfg.targetR)||!finite(cfg.riskPercent)||cfg.riskPercent<=0||cfg.riskPercent>0.5)return wait("Risk or target configuration is outside permitted research limits.");
if(!finite(cfg.minSweepAtr)||cfg.minSweepAtr<=0||!finite(cfg.maxRejectionRatio)||cfg.maxRejectionRatio<=0||!finite(cfg.minDisplacementAtr)||cfg.minDisplacementAtr<=0)return wait("Strategy thresholds must be positive finite values.");
const h=data.h1,m=data.m15,q=data.m5,fast=ema(h.slice(-80),20),slow=ema(h.slice(-80),50),lastH=h[h.length-1];
const bias=fast>slow&&lastH.close>fast?"BULLISH":fast<slow&&lastH.close<fast?"BEARISH":"NEUTRAL";
if(bias==="NEUTRAL")return wait("H1 trend alignment is unclear.");
const m15Atr=atr(m,14);if(!finite(m15Atr)||m15Atr<=0)return wait("M15 ATR unavailable.");
const prior=m.slice(-16,-1),sweep=m[m.length-1],priorLow=Math.min(...prior.map(c=>c.low)),priorHigh=Math.max(...prior.map(c=>c.high));
const bullDepth=priorLow-sweep.low,bearDepth=sweep.high-priorHigh;
const bullSweep=sweep.low<priorLow&&sweep.close>priorLow&&bullDepth/m15Atr>=cfg.minSweepAtr;
const bearSweep=sweep.high>priorHigh&&sweep.close<priorHigh&&bearDepth/m15Atr>=cfg.minSweepAtr;
if((bias==="BULLISH"&&!bullSweep)||(bias==="BEARISH"&&!bearSweep))return wait("No qualifying M15 liquidity sweep in the H1 direction.",{h1Bias:bias});
const wick=bias==="BULLISH"?Math.min(sweep.open,sweep.close)-sweep.low:sweep.high-Math.max(sweep.open,sweep.close);
const body=Math.abs(sweep.close-sweep.open),rejectionRatio=wick/Math.max(body,1e-12);
if(rejectionRatio>cfg.maxRejectionRatio)return wait("M15 rejection candle exceeds the frozen wick-to-body limit.",{h1Bias:bias,rejectionRatio});
const m5Atr=atr(q,14),impulse=q[q.length-2],retest=q[q.length-1];
if(!finite(m5Atr)||m5Atr<=0)return wait("M5 ATR unavailable.",{h1Bias:bias});
const base=q.slice(-5,-2),level=bias==="BULLISH"?Math.max(...base.map(c=>c.high)):Math.min(...base.map(c=>c.low));
const impulseBody=Math.abs(impulse.close-impulse.open);
const displaced=bias==="BULLISH"?(impulse.close>level&&impulse.close>impulse.open&&impulseBody/m5Atr>=cfg.minDisplacementAtr):(impulse.close<level&&impulse.close<impulse.open&&impulseBody/m5Atr>=cfg.minDisplacementAtr);
const retested=bias==="BULLISH"?(retest.low<=level&&retest.close>level&&retest.close>retest.open):(retest.high>=level&&retest.close<level&&retest.close<retest.open);
if(!displaced||!retested)return wait("Await M5 displacement followed by a confirmed retest.",{h1Bias:bias,m15Sweep:true});
const direction=bias==="BULLISH"?"BUY":"SELL",entry=retest.close;
const stop=bias==="BULLISH"?sweep.low-data.spreadPrice:sweep.high+data.spreadPrice,risk=Math.abs(entry-stop);
if(!finite(risk)||risk<=data.spreadPrice*2||risk>m15Atr*3)return wait("Stop distance is invalid or disproportionate to M15 volatility.");
const target=direction==="BUY"?entry+risk*cfg.targetR:entry-risk*cfg.targetR;
return {status:direction,strategy:"GLP",version:VERSION,symbol:data.symbol||"XAUUSD",entry,stopLoss:stop,takeProfit:target,riskPercent:cfg.riskPercent,rewardRiskRatio:"1:"+cfg.targetR,h1Bias:bias,m15Sweep:true,sweepDepthAtr:Number((bias==="BULLISH"?bullDepth:bearDepth)/m15Atr).toFixed(3),rejectionRatio:Number(rejectionRatio.toFixed(3)),m5Displacement:true,m5Retest:true,spreadPrice:data.spreadPrice,newsStatus:{verified:true,blocked:false,source:news.source},execution:"MANUAL DEMO ONLY",researchOnly:true};
}
const api={analyze,version:VERSION,defaults:DEFAULTS};
if(typeof module!=="undefined"&&module.exports)module.exports=api;
if(root)root.GoldGuardGLP=api;
})(typeof window!=="undefined"?window:globalThis);
