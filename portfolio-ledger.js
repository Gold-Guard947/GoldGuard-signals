/* GoldGuard Net Portfolio Ledger V1.0
 * Aggregates verified, chronological trade-level net P/L.
 * Historical research only. Does not model margin, funding, swaps or broker fills.
 */
(function(root){"use strict";
const finite=x=>typeof x==="number"&&Number.isFinite(x),positive=x=>finite(x)&&x>0;
function calculate(input){
 if(!input||typeof input!=="object")return{valid:false,reason:"Portfolio input required"};
 const {startingEquity,accountCurrency,trades}=input;
 if(!positive(startingEquity))return{valid:false,reason:"Positive starting equity required"};
 if(typeof accountCurrency!=="string"||!accountCurrency.trim())return{valid:false,reason:"Account currency required"};
 if(!Array.isArray(trades))return{valid:false,reason:"Trade ledger array required"};
 let equity=startingEquity,peak=startingEquity,maxDrawdownCash=0,maxDrawdownPercent=0,wins=0,losses=0,breakEven=0;
 const curve=[];
 for(let i=0;i<trades.length;i++){
  const t=trades[i];
  if(!t||t.valid!==true||!finite(t.netPnlAccountCurrency))return{valid:false,reason:"Trade "+i+" is missing verified net P/L"};
  if(t.accountCurrency!==accountCurrency)return{valid:false,reason:"Trade "+i+" account currency mismatch"};
  equity+=t.netPnlAccountCurrency;
  if(!finite(equity)||equity<=0)return{valid:false,reason:"Equity depleted or invalid after trade "+i};
  peak=Math.max(peak,equity);
  const dd=peak-equity,ddPct=dd/peak*100;
  maxDrawdownCash=Math.max(maxDrawdownCash,dd);
  maxDrawdownPercent=Math.max(maxDrawdownPercent,ddPct);
  if(t.netPnlAccountCurrency>0)wins++;else if(t.netPnlAccountCurrency<0)losses++;else breakEven++;
  curve.push({tradeIndex:i+1,equity:Number(equity.toFixed(8)),peakEquity:Number(peak.toFixed(8)),drawdownCash:Number(dd.toFixed(8)),drawdownPercent:Number(ddPct.toFixed(8)),netPnlAccountCurrency:Number(t.netPnlAccountCurrency.toFixed(8))});
 }
 const netProfit=equity-startingEquity;
 return{valid:true,version:"1.0",mode:"HISTORICAL NET PORTFOLIO LEDGER ONLY",accountCurrency,startingEquity,endingEquity:Number(equity.toFixed(8)),netProfit:Number(netProfit.toFixed(8)),netReturnPercent:Number((netProfit/startingEquity*100).toFixed(8)),tradeCount:trades.length,wins,losses,breakEven,winRatePercent:trades.length?Number((wins/trades.length*100).toFixed(8)):0,maxDrawdownCash:Number(maxDrawdownCash.toFixed(8)),maxDrawdownPercent:Number(maxDrawdownPercent.toFixed(8)),equityCurve:curve,assumptions:{usesVerifiedTradeNetPnl:true,includesCommissionOnlyIfAlreadyInTradeNetPnl:true,executionEnabled:false}};
}
const api={version:"1.0",mode:"HISTORICAL NET PORTFOLIO LEDGER ONLY",calculate};
if(typeof module!=="undefined"&&module.exports)module.exports=api;
if(root)root.GoldGuardNetPortfolioLedger=api;
})(typeof window!=="undefined"?window:globalThis);
