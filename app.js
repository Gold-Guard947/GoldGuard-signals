/*
 GOLDGUARD DASHBOARD CONNECTION V1.4

 Historical market-data and backtest connection.
 Explicit execution-cost inputs are required before a backtest.
 Historical data only. No live trading or trade execution.
*/
(function () {
  "use strict";

  function formatPrice(value) {
    return Number.isFinite(value) ? value.toFixed(2) : "Not set";
  }
  function element(id) { return document.getElementById(id); }
  function setText(id, value) {
    const node = element(id);
    if (node) node.textContent = value;
  }
  function renderSignal(response) {
    const result = response && (response.result || response);
    if (!result) return;
    const signal = document.querySelector(".wait");
    const reason = document.querySelector(".wait + .sub");
    const metrics = document.querySelectorAll(".grid .metric strong");
    if (!signal || !reason || metrics.length < 4) return;
    signal.textContent = result.status || "WAIT";
    reason.textContent = result.status === "WAIT"
      ? result.reason || response.reason || "No verified setup"
      : "Historical analysis only. Not a live signal.";
    metrics[0].textContent = formatPrice(result.entry);
    metrics[1].textContent = formatPrice(result.stopLoss);
    metrics[2].textContent = formatPrice(result.takeProfit);
    metrics[3].textContent = Number.isFinite(result.riskPercent)
      ? result.riskPercent + "% maximum" : "0.5% maximum";
  }

  function readCosts() {
    const values = {
      pointSize: Number(element("cost-point-size").value),
      spreadPoints: 0,
      slippagePoints: Number(element("cost-slippage").value),
      commissionPerLot: Number(element("cost-commission").value),
      commissionCurrency: element("cost-currency").value.trim(),
      commissionMode: element("cost-mode").value,
      lots: Number(element("cost-lots").value),
      broker: "Exness",
      account: "Standard",
      symbol: "XAUUSD"
    };
    const required = ["pointSize", "slippagePoints", "commissionPerLot", "lots"];
    for (const key of required) {
      if (element("cost-" + ({
        pointSize: "point-size",
        slippagePoints: "slippage",
        commissionPerLot: "commission",
        lots: "lots"
      })[key]).value.trim() === "") {
        throw new Error("Complete all execution-cost fields before running the backtest.");
      }
      if (!Number.isFinite(values[key])) throw new Error("Invalid execution-cost value: " + key);
    }
    if (values.pointSize <= 0 || values.slippagePoints < 0 ||
        values.commissionPerLot < 0 || values.lots <= 0) {
      throw new Error("Point size and lots must be above zero. Slippage and commission cannot be negative.");
    }
    if (!values.commissionCurrency) throw new Error("Commission currency is required.");
    if (!["PER_SIDE", "ROUND_TURN"].includes(values.commissionMode)) {
      throw new Error("Select a valid commission mode.");
    }
    return values;
  }

  function clearPerformance() {
    const panel = element("performance-results");
    if (panel) panel.hidden = true;
    const body = element("performance-trades-body");
    if (body) body.replaceChildren();
    for (const id of [
      "performance-status", "performance-trades", "performance-win-rate", "performance-outcomes",
      "performance-expectancy", "performance-factor", "performance-drawdown",
      "performance-return", "performance-commission", "performance-net",
      "performance-explanation", "performance-open-trade", "performance-trade-count"
    ]) setText(id, "");
  }

  function renderPerformance(report, backtest) {
    const panel = element("performance-results");
    if (!panel) throw new Error("Performance report panel is missing.");
    if (!report || report.valid !== true || typeof report.status !== "string") {
      throw new Error(report && report.reason || "Performance report could not be validated.");
    }
    panel.hidden = false;
    setText("performance-status", report.status.replaceAll("_", " "));
    setText("performance-trades", String(report.closedTrades));
    setText("performance-win-rate", report.grossWinRate === null ? "—" : report.grossWinRate + "% (gross)");
    setText("performance-outcomes", report.wins + " wins • " + report.losses + " losses • " + report.breakEven + " break-even");
    setText("performance-expectancy", report.grossExpectancyR === null ? "—" : report.grossExpectancyR + "R (gross)");
    setText("performance-factor", report.grossProfitFactor === null ? "—" : report.grossProfitFactor + " (gross)");
    setText("performance-drawdown", report.grossMaxDrawdownPercent === null ? "—" : report.grossMaxDrawdownPercent + "% (gross)");
    setText("performance-return", report.grossReturnPercent === null ? "—" : report.grossReturnPercent + "% (risk-normalized, gross)");
    setText("performance-commission", report.commission.total + " " + report.commission.currency);
    setText("performance-net", report.netMetricsAvailable
      ? "Net metrics available only under zero monetary commission in this model."
      : "NET METRICS WITHHELD — commission has not been converted into account currency.");
    setText("performance-explanation", report.explanation + " Equity return is risk-normalized at the engine risk setting; entered lot size affects commission only, not monetary P&L.");
    setText("performance-open-trade", backtest.openTrade
      ? "One position remains open at the end of the historical window; it is excluded from closed-trade statistics."
      : "No open position remains at the end of this historical window.");
    const body = element("performance-trades-body");
    body.replaceChildren();
    for (const trade of backtest.trades) {
      const row = document.createElement("tr");
      const cells = [
        trade.direction, trade.entryTime, trade.exitTime, trade.outcome,
        Number(trade.rMultiple).toFixed(2) + "R",
        Number(trade.entry).toFixed(2),
        Number(trade.exitPrice).toFixed(2),
        Number(trade.totalCommission).toFixed(4) + " " + trade.commissionCurrency
      ];
      for (const value of cells) {
        const cell = document.createElement("td");
        cell.textContent = value;
        row.appendChild(cell);
      }
      body.appendChild(row);
    }
    setText("performance-trade-count", backtest.trades.length + " closed trades");
  }


  function validateHistoricalQuality(data) {
    const adapter = window.GoldGuardDataAdapter;
    const validator = window.GoldGuardHistoricalDataValidatorV20;
    if (!adapter || typeof adapter.convertCandles !== "function" ||
        !validator || typeof validator.validate !== "function") {
      throw new Error("Historical data quality validator is not connected.");
    }
    const frames = [
      { key: "h1", timeframe: "H1" },
      { key: "m15", timeframe: "M15" },
      { key: "m5", timeframe: "M5" }
    ];
    const results = {};
    let totalGaps = 0;
    for (const frame of frames) {
      const converted = adapter.convertCandles(data[frame.key]);
      if (!converted || converted.valid !== true || !Array.isArray(converted.candles)) {
        throw new Error(frame.timeframe + " normalization failed: " +
          (converted && converted.reason || "invalid normalized candles"));
      }
      const result = validator.validate(converted.candles, frame.timeframe, {
        timezone: "UTC",
        requireSpread: false,
        requireTickVolume: false,
        maxGapChecks: 100000,
        maxIssues: 5
      });
      if (!result || result.valid !== true || result.complete !== true) {
        throw new Error(frame.timeframe + " quality validation failed or was incomplete: " +
          (result && result.errors && result.errors[0] ||
           result && result.warnings && result.warnings[0] || "unknown validation error"));
      }
      results[frame.timeframe] = result;
      totalGaps += result.stats.detectedGaps;
    }
    return { timeframes: results, totalGaps, timestampBasis: "UTC ASSUMPTION — PROVIDER TIMEZONE NOT INDEPENDENTLY VERIFIED" };
  }

  function renderDataQuality(quality) {
    const panel = element("historical-data-quality");
    if (!panel) return;
    const rows = ["H1", "M15", "M5"].map(tf => {
      const stats = quality.timeframes[tf].stats;
      return tf + ": " + stats.candleCount + " candles; " +
        stats.detectedGaps + " missing intervals; " +
        stats.missingSpread + " missing spreads; " +
        stats.missingTickVolume + " missing tick-volume values.";
    });
    panel.textContent = quality.timestampBasis + ". " + rows.join(" ");
  }

  function connectHistoricalTest() {
    const button = element("run-historical-test");
    const fromInput = element("test-from");
    const toInput = element("test-to");
    const status = element("historical-test-status");
    if (!button || !fromInput || !toInput || !status) {
      console.error("Historical test panel elements missing.");
      return;
    }
    button.addEventListener("click", async function () {
      clearPerformance();
      const from = fromInput.value;
      const to = toInput.value;
      if (!from || !to) { status.textContent = "Please select both dates."; return; }
      if (to < from) { status.textContent = "End date must be after start date."; return; }
      const newsAcknowledgement = element("acknowledge-news-off");
      if (!newsAcknowledgement || newsAcknowledgement.checked !== true) {
        status.textContent = "Backtest blocked: acknowledge that the economic news filter is not connected and will be OFF for this historical test.";
        return;
      }
      const timestampAcknowledgement = element("acknowledge-timestamp-utc");
      if (!timestampAcknowledgement || timestampAcknowledgement.checked !== true) {
        status.textContent = "Backtest blocked: acknowledge that provider timestamps are currently interpreted as UTC, but AlgoSpecial's timezone has not been independently verified.";
        return;
      }
      let costs;
      try { costs = readCosts(); }
      catch (error) { status.textContent = error.message; return; }
      button.disabled = true;
      status.textContent = "Fetching and validating historical H1, M15 and M5 candles...";
      try {
        const marketData = window.GoldGuardMarketData;
        const engine = window.GoldGuardBacktest;
        const reporter = window.GoldGuardPerformanceReport;
        if (!marketData || typeof marketData.fetchHistorical !== "function" ||
            !engine || typeof engine.run !== "function" ||
            !reporter || typeof reporter.create !== "function") {
          throw new Error("Historical backtest components are not all connected.");
        }
        const newsBlocked = false;
        const fetched = await marketData.fetchHistorical(from, to, newsBlocked);
        if (!fetched || fetched.valid !== true) throw new Error(fetched && fetched.reason || "Historical data fetch failed.");
        const dataQuality = validateHistoricalQuality(fetched.data);
        renderDataQuality(dataQuality);
        if (fetched.data.m5.some(candle => candle.Spread === null)) {
          throw new Error("Backtest blocked: one or more M5 candles have missing historical spread.");
        }
        if (dataQuality.totalGaps > 0) {
          const gapAcknowledgement = element("acknowledge-data-gaps");
          if (!gapAcknowledgement || gapAcknowledgement.checked !== true) {
            status.textContent = "Backtest blocked: the validator found " + dataQuality.totalGaps +
              " missing candle intervals across H1, M15 and M5. Review the data-quality summary, acknowledge that gaps may affect results, then run again.";
            return;
          }
        }
        status.textContent = "Historical candles passed structural validation. Running chronological backtest...";
        const backtest = engine.run({
          symbol: fetched.data.symbol,
          h1: fetched.data.h1,
          m15: fetched.data.m15,
          m5: fetched.data.m5,
          newsBlocked: newsBlocked,
          executionCosts: costs
        });
        if (!backtest || backtest.valid !== true) throw new Error(backtest && backtest.reason || "Backtest engine rejected the data.");
        const report = reporter.create(backtest);
        renderPerformance(report, backtest);
        renderSignal({ status: "WAIT", reason: "Historical backtest completed. This is not a live signal." });
        status.textContent = "Historical backtest completed. " + backtest.totalTrades +
          " closed trades. Validator-detected missing intervals: " + dataQuality.totalGaps +
          ". Timestamp basis: UTC assumption, not independently provider-verified. News block was OFF. Historical simulation only.";
      } catch (error) {
        clearPerformance();
        status.textContent = "Backtest not completed: " + error.message;
      } finally {
        button.disabled = false;
      }
    });
  }

  function start() {
    if (!window.GoldGuardHistoricalIntegration) {
      console.error("Historical Integration missing.");
      return;
    }
    window.GoldGuardDashboard = {
      update: function (data) {
        const response = window.GoldGuardHistoricalIntegration.analyze(data);
        renderSignal(response);
        return response;
      }
    };
    connectHistoricalTest();
    window.GoldGuardDashboard.update({});
    console.log("GoldGuard Dashboard V1.4 connected.");
  }
  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", start);
  } else {
    start();
  }
})();
