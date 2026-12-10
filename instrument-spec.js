/* GoldGuard Instrument Specification & Risk Sizing V1.1
 * Requires verified MT5 symbol metadata and executable stop-fill estimate.
 * Commission and adverse stop-fill cost are included in sizing.
 * Historical research only; no live execution.
 */
(function(root){"use strict";
const finite=x=>typeof x==="number"&&Number.isFinite(x),positive=x=>finite(x)&&x>0,nonnegative=x=>finite(x)&&x>=0;
function validate(s){
 if(!s||typeof s!=="object")return{valid:false,reason:"Instrument specification required"};
 for(const k of ["broker","account","symbol","quoteCurrency","accountCurrency","tickValueCurrency","source","verifiedAt"])if(typeof s[k]!=="string"||!s[k].trim())return{valid:false,reason:"Missing specification field: "+k};
 if(!Number.isFinite(Date.parse(s.verifiedAt))||Date.parse(s.verifiedAt)>Date.now())return{valid:false,reason:"Invalid or future specification verification timestamp"};
 if(!Number.isInteger(s.digits)||s.digits<0||s.digits>12)return{valid:false,reason:"Invalid digits"};
 for(const k of ["pointSize","tickSize","tickValuePerLotAccountCurrency","contractSize","volumeMin","volumeMax","volumeStep"])if(!positive(s[k]))return{valid:false,reason:"Missing or invalid specification field: "+k};
 if(s.volumeMax<s.volumeMin||s.volumeStep>s.volumeMax)return{valid:false,reason:"Invalid broker volume limits"};
 if(s.tickValueCurrency!==s.accountCurrency)return{valid:false,reason:"Tick value must be verified in account currency"};
 if(s.tickSize<s.pointSize/1000000||s.tickSize>s.pointSize*1000000)return{valid:false,reason:"Point size and tick size are inconsistent"};
 return{valid:true,version:"1.1",specification:Object.assign({},s)};
}
function floorToStep(value,step){const d=Math.min(10,(String(step).split(".")[1]||"").length),scale=10**d;return Number((Math.floor((value*scale+1e-9)/(step*scale))*step).toFixed(d));}
function calculatePositionSize(i){
 if(!i||typeof i!=="object")return{valid:false,reason:"Position sizing input required"};
 const {direction,equity,riskPercent,entryFillPrice,stopLossFillPrice,accountCurrency,spec,commissionPerLotRoundTurn,commissionCurrency,commissionToAccountRate}=i;
 if(!positive(equity)||!positive(riskPercent)||riskPercent>100)return{valid:false,reason:"Valid equity and risk percentage required"};
 if(!["BUY","SELL"].includes(direction))return{valid:false,reason:"Direction must be BUY or SELL"};
 if(!positive(entryFillPrice)||!positive(stopLossFillPrice)||entryFillPrice===stopLossFillPrice)return{valid:false,reason:"Executable entry and adverse stop-loss fill prices required"};
 if(direction==="BUY"&&stopLossFillPrice>=entryFillPrice)return{valid:false,reason:"BUY stop-loss fill must be below entry fill"};
 if(direction==="SELL"&&stopLossFillPrice<=entryFillPrice)return{valid:false,reason:"SELL stop-loss fill must be above entry fill"};
 const v=validate(spec);if(!v.valid)return v;
 if(accountCurrency!==spec.accountCurrency)return{valid:false,reason:"Account currency mismatch"};
 if(!nonnegative(commissionPerLotRoundTurn)||typeof commissionCurrency!=="string"||!commissionCurrency.trim()||!positive(commissionToAccountRate))return{valid:false,reason:"Verified round-turn commission and conversion required"};
 if(commissionCurrency===accountCurrency&&commissionToAccountRate!==1)return{valid:false,reason:"Same-currency commission conversion must equal 1"};
 const ticks=Math.abs(entryFillPrice-stopLossFillPrice)/spec.tickSize;
 const priceRiskPerLot=ticks*spec.tickValuePerLotAccountCurrency;
 const commissionPerLot=commissionPerLotRoundTurn*commissionToAccountRate;
 const riskPerLot=priceRiskPerLot+commissionPerLot;
 if(!positive(riskPerLot))return{valid:false,reason:"Invalid all-in cash risk per lot"};
 const requestedRiskCash=equity*riskPercent/100,rawLots=requestedRiskCash/riskPerLot;
 const lots=floorToStep(Math.min(rawLots,spec.volumeMax),spec.volumeStep);
 if(lots<spec.volumeMin)return{valid:false,reason:"Risk budget is below minimum volume after commission; refusing to exceed risk"};
 if(lots>spec.volumeMax)return{valid:false,reason:"Calculated volume exceeds broker maximum"};
 const priceRiskCash=lots*priceRiskPerLot,commissionCash=lots*commissionPerLot,estimatedAllInRiskCash=priceRiskCash+commissionCash;
 if(estimatedAllInRiskCash>requestedRiskCash+1e-8)return{valid:false,reason:"Calculated volume exceeds requested all-in risk"};
 return{valid:true,version:"1.2",mode:"HISTORICAL VERIFIED-SPECIFICATION SIZING ONLY",direction,symbol:spec.symbol,broker:spec.broker,account:spec.account,accountCurrency,entryFillPrice,stopLossFillPrice,stopDistance:Math.abs(entryFillPrice-stopLossFillPrice),ticks:Number(ticks.toFixed(8)),equity,riskPercent,requestedRiskCash:Number(requestedRiskCash.toFixed(8)),lots,rawLots:Number(rawLots.toFixed(10)),estimatedPriceRiskCash:Number(priceRiskCash.toFixed(8)),estimatedCommissionCash:Number(commissionCash.toFixed(8)),estimatedAllInRiskCash:Number(estimatedAllInRiskCash.toFixed(8)),unusedRiskCash:Number((requestedRiskCash-estimatedAllInRiskCash).toFixed(8)),riskCapRespected:true,commissionCurrency,commissionToAccountRate,assumptions:{entryAndStopPricesAreExecutableFills:true,tickValueInAccountCurrency:true,roundTurnCommissionIncluded:true,swapsAnd_financing_not_included:true,marginNotChecked:true,executionEnabled:false}};
}
const api={version:"1.2",mode:"HISTORICAL VERIFIED-SPECIFICATION SIZING ONLY",validate,calculatePositionSize};
if(typeof module!=="undefined"&&module.exports)module.exports=api;if(root)root.GoldGuardInstrumentSpec=api;
})(typeof window!=="undefined"?window:globalThis);
