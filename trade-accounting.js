/* GoldGuard Trade Accounting V1.0
 * Pure historical ledger. No broker connection or order execution.
 * Entry/exit prices must already be executable Bid/Ask fill prices with
 * spread and slippage applied exactly once by the execution model.
 * Tick value is account-currency value per tick per 1.0 lot.
 * Commission is the full round-turn amount per 1.0 lot.
 */
(function(root){
  "use strict";
  const finite=x=>typeof x==="number"&&Number.isFinite(x);
  const positive=x=>finite(x)&&x>0;
  const nonNegative=x=>finite(x)&&x>=0;
  function fail(reason){return {valid:false,reason};}
  function calculate(input){
    if(!input||typeof input!=="object")return fail("Trade accounting input required");
    const {direction,entryFillPrice,exitFillPrice,lots,tickSize,
      tickValuePerLotAccountCurrency,commissionPerLotRoundTurn,
      commissionCurrency,accountCurrency,commissionToAccountRate,
      plannedRiskCash}=input;
    if(!["BUY","SELL"].includes(direction))return fail("Direction must be BUY or SELL");
    if(!positive(entryFillPrice)||!positive(exitFillPrice))return fail("Executable entry and exit fill prices required");
    if(!positive(lots)||!positive(tickSize)||!positive(tickValuePerLotAccountCurrency))return fail("Valid lots, tick size, and account-currency tick value required");
    if(!nonNegative(commissionPerLotRoundTurn))return fail("Non-negative round-turn commission required");
    if(typeof commissionCurrency!=="string"||!commissionCurrency.trim()||typeof accountCurrency!=="string"||!accountCurrency.trim())return fail("Commission and account currencies required");
    if(!positive(commissionToAccountRate))return fail("Explicit commission conversion rate required");
    if(commissionCurrency===accountCurrency&&commissionToAccountRate!==1)return fail("Same-currency conversion rate must equal 1");
    if(plannedRiskCash!==undefined&&!positive(plannedRiskCash))return fail("Planned risk cash must be positive when supplied");
    const signedMove=direction==="BUY"?exitFillPrice-entryFillPrice:entryFillPrice-exitFillPrice;
    const priceTicks=signedMove/tickSize;
    const grossPricePnl=priceTicks*tickValuePerLotAccountCurrency*lots;
    const commission=commissionPerLotRoundTurn*commissionToAccountRate*lots;
    const netPnl=grossPricePnl-commission;
    const netR=plannedRiskCash===undefined?null:netPnl/plannedRiskCash;
    return {
      valid:true,version:"1.0",direction,lots,
      entryFillPrice,exitFillPrice,
      signedPriceMove:Number(signedMove.toFixed(10)),
      ticks:Number(priceTicks.toFixed(8)),
      grossPricePnlAccountCurrency:Number(grossPricePnl.toFixed(8)),
      roundTurnCommissionAccountCurrency:Number(commission.toFixed(8)),
      netPnlAccountCurrency:Number(netPnl.toFixed(8)),
      netOutcome:netPnl>0?"WIN":netPnl<0?"LOSS":"BREAK_EVEN",
      plannedRiskCash:plannedRiskCash===undefined?null:plannedRiskCash,
      netR:netR===null?null:Number(netR.toFixed(8)),
      accountCurrency,commissionCurrency,commissionToAccountRate,
      assumptions:{fillsIncludeSpreadAndSlippage:true,commissionMode:"ROUND_TURN",commissionDeductedOnce:true,executionEnabled:false}
    };
  }
  const api={version:"1.0",mode:"HISTORICAL TRADE ACCOUNTING ONLY",calculate};
  if(typeof module!=="undefined"&&module.exports)module.exports=api;
  if(root)root.GoldGuardTradeAccounting=api;
})(typeof window!=="undefined"?window:globalThis);
