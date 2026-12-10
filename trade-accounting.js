/* GoldGuard Trade Accounting V1.0 — historical ledger only.
 * Prices supplied here must be executable fills with spread/slippage already applied once.
 * Tick value: account-currency value per tick per 1 lot.
 * Commission: verified round-turn per lot, converted explicitly.
 */
(function(root){"use strict";
const finite=x=>typeof x==="number"&&Number.isFinite(x),pos=x=>finite(x)&&x>0,nonneg=x=>finite(x)&&x>=0;
function calculate(i){
 if(!i||typeof i!=="object")return{valid:false,reason:"Trade accounting input required"};
 const {direction,entryFillPrice,exitFillPrice,lots,tickSize,tickValuePerLotAccountCurrency,commissionPerLotRoundTurn,commissionCurrency,accountCurrency,commissionToAccountRate,plannedRiskCash}=i;
 if(!["BUY","SELL"].includes(direction))return{valid:false,reason:"Direction must be BUY or SELL"};
 if(!pos(entryFillPrice)||!pos(exitFillPrice))return{valid:false,reason:"Executable entry and exit fills required"};
 if(!pos(lots)||!pos(tickSize)||!pos(tickValuePerLotAccountCurrency))return{valid:false,reason:"Valid lots, tick size and account-currency tick value required"};
 if(!nonneg(commissionPerLotRoundTurn))return{valid:false,reason:"Non-negative round-turn commission required"};
 if(typeof commissionCurrency!=="string"||!commissionCurrency.trim()||typeof accountCurrency!=="string"||!accountCurrency.trim())return{valid:false,reason:"Commission and account currencies required"};
 if(!pos(commissionToAccountRate))return{valid:false,reason:"Explicit commission conversion rate required"};
 if(commissionCurrency===accountCurrency&&commissionToAccountRate!==1)return{valid:false,reason:"Same-currency conversion rate must equal 1"};
 if(plannedRiskCash!==undefined&&!pos(plannedRiskCash))return{valid:false,reason:"Planned risk cash must be positive"};
 const move=direction==="BUY"?exitFillPrice-entryFillPrice:entryFillPrice-exitFillPrice;
 const gross=move/tickSize*tickValuePerLotAccountCurrency*lots;
 const commission=commissionPerLotRoundTurn*commissionToAccountRate*lots;
 const net=gross-commission;
 return{valid:true,version:"1.0",direction,lots,entryFillPrice,exitFillPrice,ticks:Number((move/tickSize).toFixed(8)),grossPricePnlAccountCurrency:Number(gross.toFixed(8)),roundTurnCommissionAccountCurrency:Number(commission.toFixed(8)),netPnlAccountCurrency:Number(net.toFixed(8)),netOutcome:net>0?"WIN":net<0?"LOSS":"BREAK_EVEN",plannedRiskCash:plannedRiskCash??null,netR:plannedRiskCash===undefined?null:Number((net/plannedRiskCash).toFixed(8)),accountCurrency,commissionCurrency,commissionToAccountRate,assumptions:{fillsIncludeSpreadAndSlippage:true,commissionMode:"ROUND_TURN",commissionDeductedOnce:true,executionEnabled:false}};
}
const api={version:"1.0",mode:"HISTORICAL TRADE ACCOUNTING ONLY",calculate};
if(typeof module!=="undefined"&&module.exports)module.exports=api;
if(root)root.GoldGuardTradeAccounting=api;
})(typeof window!=="undefined"?window:globalThis);
