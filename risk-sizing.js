/* GoldGuard Risk Sizing V1.0
 * Pure historical/research calculator. No broker connection or order execution.
 * Tick value must be expressed in account currency per tick per 1.0 lot.
 * Commission is a verified round-turn amount per 1.0 lot in commission currency.
 * FX conversion is account-currency units per one commission-currency unit.
 */
(function(root){
  "use strict";
  const VERSION="1.0";
  const finite=(x)=>typeof x==="number"&&Number.isFinite(x);
  const positive=(x)=>finite(x)&&x>0;
  const nonNegative=(x)=>finite(x)&&x>=0;
  function fail(reason){return {valid:false,reason};}
  function floorToStep(value,step){
    const precision=Math.min(10,Math.max(0,((String(step).split(".")[1]||"").length)));
    const units=Math.floor((value+step*1e-10)/step);
    return Number((units*step).toFixed(precision));
  }
  function calculate(input){
    if(!input||typeof input!=="object")return fail("Input configuration required");
    const {equity,riskPercent,stopDistancePrice,tickSize,tickValuePerLotAccountCurrency,
      minLot,maxLot,lotStep,commissionPerLotRoundTurn,commissionCurrency,accountCurrency,
      commissionToAccountRate}=input;
    if(!positive(equity))return fail("Equity must be positive");
    if(!positive(riskPercent)||riskPercent>100)return fail("Risk percent must be greater than 0 and at most 100");
    if(!positive(stopDistancePrice))return fail("Stop distance must be positive");
    if(!positive(tickSize)||!positive(tickValuePerLotAccountCurrency))return fail("Verified tick size and account-currency tick value required");
    if(!positive(minLot)||!positive(maxLot)||maxLot<minLot||!positive(lotStep))return fail("Valid broker min, max, and lot step required");
    if(!nonNegative(commissionPerLotRoundTurn))return fail("Non-negative round-turn commission required");
    if(typeof commissionCurrency!=="string"||!commissionCurrency.trim()||typeof accountCurrency!=="string"||!accountCurrency.trim())return fail("Account and commission currencies required");
    if(!positive(commissionToAccountRate))return fail("Explicit commission-to-account conversion rate required");
    if(commissionCurrency===accountCurrency&&commissionToAccountRate!==1)return fail("Same-currency commission conversion rate must equal 1");
    const ticksAtStop=stopDistancePrice/tickSize;
    const priceRiskPerLot=ticksAtStop*tickValuePerLotAccountCurrency;
    const commissionPerLotAccount=commissionPerLotRoundTurn*commissionToAccountRate;
    const totalRiskPerLot=priceRiskPerLot+commissionPerLotAccount;
    if(!positive(totalRiskPerLot))return fail("Calculated per-lot risk is invalid");
    const riskBudget=equity*riskPercent/100;
    const rawLots=riskBudget/totalRiskPerLot;
    const lots=Math.min(maxLot,floorToStep(rawLots,lotStep));
    if(lots<minLot)return fail("Risk budget cannot support broker minimum lot without exceeding configured risk");
    const priceRisk=priceRiskPerLot*lots;
    const commission=commissionPerLotAccount*lots;
    const actualRisk=priceRisk+commission;
    if(actualRisk>riskBudget+Math.max(1e-8,riskBudget*1e-10))return fail("Rounded volume exceeds configured risk budget");
    return {
      valid:true,version:VERSION,currency:accountCurrency,
      riskBudget:Number(riskBudget.toFixed(8)),
      rawLots:Number(rawLots.toFixed(10)),lots,
      stopDistancePrice,ticksAtStop:Number(ticksAtStop.toFixed(8)),
      priceRiskPerLotAccountCurrency:Number(priceRiskPerLot.toFixed(8)),
      commissionPerLotAccountCurrency:Number(commissionPerLotAccount.toFixed(8)),
      priceRiskAccountCurrency:Number(priceRisk.toFixed(8)),
      roundTurnCommissionAccountCurrency:Number(commission.toFixed(8)),
      actualRiskAccountCurrency:Number(actualRisk.toFixed(8)),
      actualRiskPercent:Number((actualRisk/equity*100).toFixed(8)),
      unusedRiskBudget:Number(Math.max(0,riskBudget-actualRisk).toFixed(8)),
      commissionCurrency,accountCurrency,commissionToAccountRate,
      assumptions:{tickValueCurrency:accountCurrency,commissionMode:"ROUND_TURN",commissionIncludedInRiskBudget:true,volumeRoundedDown:true,executionEnabled:false}
    };
  }
  const api={version:VERSION,mode:"HISTORICAL RISK SIZING ONLY",calculate};
  if(typeof module!=="undefined"&&module.exports)module.exports=api;
  if(root)root.GoldGuardRiskSizing=api;
})(typeof window!=="undefined"?window:globalThis);
