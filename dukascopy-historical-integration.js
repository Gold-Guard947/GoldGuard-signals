/*
 GOLDGUARD DUKASCOPY HISTORICAL INTEGRATION V1.0
 Bridges normalized Dukascopy Bid/Ask candles to GoldGuard's existing
 historical validator and, only with explicit tick-derived M5 spread
 points, to the unchanged backtest-engine input contract.

 Historical research only. No live feed. No execution. No spread inferred
 from candle OHLC extrema. No defaults for point size or execution costs.
*/
(function (root, factory) {
  "use strict";
  const api = factory();
  if (typeof module === "object" && module.exports) module.exports = api;
  if (root) root.GoldGuardDukascopyHistoricalIntegration = api;
})(typeof globalThis !== "undefined" ? globalThis : this, function () {
  "use strict";

  const VERSION = "1.0";
  const TIMEFRAMES = Object.freeze(["H1", "M15", "M5"]);

  function fail(message) { throw new Error(message); }

  function assertDataset(dataset, timeframe, side) {
    if (!dataset || dataset.timeframe !== timeframe || dataset.side !== side ||
        !Array.isArray(dataset.candles) || dataset.candles.length === 0) {
      fail(timeframe + " " + side.toUpperCase() + " normalized dataset is missing or invalid");
    }
  }

  function toValidatorCandles(dataset) {
    return dataset.candles.map(c => ({
      timestampMs: c.timestamp,
      open: c.open,
      high: c.high,
      low: c.low,
      close: c.close,
      tickVolume: c.volume
    }));
  }

  function validateBundle(bundle, validator, options) {
    if (!bundle || bundle.provider !== "Dukascopy" || bundle.symbol !== "XAUUSD" ||
        !bundle.timeframes) fail("A normalized Dukascopy XAUUSD bundle is required");
    if (!validator || typeof validator.validate !== "function") {
      fail("GoldGuard Historical Data Validator V2.0 is unavailable");
    }

    const results = {};
    TIMEFRAMES.forEach(tf => {
      const aligned = bundle.timeframes[tf];
      if (!aligned || !aligned.matched || !Array.isArray(aligned.matched) || aligned.matched.length === 0) {
        fail(tf + " has no matched Bid/Ask candles");
      }
      ["bid", "ask"].forEach(side => {
        const dataset = {
          timeframe: tf,
          candles: aligned.matched.map(pair => pair[side])
        };
        const result = validator.validate(
          toValidatorCandles(dataset),
          tf,
          Object.assign({ checkGaps: false, requireSpread: false, requireTickVolume: false }, options || {})
        );
        results[tf + side.toUpperCase()] = result;
      });
    });

    const invalid = Object.keys(results).filter(key =>
      !results[key] || results[key].valid !== true || results[key].complete !== true
    );
    const fullyAligned = TIMEFRAMES.every(tf => bundle.timeframes[tf].fullyAligned === true);
    const warnings = Object.keys(results).flatMap(key =>
      (results[key] && Array.isArray(results[key].warnings) ? results[key].warnings : [])
        .map(message => ({ dataset: key, message }))
    );

    return Object.freeze({
      valid: invalid.length === 0 && fullyAligned,
      status: invalid.length ? "FAIL" : !fullyAligned ? "INCOMPLETE_ALIGNMENT" : warnings.length ? "VALIDATED_WITH_WARNINGS" : "VALIDATED",
      provider: "Dukascopy",
      symbol: "XAUUSD",
      mode: "HISTORICAL RESEARCH ONLY",
      executionEnabled: false,
      fullyAligned,
      invalidDatasets: Object.freeze(invalid),
      warnings: Object.freeze(warnings),
      results: Object.freeze(results),
      note: "Gap inspection is disabled until Dukascopy session and timezone semantics are independently verified. Validator warnings remain visible."
    });
  }

  function formatEngineTimestamp(timestamp) {
    const d = new Date(timestamp);
    if (!Number.isFinite(d.getTime())) fail("Invalid candle timestamp");
    const pad = n => String(n).padStart(2, "0");
    return d.getUTCFullYear() + "." + pad(d.getUTCMonth() + 1) + "." +
      pad(d.getUTCDate()) + " " + pad(d.getUTCHours()) + ":" +
      pad(d.getUTCMinutes()) + ":" + pad(d.getUTCSeconds());
  }

  function toEngineCandles(dataset, spreadPointsByTimestamp) {
    return dataset.candles.map(c => {
      const candle = {
        Timestamp: formatEngineTimestamp(c.timestamp),
        Open: c.open, High: c.high, Low: c.low, Close: c.close
      };
      if (dataset.timeframe === "M5") {
        const spread = spreadPointsByTimestamp[String(c.timestamp)];
        if (typeof spread !== "number" || !Number.isFinite(spread) || spread < 0) {
          fail("Missing or invalid tick-derived M5 spread points at " + c.isoTime);
        }
        candle.Spread = spread;
      }
      if (c.volume !== null) candle.TickVolume = c.volume;
      return candle;
    });
  }

  function buildBacktestInput(bundle, options) {
    const opts = options || {};
    if (!bundle || bundle.provider !== "Dukascopy" || bundle.symbol !== "XAUUSD") {
      fail("A normalized Dukascopy XAUUSD bundle is required");
    }
    if (typeof opts.newsBlocked !== "boolean") fail("Verified newsBlocked boolean is required");
    if (!opts.executionCosts || typeof opts.executionCosts !== "object") {
      fail("Explicit executionCosts configuration is required");
    }
    if (typeof opts.pointSize !== "number" || !Number.isFinite(opts.pointSize) || opts.pointSize <= 0) {
      fail("Verified positive pointSize is required");
    }
    if (!opts.spreadPointsByTimestamp || typeof opts.spreadPointsByTimestamp !== "object" ||
        Array.isArray(opts.spreadPointsByTimestamp)) {
      fail("Tick-derived spreadPointsByTimestamp is required; candle OHLC cannot be used to infer spread");
    }
    if (bundle.fullyAligned !== true) fail("All H1, M15 and M5 Bid/Ask timestamps must align before backtesting");

    TIMEFRAMES.forEach(tf => {
      const aligned = bundle.timeframes && bundle.timeframes[tf];
      if (!aligned || aligned.fullyAligned !== true || !aligned.matched || aligned.matched.length === 0) {
        fail(tf + " Bid/Ask alignment is incomplete");
      }
    });

    const m5Timestamps = bundle.timeframes.M5.matched.map(pair => String(pair.timestamp));
    const spreadKeys = Object.keys(opts.spreadPointsByTimestamp);
    if (spreadKeys.length !== m5Timestamps.length ||
        m5Timestamps.some(key => !Object.prototype.hasOwnProperty.call(opts.spreadPointsByTimestamp, key))) {
      fail("Tick-derived spread map must contain exactly one value for every M5 candle timestamp");
    }

    const datasets = {};
    TIMEFRAMES.forEach(tf => {
      const aligned = bundle.timeframes[tf];
      const bidDataset = {
        timeframe: tf,
        candles: aligned.matched.map(pair => pair.bid)
      };
      datasets[tf] = toEngineCandles(bidDataset, opts.spreadPointsByTimestamp);
    });

    const costs = Object.assign({}, opts.executionCosts);
    if (costs.pointSize !== opts.pointSize) {
      fail("executionCosts.pointSize must match the explicitly verified pointSize");
    }

    return Object.freeze({
      symbol: "XAUUSD",
      provider: "Dukascopy",
      h1: Object.freeze(datasets.H1),
      m15: Object.freeze(datasets.M15),
      m5: Object.freeze(datasets.M5),
      newsBlocked: opts.newsBlocked,
      executionCosts: Object.freeze(costs),
      mode: "HISTORICAL RESEARCH ONLY",
      providerCandleSide: "BID",
      askCandlesPreservedSeparately: true,
      spreadSource: "SYNCHRONIZED TICK QUOTES; EXPLICIT POINT CONVERSION"
    });
  }

  return Object.freeze({
    version: VERSION,
    mode: "HISTORICAL RESEARCH ONLY",
    validateBundle,
    buildBacktestInput
  });
});
