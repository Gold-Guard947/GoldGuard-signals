/*
 GOLDGUARD MARKET DATA V1.4
 Historical XAUUSD market-data connection.
 Provider: AlgoSpecial | Timeframes: H1, M15, M5
 Historical data only. No live feed, fabricated prices, or trade execution.
*/
(function () {
  "use strict";
  const API_URL = "https://www.algospecial.com/api/ohlc.php";
  const TIMEFRAMES = ["H1", "M15", "M5"];
  // Provider documentation is inconsistent about larger limits. Keep the
  // conservative 2,000-row cap for every timeframe until clarified.
  const MAX_PREVIEW_ROWS = 2000;

  function validCalendarDate(value) {
    if (typeof value !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
    const p = value.split("-").map(Number);
    const date = new Date(0);
    date.setUTCFullYear(p[0], p[1] - 1, p[2]);
    date.setUTCHours(0, 0, 0, 0);
    return date.getUTCFullYear() === p[0] && date.getUTCMonth() === p[1] - 1 && date.getUTCDate() === p[2];
  }

  function validateDates(from, to) {
    if (!validCalendarDate(from) || !validCalendarDate(to)) throw new Error("Invalid calendar date; use YYYY-MM-DD");
    const start = Date.parse(from + "T00:00:00Z");
    const end = Date.parse(to + "T00:00:00Z");
    if (end < start || (end - start) / 86400000 > 30) throw new Error("Date range must be 31 calendar days or less");
  }

  function parseTimestamp(value) {
    if (typeof value !== "string") return null;
    const m = value.match(/^(\d{4})\.(\d{2})\.(\d{2}) (\d{2}):(\d{2}):(\d{2})$/);
    if (!m) return null;
    const p = m.slice(1).map(Number);
    const d = new Date(0);
    d.setUTCFullYear(p[0], p[1] - 1, p[2]);
    d.setUTCHours(p[3], p[4], p[5], 0);
    if (d.getUTCFullYear() !== p[0] || d.getUTCMonth() !== p[1] - 1 ||
        d.getUTCDate() !== p[2] || d.getUTCHours() !== p[3] ||
        d.getUTCMinutes() !== p[4] || d.getUTCSeconds() !== p[5]) return null;
    return d.getTime();
  }

  function optionalNonNegative(value, field, tf, index) {
    if (value === undefined || value === null || (typeof value === "string" && value.trim() === "")) return null;
    const n = Number(value);
    if (!Number.isFinite(n) || n < 0) throw new Error(tf + " invalid " + field + " at candle " + index);
    return n;
  }

  function validateCandles(candles, tf, from, to) {
    if (!Array.isArray(candles) || candles.length === 0) throw new Error(tf + " data missing");
    if (candles.length >= MAX_PREVIEW_ROWS) {
      throw new Error(tf + " reached the conservative 2,000-row preview cap; narrow the date range to avoid relying on a potentially truncated response.");
    }
    const output = [];
    let previous = null;

    for (let i = 0; i < candles.length; i += 1) {
      const c = candles[i];
      if (!c || typeof c !== "object" || Array.isArray(c)) throw new Error(tf + " invalid candle at index " + i);
      const timestampMs = parseTimestamp(c.Timestamp);
      if (timestampMs === null) throw new Error(tf + " invalid timestamp at candle " + i);
      // Compare provider calendar dates without assuming naive server timestamps are UTC.
      const candleDate = c.Timestamp.slice(0, 10).replaceAll(".", "-");
      if (candleDate < from || candleDate > to) throw new Error(tf + " timestamp outside requested date range at candle " + i);
      if (previous !== null && timestampMs <= previous) throw new Error(tf + " timestamps must be unique and strictly chronological");

      const prices = {};
      for (const field of ["Open", "High", "Low", "Close"]) {
        const raw = c[field];
        const n = Number(raw);
        if (raw === null || raw === undefined || raw === "" || !Number.isFinite(n) || n <= 0) {
          throw new Error(tf + " invalid " + field + " at candle " + i);
        }
        prices[field] = n;
      }
      if (prices.High < Math.max(prices.Open, prices.Close) ||
          prices.Low > Math.min(prices.Open, prices.Close) || prices.High < prices.Low) {
        throw new Error(tf + " invalid OHLC relationships at candle " + i);
      }
      output.push({
        Timestamp: c.Timestamp,
        Open: prices.Open, High: prices.High, Low: prices.Low, Close: prices.Close,
        TickVolume: optionalNonNegative(c.TickVolume, "TickVolume", tf, i),
        Spread: optionalNonNegative(c.Spread, "Spread", tf, i)
      });
      previous = timestampMs;
    }
    return output;
  }

  async function fetchTimeframe(tf, from, to) {
    const url = new URL(API_URL);
    url.searchParams.set("symbol", "XAUUSD");
    url.searchParams.set("tf", tf);
    url.searchParams.set("from", from);
    url.searchParams.set("to", to);
    url.searchParams.set("format", "json");
    const response = await fetch(url.toString());
    if (!response || !response.ok) throw new Error(tf + " request failed: HTTP " + (response ? response.status : "unknown"));
    const payload = await response.json();
    if (!payload || !Array.isArray(payload.data)) throw new Error(tf + " invalid API response");
    return validateCandles(payload.data, tf, from, to);
  }

  async function fetchHistorical(from, to, newsBlocked) {
    try {
      validateDates(from, to);
      if (typeof newsBlocked !== "boolean") throw new Error("News status must be verified");
      const rows = await Promise.all(TIMEFRAMES.map(tf => fetchTimeframe(tf, from, to)));
      const missingSpreadCandles = rows.reduce((sum, timeframe) =>
        sum + timeframe.filter(c => c.Spread === null).length, 0);
      const missingTickVolumeCandles = rows.reduce((sum, timeframe) =>
        sum + timeframe.filter(c => c.TickVolume === null).length, 0);
      return {
        valid: true,
        data: {
          symbol: "XAUUSD", h1: rows[0], m15: rows[1], m5: rows[2], newsBlocked,
          timeIntegrity: {
            verified: false, timestampBasis: "BROKER_SERVER_TIME",
            normalization: "NOT_NORMALIZED_TO_UTC", sourceTimezone: null,
            utcOffsetVerified: false, daylightSavingRulesVerified: false
          }
        },
        quality: {
          timestampBasis: "BROKER_SERVER_TIME",
          utcOffset: "UNVERIFIED",
          daylightSavingRules: "UNVERIFIED",
          sessionBasedAnalysisReady: false,
          chronological: true,
          duplicateTimestamps: 0,
          missingSpreadCandles,
          missingTickVolumeCandles,
          m5SpreadComplete: rows[2].every(c => c.Spread !== null),
          spreadPolicy: "MISSING VALUES PRESERVED; NEVER DEFAULTED TO ZERO"
        },
        mode: "HISTORICAL DATA ONLY"
      };
    } catch (error) {
      return { valid: false, reason: error && error.message ? error.message : "Historical data validation failed", mode: "HISTORICAL DATA ONLY" };
    }
  }

  async function fetchAndAnalyze(from, to, newsBlocked) {
    const fetched = await fetchHistorical(from, to, newsBlocked);
    if (!fetched.valid) return fetched;
    // Missing execution spread is a hard WAIT gate. Do not call the signal
    // integration at all, so an unqualified candidate cannot leak downstream.
    if (fetched.data.m5.some(candle => candle.Spread === null)) {
      return {
        valid: true,
        analysis: {
          status: "WAIT",
          reason: "M5 historical spread is missing; signal preview withheld until execution costs can be verified.",
          mode: "HISTORICAL DATA ONLY",
          symbol: fetched.data.symbol
        },
        executionReadiness: {
          ready: false,
          reason: "One or more M5 candles have missing historical spread."
        },
        quality: fetched.quality,
        mode: "HISTORICAL DATA ONLY"
      };
    }
    const integration = window.GoldGuardHistoricalIntegration;
    if (!integration || typeof integration.analyze !== "function") {
      return { valid: false, reason: "Historical integration missing", mode: "HISTORICAL DATA ONLY" };
    }
    return {
      valid: true,
      analysis: integration.analyze(fetched.data),
      executionReadiness: { ready: false, reason: "M5 spread is present, but broker-specific costs and feed equivalence still require validation." },
      quality: fetched.quality,
      mode: "HISTORICAL DATA ONLY"
    };
  }

  window.GoldGuardMarketData = Object.freeze({
    fetchHistorical, fetchAndAnalyze, version: "1.4", mode: "HISTORICAL DATA ONLY"
  });
  if (window.console && typeof window.console.log === "function") window.console.log("GoldGuard Market Data V1.4 loaded.");
})();
