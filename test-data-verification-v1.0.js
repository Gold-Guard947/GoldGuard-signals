/*
 GOLDGUARD HISTORICAL DATA VERIFICATION V1.0 TESTS
 Run: node test-data-verification-v1.0.js
*/
"use strict";
const assert = require("node:assert/strict");
const { parseWallClock, verifyCandles, verifyDataset } = require("./historical-data-verification-v1.0");

let passed = 0;
let failed = 0;
function test(name, fn) {
  try { fn(); passed += 1; console.log("PASS:", name); }
  catch (error) { failed += 1; console.error("FAIL:", name, "-", error.message); }
}
function row(timestamp) { return { Timestamp: timestamp }; }

test("parses valid provider wall-clock timestamp", () => {
  assert.equal(typeof parseWallClock("2026.10.26 10:15:00"), "number");
});
test("rejects impossible calendar date", () => {
  assert.equal(parseWallClock("2026.02.30 10:15:00"), null);
});
test("rejects malformed timestamp", () => {
  assert.equal(parseWallClock("2026-10-26T10:15:00Z"), null);
});
test("M5 accepts five-minute boundaries", () => {
  assert.equal(verifyCandles("M5", [row("2026.10.26 10:00:00"), row("2026.10.26 10:05:00")]).valid, true);
});
test("M5 rejects off-boundary candle", () => {
  assert.equal(verifyCandles("M5", [row("2026.10.26 10:03:00")]).issues[0].code, "OFF_INTERVAL_BOUNDARY");
});
test("M15 accepts quarter-hour boundaries", () => {
  assert.equal(verifyCandles("M15", [row("2026.10.26 10:00:00"), row("2026.10.26 10:15:00")]).valid, true);
});
test("M15 rejects non-quarter-hour boundary", () => {
  assert.equal(verifyCandles("M15", [row("2026.10.26 10:05:00")]).valid, false);
});
test("H1 accepts hourly boundaries", () => {
  assert.equal(verifyCandles("H1", [row("2026.10.26 10:00:00"), row("2026.10.26 11:00:00")]).valid, true);
});
test("H1 rejects half-hour boundary", () => {
  assert.equal(verifyCandles("H1", [row("2026.10.26 10:30:00")]).valid, false);
});
test("detects duplicate wall-clock labels", () => {
  const r = verifyCandles("M5", [row("2026.10.26 10:00:00"), row("2026.10.26 10:00:00")]);
  assert.equal(r.issues[0].code, "DUPLICATE_WALL_CLOCK_LABEL");
});
test("detects out-of-order labels", () => {
  const r = verifyCandles("M5", [row("2026.10.26 10:05:00"), row("2026.10.26 10:00:00")]);
  assert.equal(r.issues[0].code, "OUT_OF_ORDER");
});
test("detects duplicate after an out-of-order row", () => {
  const r = verifyCandles("M5", [
    row("2026.10.26 10:05:00"),
    row("2026.10.26 10:00:00"),
    row("2026.10.26 10:05:00")
  ]);
  assert.equal(r.issues.some(x => x.code === "OUT_OF_ORDER"), true);
  assert.equal(r.issues.some(x => x.code === "DUPLICATE_WALL_CLOCK_LABEL"), true);
});
test("reports missing intervals without treating ordinary gaps as malformed", () => {
  const r = verifyCandles("M5", [row("2026.10.26 10:00:00"), row("2026.10.26 10:15:00")]);
  assert.equal(r.valid, true);
  assert.equal(r.gaps[0].missingIntervals, 2);
});
test("detects irregular interval delta", () => {
  const r = verifyCandles("M5", [row("2026.10.26 10:00:00"), row("2026.10.26 10:07:00")]);
  assert.equal(r.issues[0].code, "OFF_INTERVAL_BOUNDARY");
  assert.equal(r.issues.some(x => x.code === "IRREGULAR_INTERVAL_DELTA"), true);
});
test("rejects unsupported timeframe", () => {
  assert.throws(() => verifyCandles("M1", []), /Unsupported timeframe/);
});
test("rejects non-array candle input", () => {
  assert.throws(() => verifyCandles("M5", null), /must be an array/);
});
test("reports invalid timestamp and continues inspecting later rows", () => {
  const r = verifyCandles("M5", [row("bad"), row("2026.10.26 10:00:00")]);
  assert.equal(r.checked, 1);
  assert.equal(r.issues[0].code, "INVALID_TIMESTAMP");
});
test("dataset result explicitly keeps timezone unverified", () => {
  const r = verifyDataset({
    M5: [row("2026.10.26 10:00:00")],
    M15: [row("2026.10.26 10:00:00")],
    H1: [row("2026.10.26 10:00:00")]
  });
  assert.equal(r.timezoneVerified, false);
  assert.equal(r.performanceBacktestAuthorized, false);
});
test("dataset fails when one timeframe is off-grid", () => {
  const r = verifyDataset({
    M5: [row("2026.10.26 10:01:00")],
    M15: [row("2026.10.26 10:00:00")],
    H1: [row("2026.10.26 10:00:00")]
  });
  assert.equal(r.valid, false);
});
test("does not claim timezone conversion", () => {
  const r = verifyCandles("M5", [row("2026.10.26 10:00:00")]);
  assert.equal(r.timezoneStatus, "UNVERIFIED_PROVIDER_WALL_CLOCK_ONLY");
  assert.match(r.note, /No timezone/);
});
test("rejects array as dataset container", () => {
  assert.throws(() => verifyDataset([]), /Dataset must be an object/);
});

console.log("\nPASSED:", passed);
console.log("FAILED:", failed);
console.log("TOTAL:", passed + failed);
if (failed > 0) process.exitCode = 1;
