
/*

 GOLDGUARD BACKTEST ENGINE V1.3

 Chronological historical candle replay.

 V1.2 execution-cost integration:
 - Historical Bid OHLC candles.
 - Historical spread per M5 candle.
 - Reconstructed Ask prices.
 - BUY and SELL execution pricing.
 - Adverse entry and exit slippage.
 - Explicit broker and symbol point size.
 - Commission tracking.
 - Conservative SL-first handling.
 - Conservative gap execution.

 Historical simulation only.

 No live market feed.
 No fabricated prices.
 No real trade execution.

*/

(function () {

  "use strict";

  const VERSION = "1.3";

  const RISK_PERCENT = 0.5;
  const DEFAULT_REWARD_RISK_RATIO = 2;

  const TIMEFRAMES = {
    H1: 60 * 60 * 1000,
    M15: 15 * 60 * 1000,
    M5: 5 * 60 * 1000
  };

  function invalid(reason) {
    return {
      valid: false,
      reason: reason,
      version: VERSION,
      mode: "HISTORICAL SIMULATION ONLY"
    };
  }

  function parseTimestamp(value) {

    if (typeof value !== "string") return null;

    const match = value.match(
      /^(\d{4})\.(\d{2})\.(\d{2}) (\d{2}):(\d{2}):(\d{2})$/
    );

    if (!match) return null;

    const p = match.slice(1).map(Number);

    const date = new Date(Date.UTC(
      p[0], p[1] - 1, p[2],
      p[3], p[4], p[5]
    ));

    if (
      date.getUTCFullYear() !== p[0] ||
      date.getUTCMonth() !== p[1] - 1 ||
      date.getUTCDate() !== p[2] ||
      date.getUTCHours() !== p[3] ||
      date.getUTCMinutes() !== p[4] ||
      date.getUTCSeconds() !== p[5]
    ) return null;

    return date.getTime();
  }

  function validateTimeframe(candles, timeframe) {

    const adapter = window.GoldGuardDataAdapter;

    if (!Array.isArray(candles) || !adapter) {
      return {
        valid: false,
        reason: timeframe + " data or adapter missing"
      };
    }

    const converted = adapter.convertCandles(candles);

    if (!converted.valid) {
      return {
        valid: false,
        reason: timeframe + ": " + converted.reason
      };
    }

    let previous = null;

    for (const candle of converted.candles) {

      const time = parseTimestamp(candle.timestamp);

      if (time === null) {
        return {
          valid: false,
          reason: timeframe + " invalid timestamp"
        };
      }

      if (previous !== null && time <= previous) {
        return {
          valid: false,
          reason: timeframe + " not chronological"
        };
      }

      previous = time;
    }

    return {
      valid: true,
      raw: candles,
      candles: converted.candles
    };
  }

  function closedCandles(source, timeframe, decisionTime) {

    const duration = TIMEFRAMES[timeframe];

    return source.raw.filter(candle => {

      const time = parseTimestamp(candle.Timestamp);

      return time !== null &&
        time + duration <= decisionTime;

    });
  }

  function validateExecutionCosts(config) {

    const calculator = window.GoldGuardExecutionCost;

    if (
      !calculator ||
      typeof calculator.create !== "function" ||
      typeof calculator.calculateExecution !== "function" ||
      typeof calculator.calculateCommission !== "function"
    ) {
      return {
        valid: false,
        reason: "Execution cost calculator missing"
      };
    }

    if (!config || typeof config !== "object") {
      return {
        valid: false,
        reason: "Explicit executionCosts configuration required"
      };
    }

    const priceMode = config.spreadMode === "PRICE";
    const requiredNumbers = priceMode
      ? ["spreadPrice", "slippagePrice", "commissionPerLot", "lots"]
      : ["pointSize", "spreadPoints", "slippagePoints", "commissionPerLot", "lots"];

    for (const key of requiredNumbers) {
      if (!Number.isFinite(config[key])) {
        return { valid: false, reason: "Execution cost configuration missing or invalid: " + key };
      }
    }

    if (
      (priceMode
        ? config.spreadPrice < 0 || config.slippagePrice < 0
        : config.pointSize <= 0 || config.spreadPoints < 0 || config.slippagePoints < 0) ||
      config.commissionPerLot < 0 || config.lots <= 0
    ) {
      return { valid: false, reason: "Invalid execution cost configuration values" };
    }

    if (
      typeof config.commissionCurrency !== "string" ||
      !config.commissionCurrency.trim()
    ) {
      return {
        valid: false,
        reason: "Commission currency must be specified"
      };
    }

    if (
      !["PER_SIDE", "ROUND_TURN"].includes(
        config.commissionMode
      )
    ) {
      return {
        valid: false,
        reason: "Commission mode must be PER_SIDE or ROUND_TURN"
      };
    }

    let created;

    try {
      created = calculator.create(config);
    } catch (error) {
      return {
        valid: false,
        reason: "Execution cost configuration failed: " + error.message
      };
    }

    if (!created || created.valid === false) {
      return {
        valid: false,
        reason:
          created && created.reason
            ? created.reason
            : "Execution cost configuration rejected"
      };
    }

    return {
      valid: true,
      calculator: calculator,
      settings: created.settings || created,
      config: config
    };
  }

  function run(data) {

    const rewardRiskRatio = data && data.rewardRiskRatio !== undefined
      ? Number(data.rewardRiskRatio)
      : DEFAULT_REWARD_RISK_RATIO;
    const riskPercent = data && data.riskPercent !== undefined
      ? Number(data.riskPercent)
      : RISK_PERCENT;
    if (!Number.isFinite(riskPercent) || riskPercent <= 0 || riskPercent > RISK_PERCENT) {
      return invalid("Risk percent must be positive and no greater than 0.5");
    }
    if (![1, 1.5, 2].includes(rewardRiskRatio)) {
      return invalid("Reward-to-risk ratio must be 1, 1.5 or 2");
    }

    const integration =
      window.GoldGuardHistoricalIntegration;

    if (
      !integration ||
      typeof integration.analyze !== "function"
    ) {
      return invalid("Historical integration missing");
    }

    if (!data || typeof data !== "object") {
      return invalid("Historical data missing");
    }

    if (data.strategy === "GLP") {
      if (typeof data.newsStatusAt !== "function") {
        return invalid("GLP requires a time-indexed verified historical news provider");
      }
    } else if (typeof data.newsBlocked !== "boolean") {
      return invalid("News status must be verified");
    }

    const h1 = validateTimeframe(data.h1, "H1");
    const m15 = validateTimeframe(data.m15, "M15");
    const m5 = validateTimeframe(data.m5, "M5");

    if (!h1.valid || !m15.valid || !m5.valid) {
      return invalid(
        !h1.valid ? h1.reason :
        !m15.valid ? m15.reason :
        m5.reason
      );
    }

    const costResult =
      validateExecutionCosts(data.executionCosts);

    if (!costResult.valid) {
      return invalid(costResult.reason);
    }

    const costCalculator = costResult.calculator;
    const costSettings = costResult.settings;
    const costConfig = costResult.config;

    const priceMode = costConfig.spreadMode === "PRICE";
    const pointSize = priceMode ? null : costConfig.pointSize;
    const lots = costConfig.lots;

    // Every M5 candle used for execution must
    // contain its actual historical spread.

    for (let i = 0; i < m5.candles.length; i++) {

      const spreadValue = priceMode ? m5.candles[i].spreadPrice : m5.candles[i].spread;
      if (!Number.isFinite(spreadValue) || spreadValue < 0) {
        return invalid(
          "Historical M5 spread missing or invalid at index " + i
        );
      }
    }

    function spreadPrice(candle) {
      return priceMode ? candle.spreadPrice : candle.spread * pointSize;
    }

    function spreadOverride(candle) {
      return priceMode ? { spreadPrice: candle.spreadPrice } : candle.spread;
    }

    function askPrice(bidPrice, candle) {
      return bidPrice + spreadPrice(candle);
    }

    function calculateExecution(
      action,
      direction,
      bidPrice,
      candle
    ) {

      const result = costCalculator.calculateExecution(
        action,
        direction,
        bidPrice,
        costSettings,
        spreadOverride(candle)
      );

      if (
        !result ||
        !Number.isFinite(result.executionPrice) ||
        result.executionPrice <= 0
      ) {
        throw new Error("Invalid calculated execution price");
      }

      return result;
    }

    function calculateCommission(action) {

      const result = costCalculator.calculateCommission(
        lots,
        costSettings,
        action
      );

      if (
        !result ||
        result.valid !== true ||
        !Number.isFinite(result.commission) ||
        result.commission < 0
      ) {
        throw new Error("Invalid calculated commission");
      }

      if (
        result.currency !== costConfig.commissionCurrency
      ) {
        throw new Error("Commission currency mismatch");
      }

      return result.commission;
    }

    const trades = [];

    const statistics = {

      candlesProcessed: 0,
      signalsChecked: 0,
      waitSignals: 0,
      invalidSignals: 0,
      unfilledSignals: 0,
      wins: 0,
      losses: 0,
      breakEven: 0

    };

    let openTrade = null;
    let pendingEntry = null;

    let equity = 100;
    let peakEquity = 100;
    let maxDrawdown = 0;

    let totalCommission = 0;

    function closeTrade(candle, bidReference, outcome) {

      const trade = openTrade;

      const exitExecution = calculateExecution(
        "EXIT",
        trade.direction,
        bidReference,
        candle
      );

      const exitPrice = exitExecution.executionPrice;

      const riskDistance = Math.abs(
        trade.entry - trade.stopLoss
      );

      if (riskDistance <= 0) {
        throw new Error("Invalid trade risk distance");
      }

      const rMultiple = trade.direction === "BUY"

        ? (exitPrice - trade.entry) / riskDistance

        : (trade.entry - exitPrice) / riskDistance;

      const recordedRMultiple = Number(rMultiple.toFixed(4));
      const profitPercent = recordedRMultiple * riskPercent;

      // This equity model includes price-based spread
      // and slippage through the executable fill prices.
      // Monetary commission is reported separately.

      equity *= 1 + profitPercent / 100;

      peakEquity = Math.max(peakEquity, equity);

      const drawdown =
        (peakEquity - equity) / peakEquity * 100;

      maxDrawdown = Math.max(maxDrawdown, drawdown);

      const exitCommission = calculateCommission("EXIT");

      totalCommission += exitCommission;

      const actualOutcome = recordedRMultiple > 0
        ? "WIN"
        : recordedRMultiple < 0 ? "LOSS" : "BREAK_EVEN";

      if (actualOutcome === "WIN") statistics.wins++;
      else if (actualOutcome === "LOSS") statistics.losses++;
      else statistics.breakEven++;

      trades.push({

        direction: trade.direction,

        signalTime: trade.signalTime,
        entryTime: trade.entryTime,
        exitTime: candle.timestamp,

        entry: trade.entry,
        stopLoss: trade.stopLoss,
        takeProfit: trade.takeProfit,

        exitPrice: exitPrice,

        outcome: actualOutcome,

        exitReason: outcome,

        rMultiple: recordedRMultiple,

        profitPercent: Number(
          profitPercent.toFixed(4)
        ),

        entrySpreadPoints: trade.entrySpreadPoints,
        exitSpreadPoints: priceMode ? null : candle.spread,
        entrySpreadPrice: trade.entrySpreadPrice,
        exitSpreadPrice: spreadPrice(candle),

        entrySlippagePrice: trade.entrySlippagePrice,
        exitSlippagePrice: exitExecution.slippageCost,

        entryCommission: trade.entryCommission,
        exitCommission: exitCommission,

        totalCommission: Number(
          (trade.entryCommission + exitCommission).toFixed(8)
        ),

        commissionCurrency: costConfig.commissionCurrency

      });

      openTrade = null;
    }

    function manageTrade(candle) {

      const trade = openTrade;

      const bidOpen = candle.open;
      const bidHigh = candle.high;
      const bidLow = candle.low;

      const askOpen = askPrice(bidOpen, candle);
      const askHigh = askPrice(bidHigh, candle);
      const askLow = askPrice(bidLow, candle);

      let hitSL = false;
      let hitTP = false;

      let exitReference = null;
      let exitReason = null;

      if (trade.direction === "BUY") {

        // BUY positions close against Bid.

        if (bidOpen <= trade.stopLoss) {

          exitReference = bidOpen;
          exitReason = "STOP_LOSS_GAP";

        } else if (bidOpen >= trade.takeProfit) {

          // Do not grant favourable TP gap improvement.

          exitReference = trade.takeProfit;
          exitReason = "TAKE_PROFIT_GAP";

        } else {

          hitSL = bidLow <= trade.stopLoss;
          hitTP = bidHigh >= trade.takeProfit;

          if (hitSL) {
            exitReference = trade.stopLoss;
            exitReason = "STOP_LOSS";
          } else if (hitTP) {
            exitReference = trade.takeProfit;
            exitReason = "TAKE_PROFIT";
          }
        }

      } else {

        // SELL positions close against Ask.

        if (askOpen >= trade.stopLoss) {

          // Pass the original Bid open.
          // The execution calculator adds the historical
          // spread once to reconstruct the executable Ask.
          // Passing askOpen here would apply spread twice.

          exitReference = bidOpen;
          exitReason = "STOP_LOSS_GAP";

        } else if (askOpen <= trade.takeProfit) {

          // Do not grant favourable TP gap improvement.

          exitReference =
            trade.takeProfit - spreadPrice(candle);

          exitReason = "TAKE_PROFIT_GAP";

        } else {

          hitSL = askHigh >= trade.stopLoss;
          hitTP = askLow <= trade.takeProfit;

          if (hitSL) {

            exitReference =
              trade.stopLoss - spreadPrice(candle);

            exitReason = "STOP_LOSS";

          } else if (hitTP) {

            exitReference =
              trade.takeProfit - spreadPrice(candle);

            exitReason = "TAKE_PROFIT";

          }
        }
      }

      // SL-first is retained if both intrabar
      // levels are reached within the same candle.

      if (exitReference !== null) {
        closeTrade(candle, exitReference, exitReason);
      }
    }

    function executePendingEntry(candle) {

      const signal = pendingEntry;
      pendingEntry = null;

      const entryExecution = calculateExecution(
        "ENTRY",
        signal.direction,
        candle.open,
        candle
      );

      const entry = entryExecution.executionPrice;
      const stopLoss = signal.stopLoss;

      if (
        !Number.isFinite(entry) ||
        entry <= 0 ||
        !Number.isFinite(stopLoss) ||
        stopLoss <= 0
      ) {
        statistics.invalidSignals++;
        return;
      }

      if (
        signal.direction === "BUY" &&
        stopLoss >= entry
      ) {
        statistics.invalidSignals++;
        return;
      }

      if (
        signal.direction === "SELL" &&
        stopLoss <= entry
      ) {
        statistics.invalidSignals++;
        return;
      }

      const riskDistance = Math.abs(
        entry - stopLoss
      );

      if (
        !Number.isFinite(riskDistance) ||
        riskDistance <= 0
      ) {
        statistics.invalidSignals++;
        return;
      }

      const rewardDistance =
        riskDistance * rewardRiskRatio;

      const takeProfit = signal.direction === "BUY"

        ? entry + rewardDistance

        : entry - rewardDistance;

      const entryCommission = calculateCommission("ENTRY");

      totalCommission += entryCommission;

      openTrade = {

        direction: signal.direction,

        signalTime: signal.signalTime,
        entryTime: candle.timestamp,

        entry: entry,
        stopLoss: stopLoss,
        takeProfit: takeProfit,

        entrySpreadPoints: priceMode ? null : candle.spread,
        entrySpreadPrice: spreadPrice(candle),

        entrySlippagePrice: entryExecution.slippageCost,

        entryCommission: entryCommission,

        commissionCurrency: costConfig.commissionCurrency

      };

      // Check the entry candle using executable
      // Bid/Ask prices and the same candle spread.

      manageTrade(candle);
    }

    for (let i = 0; i < m5.candles.length; i++) {

      const current = m5.candles[i];

      const decisionTime =
        current.timestampMs + TIMEFRAMES.M5;

      statistics.candlesProcessed++;

      if (openTrade) {
        manageTrade(current);
        continue;
      }

      if (pendingEntry) {
        executePendingEntry(current);
        continue;
      }

      const closedH1 =
        closedCandles(h1, "H1", decisionTime);

      const closedM15 =
        closedCandles(m15, "M15", decisionTime);

      const closedM5 =
        closedCandles(m5, "M5", decisionTime);

      if (
        closedH1.length < 50 ||
        closedM15.length < 12 ||
        closedM5.length < 3
      ) {
        continue;
      }

      statistics.signalsChecked++;

      let decisionNewsStatus = null;
      if (data.strategy === "GLP") {
        try {
          decisionNewsStatus = data.newsStatusAt(decisionTime);
        } catch (error) {
          decisionNewsStatus = null;
        }
      }

      const analysis = integration.analyze({

        symbol: data.symbol || "XAUUSD",

        h1: closedH1,
        m15: closedM15,
        m5: closedM5,

        newsBlocked: data.newsBlocked,
        strategy: data.strategy || "BASELINE",
        newsStatus: data.strategy === "GLP" ? decisionNewsStatus : data.newsStatus,
        glpConfig: data.strategy === "GLP"
          ? Object.assign({}, data.glpConfig || {}, { targetR: rewardRiskRatio, riskPercent: riskPercent })
          : data.glpConfig,
        closedCandles: true

      });

      if (
        !analysis ||
        !analysis.result ||
        !["BUY", "SELL"].includes(
          analysis.result.status
        )
      ) {
        statistics.waitSignals++;
        continue;
      }

      const signal = analysis.result;

      const entry = signal.entry;
      const stopLoss = signal.stopLoss;
      const takeProfit = signal.takeProfit;

      if (
        !Number.isFinite(entry) ||
        !Number.isFinite(stopLoss) ||
        !Number.isFinite(takeProfit) ||
        entry <= 0 ||
        stopLoss <= 0 ||
        takeProfit <= 0
      ) {
        statistics.invalidSignals++;
        continue;
      }

      if (
        signal.status === "BUY" &&
        !(stopLoss < entry && takeProfit > entry)
      ) {
        statistics.invalidSignals++;
        continue;
      }

      if (
        signal.status === "SELL" &&
        !(stopLoss > entry && takeProfit < entry)
      ) {
        statistics.invalidSignals++;
        continue;
      }

      pendingEntry = {

        direction: signal.status,

        signalTime: current.timestamp,

        stopLoss: stopLoss

      };
    }

    if (pendingEntry) {
      statistics.unfilledSignals++;
    }

    const totalClosed =
      statistics.wins + statistics.losses + statistics.breakEven;

    const winRate = totalClosed > 0
      ? statistics.wins / totalClosed * 100
      : 0;

    const grossReturnPercent = Number(
      (equity - 100).toFixed(4)
    );

    // Commission is deliberately not deducted from
    // percentage equity without a verified conversion
    // between commission currency and account risk money.

    const netReturnPercent =
      totalCommission === 0
        ? grossReturnPercent
        : null;

    // Win/loss classification is price-based until commission can
    // be converted into the account's risk currency. Never label it
    // as a net win rate when monetary commission remains unconverted.
    const grossWinRate = Number(winRate.toFixed(2));
    const netWinRate =
      totalCommission === 0 && totalClosed > 0
        ? grossWinRate
        : null;
    const performanceStatus =
      totalCommission === 0
        ? (totalClosed > 0
            ? "NET_PERFORMANCE_AVAILABLE"
            : "INSUFFICIENT_CLOSED_TRADES")
        : "GROSS_ONLY_COMMISSION_NOT_CONVERTED";

    return {

      valid: true,

      status: "COMPLETED",

      version: VERSION,

      mode: "HISTORICAL SIMULATION ONLY",

      symbol: data.symbol || "XAUUSD",

      riskPercent: riskPercent,

      rewardRiskRatio: "1:" + rewardRiskRatio,

      executionModel: "NEXT M5 CANDLE OPEN",

      priceBasis: "HISTORICAL BID OHLC",

      executionCosts: {

        enabled: true,
        executionReadiness: false,
        spreadMode: priceMode ? "PRICE" : "POINTS",

        broker: costConfig.broker || null,

        account: costConfig.account || null,

        symbol: data.symbol || "XAUUSD",

        pointSize: pointSize,

        spreadSource: priceMode ? "DUKASCOPY TICK-DERIVED RAW PRICE SPREAD" : "HISTORICAL M5 CANDLE POINTS",
        spreadPriceFallback: priceMode ? costConfig.spreadPrice : null,
        slippagePoints: priceMode ? null : costConfig.slippagePoints,
        slippagePrice: priceMode ? costConfig.slippagePrice : null,

        commissionPerLot: costConfig.commissionPerLot,

        commissionMode: costConfig.commissionMode,

        commissionCurrency: costConfig.commissionCurrency,

        lots: lots,

        commissionTotal: Number(
          totalCommission.toFixed(8)
        ),

        commissionIncludedInEquity: false

      },

      statistics: statistics,

      totalTrades: trades.length,

      // Backward-compatible alias: winRate is a gross, price-based rate.
      winRate: grossWinRate,
      grossWinRate: grossWinRate,
      netWinRate: netWinRate,
      performanceStatus: performanceStatus,

      grossReturnPercent: grossReturnPercent,

      netReturnPercent: netReturnPercent,

      maxDrawdownPercent: Number(
        maxDrawdown.toFixed(4)
      ),

      startingEquity: 100,

      endingEquity: Number(equity.toFixed(4)),

      returnBasis: "RISK_NORMALIZED_FIXED_PERCENT_PER_TRADE",

      riskModel: {
        riskPercentPerTrade: riskPercent,
        compounding: true,
        lotSizeUsedForCommissionOnly: true,
        monetaryPnlFromLotSize: false
      },

      trades: trades,

      openTrade: openTrade,

      assumptions: [

        "Historical OHLC candles are Bid prices.",

        priceMode
          ? "Historical M5 spread is supplied directly as a price difference derived from synchronized Dukascopy Ask-Bid ticks; no broker point size is inferred."
          : "Historical M5 spread is supplied in broker points.",

        priceMode
          ? "Ask prices are reconstructed using the raw tick-derived price spread."
          : "Ask prices are reconstructed using historical spread and configured point size.",

        "BUY entries execute at Ask with adverse slippage.",

        "SELL entries execute at Bid with adverse slippage.",

        "BUY exits execute at Bid with adverse slippage.",

        "SELL exits execute at Ask with adverse slippage.",

        "Historical spread is applied once through executable prices.",

        "Signals use only fully closed historical candles.",

        "Entry uses the next M5 candle open.",

        "Original signal stop loss is preserved.",

        "Take profit is recalculated from actual next-open entry using configured reward-to-risk ratio " + rewardRiskRatio + "R.",

        "Entry candle is checked for stop loss and take profit.",

        "Gap-through stop losses use the adverse opening price.",

        "Favourable take-profit gaps do not improve the TP fill.",

        "Stop loss is prioritised if both intrabar exit levels are touched.",

        "Equity returns are risk-normalized using the fixed configured risk percentage per trade; lot size is used for commission calculation only and does not calculate monetary P&L.",

        "Commission is reported separately and is not deducted from equity without monetary conversion inputs.",

        data.strategy === "GLP"
          ? "GLP historical news status is evaluated at each signal decision timestamp; missing or unverified coverage returns WAIT."
          : "News block is constant for the entire test.",

        "One open trade maximum.",

        "Unclosed trades are excluded from closed-trade statistics.",

        "Signals without a following M5 candle remain unfilled."

      ]

    };
  }

  window.GoldGuardBacktest = {

    run: run,

    version: VERSION,

    mode: "HISTORICAL SIMULATION ONLY"

  };

  console.log(
    "GoldGuard Backtest Engine V1.3 loaded."
  );

})();
