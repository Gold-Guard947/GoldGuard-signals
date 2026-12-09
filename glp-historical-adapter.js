/* GLP historical adapter: maps validated GoldGuard candle records into GLP inputs.
 * It does not infer that news was checked or that candles are closed.
 */
(function(root){
"use strict";
function wait(reason){return {status:"WAIT",strategy:"GLP",version:root.GoldGuardGLP&&root.GoldGuardGLP.version||"unknown",reason,execution:"MANUAL DEMO ONLY",researchOnly:true};}
function analyze(data,options){
const cfg=options||{};
if(!root.GoldGuardDataAdapter||typeof root.GoldGuardDataAdapter.convertCandles!=="function")return wait("GoldGuard historical data adapter unavailable.");
if(!root.GoldGuardGLP||typeof root.GoldGuardGLP.analyze!=="function")return wait("GLP signal engine unavailable.");
if(!data||data.closedCandles!==true)return wait("Caller must explicitly confirm all supplied candles are closed.");
const converted={};
for(const key of ["h1","m15","m5"]){
const result=root.GoldGuardDataAdapter.convertCandles(data[key]);
if(!result||result.valid!==true)return wait(key.toUpperCase()+" candle validation failed.");
converted[key]=result.candles;
}
const lastM5=converted.m5[converted.m5.length-1];
if(!lastM5||!Number.isFinite(lastM5.spreadPrice))return wait("Latest closed M5 candle has no tick-derived raw spread price.");
return root.GoldGuardGLP.analyze({
symbol:data.symbol||"XAUUSD",
h1:converted.h1,m15:converted.m15,m5:converted.m5,
closedCandles:true,
newsStatus:cfg.newsStatus,
spreadPrice:lastM5.spreadPrice
},{maxSpreadPrice:cfg.maxSpreadPrice,riskPercent:cfg.riskPercent,targetR:cfg.targetR});
}
const api={analyze,version:"1.0.0",mode:"HISTORICAL RESEARCH ONLY"};
if(root)root.GoldGuardGLPHistoricalAdapter=api;
if(typeof module!=="undefined"&&module.exports)module.exports=api;
})(typeof window!=="undefined"?window:globalThis);
