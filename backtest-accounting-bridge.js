/* GoldGuard Backtest Accounting Bridge V1.0
 * Connects verified instrument sizing, historical execution costs,
 * trade-level net accounting and chronological portfolio equity.
 * Historical research only. Requires explicit broker/account metadata.
 */
(function(root){"use strict";
const finite=x=>typeof x==="number"&&Number.isFinite(x),positive=x=>finite(x)&&x>0,nonnegative=x=>finite(x)&&x>=0;
function invalid(reason){return{valid:false,reason,mode:"HISTORICAL ACCOUNTING BRIDGE ONLY"};}
function parseTime(value){
 if(typeof value==="number"&&Number.isFinite(value))return value;
 if(typeof value!=="string")return null;
 const m=value.match(/^(\d{4})\.(\d{2})\.(\d{2}) (\d{2}):(\d{2}):(\d{2})$/);
 if(m){const p=m.slice(1).map(Number),d=new Date(Date.UTC(p[0],p[1]-1,p[2],p[3],p[4],p[5]));if(d.getUTCFullYear()!==p[0]||d.getUTCMonth()!==p[1]-1||d.getUTCDate()!==p[2])return null;return d.getTime();}
 const t=Date.parse(value);return Number.isFinite(t)?t:null;
}
function create(config){
 if(!config||typeof config!=="object")return invalid("Bridge configuration required");
 const specApi=root.GoldGuardInstrumentSpec,accounting=root.GoldGuardTradeAccounting,ledger=root.GoldGuardNetPortfolioLedger,cost=root.GoldGuardExecutionCost;
 if(!specApi||!accounting||!ledger||!cost)return invalid("Sizing, trade accounting, portfolio ledger and execution cost modules must all be loaded");
 const checked=specApi.validate(config.spec);if(!checked.valid)return invalid("Instrument specification: "+checked.reason);
 const c=config.executionCosts;
 if(!c||typeof c!=="object")return invalid("Explicit execution-cost settings required");
 if(c.broker!==config.spec.broker||c.account!==config.spec.account||c.symbol!==config.spec.symbol)return invalid("Broker, account and symbol must match the verified instrument specification");
 if(c.pointSize!==config.spec.pointSize)return invalid("Execution point size must match verified instrument specification");
 if(typeof config.accountCurrency!=="string"||config.accountCurrency!==config.spec.accountCurrency)return invalid("Account currency must match verified specification");
 if(!positive(config.commissionToAccountRate))return invalid("Explicit commission-to-account conversion rate required");
 if(c.commissionCurrency===config.accountCurrency&&config.commissionToAccountRate!==1)return invalid("Same-currency commission conversion rate must equal one");
 const settings=cost.create(c);if(!settings||settings.valid!==true)return invalid("Execution-cost settings: "+(settings?.reason||"invalid"));
 const commissionPerLotRoundTurn=settings.commissionMode==="PER_SIDE"?settings.commissionPerLot*2:settings.commissionPerLot;
 if(!nonnegative(commissionPerLotRoundTurn))return invalid("Invalid round-turn commission");
 const state={config,specApi,accounting,ledger,cost,settings:settings,commissionPerLotRoundTurn};
 return{valid:true,version:"1.0",mode:"HISTORICAL ACCOUNTING BRIDGE ONLY",accountCurrency:config.accountCurrency,commissionPerLotRoundTurn,commissionCurrency:settings.commissionCurrency,executionEnabled:false,specApi,accounting,ledger,cost,settings};
}
function sizeEntry(config,input){
 const made=create(config);if(!made.valid)return made;
 const c=config.executionCosts,spec=config.spec;
 if(!input||typeof input!=="object")return invalid("Entry sizing input required");
 const {direction,equity,riskPercent,bidEntryPrice,stopLossPrice,entrySpreadPoints,stopSpreadPoints}=input;
 if(!["BUY","SELL"].includes(direction))return invalid("Direction must be BUY or SELL");
 if(!positive(bidEntryPrice)||!positive(stopLossPrice))return invalid("Valid Bid entry and stop-loss reference required");
 if(!nonnegative(entrySpreadPoints)||!nonnegative(stopSpreadPoints))return invalid("Entry and estimated stop spread points are required");
 const entry=made.cost.calculateExecution("ENTRY",direction,bidEntryPrice,made.settings,entrySpreadPoints);
 if(!entry||entry.valid!==true)return invalid("Entry execution estimate failed");
 let stopBidReference=stopLossPrice;
 if(direction==="SELL")stopBidReference=stopLossPrice-stopSpreadPoints*spec.pointSize;
 const stop=made.cost.calculateExecution("EXIT",direction,stopBidReference,made.settings,stopSpreadPoints);
 if(!stop||stop.valid!==true)return invalid("Adverse stop execution estimate failed");
 const sized=made.specApi.calculatePositionSize({direction,equity,riskPercent,entryFillPrice:entry.executionPrice,stopLossFillPrice:stop.executionPrice,accountCurrency:config.accountCurrency,spec,commissionPerLotRoundTurn:made.commissionPerLotRoundTurn,commissionCurrency:made.settings.commissionCurrency,commissionToAccountRate:config.commissionToAccountRate});
 if(!sized.valid)return sized;
 return{valid:true,version:"1.0",mode:"HISTORICAL POSITION SIZING ESTIMATE ONLY",direction,lots:sized.lots,entryFillEstimate:entry.executionPrice,adverseStopFillEstimate:stop.executionPrice,entrySpreadPoints,estimatedStopSpreadPoints:stopSpreadPoints,requestedRiskCash:sized.requestedRiskCash,estimatedPriceRiskCash:sized.estimatedPriceRiskCash,estimatedCommissionCash:sized.estimatedCommissionCash,estimatedAllInRiskCash:sized.estimatedAllInRiskCash,plannedRiskCash:sized.estimatedAllInRiskCash,unusedRiskCash:sized.unusedRiskCash,riskCapRespected:sized.riskCapRespected,assumptions:{stopSpreadIsAnEstimate:true,actualStopSpreadMayDiffer:true,gapsCanExceedPlannedRisk:true,swapsFinancingAndMarginExcluded:true,executionEnabled:false}};
}
function settleClosedTrade(config,trade){
 const made=create(config);if(!made.valid)return made;
 if(!trade||typeof trade!=="object")return invalid("Closed trade record required");
 for(const k of ["direction","entry","exitPrice","lots","totalCommission","commissionCurrency","entryTime","exitTime"])if(trade[k]===undefined||trade[k]===null)return invalid("Closed trade missing required field: "+k);
 if(!positive(trade.lots)||!positive(trade.entry)||!positive(trade.exitPrice)||!nonnegative(trade.totalCommission))return invalid("Closed trade contains invalid lots, fills or commission");
 if(trade.commissionCurrency!==made.settings.commissionCurrency)return invalid("Closed trade commission currency mismatch");
 const expectedCommission=trade.lots*made.commissionPerLotRoundTurn;
 if(Math.abs(trade.totalCommission-expectedCommission)>Math.max(1e-7,expectedCommission*1e-7))return invalid("Recorded commission does not reconcile to lots and configured round-turn schedule");
 const entryMs=parseTime(trade.entryTime),exitMs=parseTime(trade.exitTime);
 if(entryMs===null||exitMs===null||exitMs<entryMs)return invalid("Closed trade timestamps are invalid or out of order");
 if(trade.plannedRiskCash!==undefined&&!positive(trade.plannedRiskCash))return invalid("Planned risk cash must be positive");
 const result=made.accounting.calculate({direction:trade.direction,entryFillPrice:trade.entry,exitFillPrice:trade.exitPrice,lots:trade.lots,tickSize:config.spec.tickSize,tickValuePerLotAccountCurrency:config.spec.tickValuePerLotAccountCurrency,commissionPerLotRoundTurn:made.commissionPerLotRoundTurn,commissionCurrency:made.settings.commissionCurrency,accountCurrency:config.accountCurrency,commissionToAccountRate:config.commissionToAccountRate,plannedRiskCash:trade.plannedRiskCash});
 if(!result.valid)return result;
 return{valid:true,tradeId:trade.tradeId??null,entryTime:trade.entryTime,exitTime:trade.exitTime,exitTimeMs:exitMs,direction:trade.direction,lots:trade.lots,entryFillPrice:trade.entry,exitFillPrice:trade.exitPrice,grossPricePnlAccountCurrency:result.grossPricePnlAccountCurrency,commissionAccountCurrency:result.roundTurnCommissionAccountCurrency,netPnlAccountCurrency:result.netPnlAccountCurrency,netOutcome:result.netOutcome,plannedRiskCash:result.plannedRiskCash,netR:result.netR,accountCurrency:result.accountCurrency,commissionCurrency:result.commissionCurrency,valid:true,assumptions:result.assumptions};
}
function buildPortfolio(config,input){
 const made=create(config);if(!made.valid)return made;
 if(!input||!Array.isArray(input.closedTrades))return invalid("Closed trade array required");
 if(!positive(input.startingEquity))return invalid("Positive starting equity required");
 const settled=[];
 for(let i=0;i<input.closedTrades.length;i++){const r=settleClosedTrade(config,input.closedTrades[i]);if(!r.valid)return invalid("Trade "+i+": "+r.reason);settled.push(r);}
 settled.sort((a,b)=>a.exitTimeMs-b.exitTimeMs);
 const portfolio=made.ledger.calculate({startingEquity:input.startingEquity,accountCurrency:config.accountCurrency,trades:settled});
 if(!portfolio.valid)return portfolio;
 return{valid:true,version:"1.0",mode:"HISTORICAL NET PORTFOLIO RECONCILIATION ONLY",accountCurrency:config.accountCurrency,tradeAccounting:settled,portfolio,assumptions:{tradesSortedByExitTime:true,commissionDeductedOnce:true,usesExecutableFills:true,usesVerifiedInstrumentMetadata:true,executionEnabled:false}};
}
const api={version:"1.0",mode:"HISTORICAL ACCOUNTING BRIDGE ONLY",create,sizeEntry,settleClosedTrade,buildPortfolio,parseTime};
if(typeof module!=="undefined"&&module.exports)module.exports=api;if(root)root.GoldGuardBacktestAccountingBridge=api;
})(typeof window!=="undefined"?window:globalThis);
