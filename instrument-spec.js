/* GoldGuard Instrument Specification & Risk Sizing V1.0
 * Historical research utility. Requires broker/account-specific verified MT5 metadata.
 * No default XAUUSD contract assumptions; no live execution.
 */
(function(root){"use strict";
const finite=x=>typeof x==="number"&&Number.isFinite(x),positive=x=>finite(x)&&x>0;
function validate(s){
 if(!s||typeof s!=="object")return{valid:false,reason:"Instrument specification required"};
 const strings=["broker","account","symbol","quoteCurrency","accountCurrency","source","verifiedAt"];
 for(const k of strings)if(typeof s[k]!=="string"||!s[k].trim())return{valid:false,reason:"Missing specification field: "+k};
 if(!Number.isFinite(Date.parse(s.verifiedAt)))return{valid:false,reason:"A valid specification verification timestamp is required"};
 for(const k of ["digits"])if(!Number.isInteger(s[k])||s[k]<0||s[k]>12)return{valid:false,reason:"Invalid specification field: "+k};
 for(const k of ["pointSize","tickSize","tickValuePerLotAccountCurrency","contractSize","volumeMin","volumeMax","volumeStep"])if(!positive(s[k]))return{valid:false,reason:"Missing or invalid specification field: "+k};
 if(s.volumeMax<s.volumeMin)return{valid:false,reason:"Maximum volume is below minimum volume"};
 if(s.volumeStep>s.volumeMax)return{valid:false,reason:"Volume step exceeds maximum volume"};
 if(s.pointSize>s.tickSize*1000000||s.tickSize>s.pointSize*1000000)return{valid:false,reason:"Point size and tick size are inconsistent"};
 if(s.tickValueCurrency!==s.accountCurrency)return{valid:false,reason:"Tick value must already be verified in account currency"};
 return{valid:true,version:"1.0",specification:Object.assign({},s)};
}
function floorToStep(value,step){
 const decimals=Math.min(10,Math.max((String(step).split(".")[1]||"").length,0));
 const scale=Math.pow(10,decimals);
 return Math.floor((value*scale+1e-9)/(step*scale))*(step);
}
function calculatePositionSize(input){
 if(!input||typeof input!=="object")return{valid:false,reason:"Position sizing input required"};
 const {equity,riskPercent,entryPrice,stopLoss,accountCurrency,spec}=input;
 if(!positive(equity)||!positive(riskPercent)||riskPercent>100)return{valid:false,reason:"Valid equity and risk percentage required"};
 if(!positive(entryPrice)||!positive(stopLoss)||entryPrice===stopLoss)return{valid:false,reason:"Valid entry and distinct stop-loss price required"};
 const checked=validate(spec);
 if(!checked.valid)return checked;
 if(accountCurrency!==spec.accountCurrency)return{valid:false,reason:"Account currency does not match verified instrument specification"};
 const distance=Math.abs(entryPrice-stopLoss);
 const ticks=distance/spec.tickSize;
 if(!positive(ticks))return{valid:false,reason:"Invalid stop distance in ticks"};
 const riskCash=equity*riskPercent/100;
 const cashRiskPerLot=ticks*spec.tickValuePerLotAccountCurrency;
 if(!positive(cashRiskPerLot))return{valid:false,reason:"Invalid cash risk per lot"};
 const rawLots=riskCash/cashRiskPerLot;
 const cappedLots=Math.min(rawLots,spec.volumeMax);
 const lots=floorToStep(cappedLots,spec.volumeStep);
 if(lots<spec.volumeMin)return{valid:false,reason:"Risk budget is below broker minimum volume; refusing to exceed requested risk"};
 if(lots>spec.volumeMax)return{valid:false,reason:"Calculated volume exceeds broker maximum"};
 const estimatedStopLossCash=lots*cashRiskPerLot;
 if(estimatedStopLossCash>riskCash+1e-8)return{valid:false,reason:"Rounded volume would exceed requested cash risk"};
 return{valid:true,version:"1.0",mode:"HISTORICAL POSITION SIZING ONLY",symbol:spec.symbol,broker:spec.broker,account:spec.account,accountCurrency,entryPrice,stopLoss,stopDistance:distance,ticks:Number(ticks.toFixed(8)),equity,riskPercent,requestedRiskCash:Number(riskCash.toFixed(8)),lots,rawLots:Number(rawLots.toFixed(10)),estimatedStopLossCash:Number(estimatedStopLossCash.toFixed(8)),unusedRiskCash:Number((riskCash-estimatedStopLossCash).toFixed(8)),riskCapRespected:true,assumptions:{tickValueIsAccountCurrency:true,spreadAndSlippageMustBeIncludedInStopRiskSeparately:true,commissionNotIncluded:true,marginNotChecked:true,executionEnabled:false}};
}
const api={version:"1.0",mode:"HISTORICAL VERIFIED-SPECIFICATION SIZING ONLY",validate,calculatePositionSize};
if(typeof module!=="undefined"&&module.exports)module.exports=api;
if(root)root.GoldGuardInstrumentSpec=api;
})(typeof window!=="undefined"?window:globalThis);
