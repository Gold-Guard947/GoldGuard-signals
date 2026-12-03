/*
 GOLDGUARD HISTORICAL DATA VERIFICATION V1.0
 Validates provider wall-clock candle labels without assuming a timezone.
 No API calls, timezone conversion, price inference, or trading actions.
*/
"use strict";

const TIMEFRAME_MINUTES = Object.freeze({ M5: 5, M15: 15, H1: 60 });

function parseWallClock(value) {
  if (typeof value !== "string") return null;
  const match = value.match(/^(\d{4})\.(\d{2})\.(\d{2}) (\d{2}):(\d{2}):(\d{2})$/);
  if (!match) return null;
  const parts = match.slice(1).map(Number);
  const [year, month, day, hour, minute, second] = parts;
  const date = new Date(0);
  date.setUTCFullYear(year, month - 1, day);
  date.setUTCHours(hour, minute, second, 0);
  if (
    date.getUTCFullYear() !== year ||
    date.getUTCMonth() !== month - 1 ||
    date.getUTCDate() !== day ||
    date.getUTCHours() !== hour ||
    date.getUTCMinutes() !== minute ||
    date.getUTCSeconds() !== second
  ) return null;
  // This numeric value is used only for wall-clock interval arithmetic.
  // It is NOT a UTC instant and must never be used for session conversion.
  return date.getTime();
}

function verifyCandles(timeframe, candles) {
  const interval = TIMEFRAME_MINUTES[timeframe];
  if (!interval) throw new Error("Unsupported timeframe: " + timeframe);
  if (!Array.isArray(candles)) throw new Error(timeframe + " candles must be an array");

  const issues = [];
  const gaps = [];
  let previous = null;
  const seenTimestamps = new Map();
  let checked = 0;

  candles.forEach((candle, index) => {
    const timestamp = candle && parseWallClock(candle.Timestamp);
    if (timestamp === null) {
      issues.push({ code: "INVALID_TIMESTAMP", index, value: candle && candle.Timestamp });
      return;
    }
    checked += 1;

    const date = new Date(timestamp);
    const minute = date.getUTCMinutes();
    const second = date.getUTCSeconds();
    if (second !== 0 || minute % interval !== 0) {
      issues.push({ code: "OFF_INTERVAL_BOUNDARY", index, value: candle.Timestamp, expectedMinutes: interval });
    }

    if (seenTimestamps.has(timestamp)) {
      issues.push({
        code: "DUPLICATE_WALL_CLOCK_LABEL",
        index,
        value: candle.Timestamp,
        firstIndex: seenTimestamps.get(timestamp)
      });
    } else {
      seenTimestamps.set(timestamp, index);
    }

    if (previous !== null) {
      const delta = timestamp - previous.timestamp;
      if (delta <= 0) {
        if (delta < 0) {
          issues.push({
            code: "OUT_OF_ORDER",
            index,
            value: candle.Timestamp,
            previous: previous.label
          });
        }
      } else if (delta % (interval * 60000) !== 0) {
        issues.push({ code: "IRREGULAR_INTERVAL_DELTA", index, value: candle.Timestamp, deltaMinutes: delta / 60000 });
      } else if (delta > interval * 60000) {
        gaps.push({
          afterIndex: previous.index,
          beforeIndex: index,
          missingIntervals: delta / (interval * 60000) - 1,
          from: previous.label,
          to: candle.Timestamp
        });
      }
    }

    // Compare each valid row with the immediately preceding valid input row.
    // Do not retain the maximum timestamp: doing so can hide a duplicate after
    // an out-of-order row (for example 10:05, 10:00, 10:05).
    previous = { timestamp, index, label: candle.Timestamp };
  });

  return {
    timeframe,
    expectedIntervalMinutes: interval,
    checked,
    valid: issues.length === 0,
    issueCount: issues.length,
    issues,
    gapCount: gaps.length,
    gaps,
    timezoneStatus: "UNVERIFIED_PROVIDER_WALL_CLOCK_ONLY",
    note: "No timezone, UTC offset, DST rule, or candle open/close convention is inferred."
  };
}

function verifyDataset(dataset) {
  if (!dataset || typeof dataset !== "object" || Array.isArray(dataset)) {
    throw new Error("Dataset must be an object containing M5, M15 and H1 arrays");
  }
  const results = {};
  for (const timeframe of Object.keys(TIMEFRAME_MINUTES)) {
    results[timeframe] = verifyCandles(timeframe, dataset[timeframe]);
  }
  return {
    valid: Object.values(results).every(result => result.valid),
    status: "STRUCTURAL_WALL_CLOCK_CHECK_ONLY",
    timeframes: results,
    timezoneVerified: false,
    performanceBacktestAuthorized: false
  };
}

const api = Object.freeze({ parseWallClock, verifyCandles, verifyDataset, version: "1.0" });
if (typeof module !== "undefined" && module.exports) module.exports = api;
if (typeof globalThis !== "undefined") globalThis.GoldGuardDataVerification = api;
