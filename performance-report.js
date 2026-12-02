/*
 GOLDGUARD PERFORMANCE REPORT V1.0

 Converts a validated historical backtest trade ledger into transparent
 gross and net performance metrics. Net metrics remain unavailable when
 monetary commission is present but cannot be converted to account currency.

 Historical reporting only. No live trading or profitability claims.
*/
(function () {
  "use strict";

  function invalid(reason) {
    return { valid: false, reason: reason, mode: "HISTORICAL PERFORMANCE REPORT ONLY" };
  }

  function finiteNonNegative(value) {
    return Number.isFinite(value) && value >= 0;
  }

  function create(backtest) {
    if (!backtest || backtest.valid !== true || !Array.isArray(backtest.trades)) {
      return invalid("A valid backtest result with a trade ledger is required.");
    }

    const trades = backtest.trades;
    const costs = backtest.executionCosts;
    if (!costs || !finiteNonNegative(costs.commissionTotal) ||
        typeof costs.commissionCurrency !== "string" || !costs.commissionCurrency.trim()) {
      return invalid("Commission total and currency must be present and valid.");
    }
    if (backtest.totalTrades !== trades.length) {
      return invalid("Closed trade count does not match the trade ledger.");
    }

    let wins = 0;
    let losses = 0;
    let breakEvens = 0;
    let grossProfitR = 0;
    let grossLossR = 0;
    let totalR = 0;
    let ledgerCommission = 0;

    for (let i = 0; i < trades.length; i++) {
      const trade = trades[i];
      if (!trade || !["BUY", "SELL"].includes(trade.direction) ||
          !Number.isFinite(trade.rMultiple) ||
          !Number.isFinite(trade.profitPercent) ||
          !["WIN", "LOSS", "BREAK_EVEN"].includes(trade.outcome)) {
        return invalid("Trade ledger contains an invalid trade at index " + i + ".");
      }
      const expectedOutcome = trade.rMultiple > 0 ? "WIN" : trade.rMultiple < 0 ? "LOSS" : "BREAK_EVEN";
      if (trade.outcome !== expectedOutcome) {
        return invalid("Trade outcome does not match its price-based R-multiple at index " + i + ".");
      }

      for (const key of ["entryCommission", "exitCommission", "totalCommission"]) {
        if (!finiteNonNegative(trade[key])) {
          return invalid("Trade commission is missing or invalid at index " + i + ".");
        }
      }
      if (trade.commissionCurrency !== costs.commissionCurrency) {
        return invalid("Trade commission currency does not match the backtest cost currency.");
      }
      const expectedCommission = trade.entryCommission + trade.exitCommission;
      if (Math.abs(expectedCommission - trade.totalCommission) > 1e-7) {
        return invalid("Trade commission components do not reconcile at index " + i + ".");
      }

      ledgerCommission += trade.totalCommission;
      totalR += trade.rMultiple;
      if (trade.rMultiple > 0) {
        wins++;
        grossProfitR += trade.rMultiple;
      } else if (trade.rMultiple < 0) {
        losses++;
        grossLossR += Math.abs(trade.rMultiple);
      } else {
        breakEvens++;
      }
    }

    // The engine charges entry commission when a position opens. An
    // unclosed position is not in the closed ledger, so include its
    // entry charge when reconciling the run-level commission total.
    if (backtest.openTrade !== null && backtest.openTrade !== undefined) {
      const openCommission = backtest.openTrade.entryCommission;
      if (!finiteNonNegative(openCommission)) {
        return invalid("Open-trade entry commission is missing or invalid.");
      }
      if (backtest.openTrade.commissionCurrency !== costs.commissionCurrency) {
        return invalid("Open-trade commission currency does not match the backtest cost currency.");
      }
      ledgerCommission += openCommission;
    }

    // Each closed trade stores its combined commission rounded to
    // eight decimal places; allow only the accumulated rounding bound.
    const commissionTolerance = 1e-8 + trades.length * 5e-9;
    if (Math.abs(ledgerCommission - costs.commissionTotal) > commissionTolerance) {
      return invalid("Trade ledger commission does not reconcile with the backtest total.");
    }

    if (backtest.statistics &&
        (backtest.statistics.wins !== wins || backtest.statistics.losses !== losses ||
         backtest.statistics.breakEven !== breakEvens)) {
      return invalid("Backtest win/loss statistics do not reconcile with the trade ledger.");
    }

    const count = trades.length;
    const grossWinRate = count > 0 ? Number((wins / count * 100).toFixed(2)) : null;
    const grossExpectancyR = count > 0 ? Number((totalR / count).toFixed(4)) : null;
    const grossProfitFactor = grossLossR > 0
      ? Number((grossProfitR / grossLossR).toFixed(4))
      : null;
    const commissionUnconverted = costs.commissionTotal > 0;
    const netAvailable = !commissionUnconverted && count > 0;

    return {
      valid: true,
      mode: "HISTORICAL PERFORMANCE REPORT ONLY",
      status: commissionUnconverted
        ? "GROSS_ONLY_COMMISSION_NOT_CONVERTED"
        : (count > 0 ? "NET_EQUALS_GROSS_ZERO_COMMISSION" : "NO_CLOSED_TRADES"),
      closedTrades: count,
      wins: wins,
      losses: losses,
      breakEven: breakEvens,
      grossWinRate: grossWinRate,
      grossExpectancyR: grossExpectancyR,
      grossProfitFactor: grossProfitFactor,
      grossMaxDrawdownPercent: Number.isFinite(backtest.maxDrawdownPercent)
        ? backtest.maxDrawdownPercent : null,
      grossReturnPercent: Number.isFinite(backtest.grossReturnPercent)
        ? backtest.grossReturnPercent : null,
      commission: {
        total: costs.commissionTotal,
        currency: costs.commissionCurrency,
        convertedToAccountCurrency: false
      },
      netMetricsAvailable: netAvailable,
      netWinRate: netAvailable ? grossWinRate : null,
      netExpectancyR: netAvailable ? grossExpectancyR : null,
      netProfitFactor: netAvailable ? grossProfitFactor : null,
      netReturnPercent: netAvailable && Number.isFinite(backtest.netReturnPercent)
        ? backtest.netReturnPercent : null,
      explanation: commissionUnconverted
        ? "Price-based results include executable spread and slippage, but monetary commission is not converted into account currency. Net performance metrics are withheld."
        : (count > 0
          ? "No monetary commission was charged in this simulation; net metrics equal price-based gross metrics."
          : "No closed trades are available for performance statistics.")
    };
  }

  const api = Object.freeze({
    version: "1.0",
    mode: "HISTORICAL PERFORMANCE REPORT ONLY",
    create: create
  });

  if (typeof module !== "undefined" && module.exports) module.exports = api;
  if (typeof window !== "undefined") window.GoldGuardPerformanceReport = api;
})();
