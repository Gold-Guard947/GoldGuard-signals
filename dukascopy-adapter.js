/*
 GOLDGUARD DUKASCOPY HISTORICAL DATA ADAPTER V1.0
 Normalizes downloaded Dukascopy XAUUSD Bid/Ask CSV data.
 Historical research only. No live feed, broker equivalence, or trade execution.
*/
(function (root, factory) {
  "use strict";
  const api = factory();
  if (typeof module === "object" && module.exports) module.exports = api;
  if (root) root.GoldGuardDukascopyAdapter = api;
})(typeof globalThis !== "undefined" ? globalThis : this, function () {
  "use strict";
  const VERSION = "1.0";
  const TIMEFRAMES = Object.freeze({ M5: 300000, M15: 900000, H1: 3600000 });

  function fail(message) { throw new Error(message); }
  function finitePositive(value, label) {
    const n = Number(value);
    if (value === "" || value === null || value === undefined || !Number.isFinite(n) || n <= 0) fail(label + " must be a positive finite number");
    return n;
  }
  function parseTime(value) {
    if (typeof value === "number" && Number.isFinite(value)) {
      const ms = value < 100000000000 ? value * 1000 : value;
      if (!Number.isFinite(ms) || ms <= 0) return null;
      return Math.trunc(ms);
    }
    if (typeof value !== "string" || value.trim() === "") return null;
    const s = value.trim();
    if (/^\d{10,13}$/.test(s)) return parseTime(Number(s));
    // Dukascopy-node exports timestamps as UTC ISO strings or epoch milliseconds.
    const ms = Date.parse(s);
    return Number.isFinite(ms) && ms > 0 ? ms : null;
  }
  function parseCsv(csv) {
    if (typeof csv !== "string" || csv.trim() === "") fail("CSV content is empty");
    const rows = [];
    let row = [], field = "", quoted = false;
    for (let i = 0; i < csv.length; i += 1) {
      const ch = csv[i];
      if (quoted) {
        if (ch === '"' && csv[i + 1] === '"') { field += '"'; i += 1; }
        else if (ch === '"') quoted = false;
        else field += ch;
      } else if (ch === '"' && field === "") quoted = true;
      else if (ch === ",") { row.push(field); field = ""; }
      else if (ch === "\n") { row.push(field); rows.push(row); row = []; field = ""; }
      else if (ch !== "\r") field += ch;
    }
    if (quoted) fail("CSV contains an unterminated quoted field");
    if (field.length || row.length) { row.push(field); rows.push(row); }
    while (rows.length && rows[rows.length - 1].every(v => String(v).trim() === "")) rows.pop();
    if (rows.length < 2) fail("CSV must contain a header and at least one data row");
    const headers = rows.shift().map(v => String(v).trim().toLowerCase());
    if (new Set(headers).size !== headers.length) fail("CSV contains duplicate column names");
    return rows.map((cells, index) => {
      if (cells.length !== headers.length) fail("CSV row " + (index + 2) + " has an unexpected column count");
      const record = {};
      headers.forEach((header, i) => { record[header] = cells[i].trim(); });
      return record;
    });
  }
  function normalizeRows(input, options) {
    const opts = options || {};
    const timeframe = String(opts.timeframe || "").toUpperCase();
    if (!Object.prototype.hasOwnProperty.call(TIMEFRAMES, timeframe)) fail("Unsupported timeframe; use M5, M15 or H1");
    const side = String(opts.side || "").toLowerCase();
    if (side !== "bid" && side !== "ask") fail("Side must be Bid or Ask");
    if (!Array.isArray(input) || input.length === 0) fail("No " + side + " candle rows supplied");
    const output = [];
    let previous = -Infinity;
    for (let i = 0; i < input.length; i += 1) {
      const row = input[i];
      if (!row || typeof row !== "object" || Array.isArray(row)) fail("Invalid row at index " + i);
      const timeValue = row.timestamp ?? row.time ?? row.date ?? row.Timestamp;
      const timestamp = parseTime(timeValue);
      if (timestamp === null) fail("Invalid timestamp at row " + i);
      if (timestamp <= previous) fail("Timestamps must be unique and strictly increasing (" + side + ", row " + i + ")");
      const open = finitePositive(row.open ?? row.Open, "Open at row " + i);
      const high = finitePositive(row.high ?? row.High, "High at row " + i);
      const low = finitePositive(row.low ?? row.Low, "Low at row " + i);
      const close = finitePositive(row.close ?? row.Close, "Close at row " + i);
      if (high < Math.max(open, close) || low > Math.min(open, close) || high < low) fail("Invalid OHLC relationship at row " + i);
      const volumeRaw = row.volume ?? row.tickvolume ?? row.tick_volume ?? row.TickVolume;
      let volume = null;
      if (volumeRaw !== undefined && volumeRaw !== null && String(volumeRaw).trim() !== "") {
        volume = Number(volumeRaw);
        if (!Number.isFinite(volume) || volume < 0) fail("Invalid volume at row " + i);
      }
      output.push(Object.freeze({ timestamp, isoTime: new Date(timestamp).toISOString(), open, high, low, close, volume }));
      previous = timestamp;
    }
    return Object.freeze({ side, timeframe, intervalMs: TIMEFRAMES[timeframe], candles: Object.freeze(output) });
  }
  function normalizeCsv(csv, options) { return normalizeRows(parseCsv(csv), options); }
  function alignBidAsk(bid, ask) {
    if (!bid || !ask || bid.side !== "bid" || ask.side !== "ask") fail("Expected normalized Bid and Ask datasets");
    if (bid.timeframe !== ask.timeframe) fail("Bid and Ask timeframes do not match");
    const askByTime = new Map(ask.candles.map(c => [c.timestamp, c]));
    const bidByTime = new Map(bid.candles.map(c => [c.timestamp, c]));
    const bidOnly = [], askOnly = [], matched = [];
    bidByTime.forEach((c, t) => {
      const a = askByTime.get(t);
      if (!a) bidOnly.push(t);
      else {
        if (a.open < c.open || a.high < c.high || a.low < c.low || a.close < c.close) {
          fail("Ask OHLC must not be below corresponding Bid OHLC at " + new Date(t).toISOString());
        }
        matched.push(Object.freeze({ timestamp: t, isoTime: c.isoTime, bid: c, ask: a }));
      }
    });
    askByTime.forEach((c, t) => { if (!bidByTime.has(t)) askOnly.push(t); });
    return Object.freeze({
      timeframe: bid.timeframe, intervalMs: bid.intervalMs,
      matched: Object.freeze(matched), bidOnly: Object.freeze(bidOnly), askOnly: Object.freeze(askOnly),
      fullyAligned: bidOnly.length === 0 && askOnly.length === 0,
      counts: Object.freeze({ bid: bid.candles.length, ask: ask.candles.length, matched: matched.length, bidOnly: bidOnly.length, askOnly: askOnly.length })
    });
  }
  function normalizeTicks(rows) {
    if (!Array.isArray(rows) || rows.length === 0) fail("Tick rows are empty");
    const ticks = [];
    let previous = -Infinity;
    for (let i = 0; i < rows.length; i += 1) {
      const r = rows[i];
      const timestamp = parseTime(r.timestamp ?? r.time ?? r.date ?? r.Timestamp);
      if (timestamp === null || timestamp <= previous) fail("Tick timestamps must be valid, unique and increasing at row " + i);
      const bid = finitePositive(r.bid ?? r.Bid ?? r.bidPrice, "Tick Bid at row " + i);
      const ask = finitePositive(r.ask ?? r.Ask ?? r.askPrice, "Tick Ask at row " + i);
      if (ask < bid) fail("Crossed quote (Ask below Bid) at tick " + i);
      ticks.push(Object.freeze({ timestamp, isoTime: new Date(timestamp).toISOString(), bid, ask, spread: ask - bid }));
      previous = timestamp;
    }
    return Object.freeze(ticks);
  }
  function buildM5SpreadPoints(ticks, m5Dataset, pointSize) {
    const size = finitePositive(pointSize, "Verified pointSize");
    if (!m5Dataset || m5Dataset.timeframe !== "M5" || !Array.isArray(m5Dataset.candles) || !m5Dataset.candles.length) {
      fail("A normalized M5 candle dataset is required");
    }
    if (!Array.isArray(ticks) || !ticks.length) fail("Normalized tick data is required");
    const buckets = new Map(m5Dataset.candles.map(c => [c.timestamp, []]));
    ticks.forEach(tick => {
      const start = Math.floor(tick.timestamp / TIMEFRAMES.M5) * TIMEFRAMES.M5;
      const bucket = buckets.get(start);
      if (bucket) bucket.push(tick.spread);
    });
    const spreadPointsByTimestamp = {};
    const coverage = [];
    buckets.forEach((values, timestamp) => {
      if (!values.length) fail("No Dukascopy ticks available inside M5 candle " + new Date(timestamp).toISOString());
      values.sort((a, b) => a - b);
      const mid = Math.floor(values.length / 2);
      const medianPrice = values.length % 2 ? values[mid] : (values[mid - 1] + values[mid]) / 2;
      spreadPointsByTimestamp[String(timestamp)] = medianPrice / size;
      coverage.push(Object.freeze({ timestamp, tickCount: values.length, medianSpreadPrice: medianPrice, medianSpreadPoints: medianPrice / size }));
    });
    return Object.freeze({
      spreadPointsByTimestamp: Object.freeze(spreadPointsByTimestamp),
      aggregation: "MEDIAN SYNCHRONIZED TICK SPREAD PER M5 CANDLE",
      pointSize: size,
      candlesCovered: coverage.length,
      totalTicksUsed: coverage.reduce((sum, item) => sum + item.tickCount, 0),
      coverage: Object.freeze(coverage)
    });
  }
  function summarizeGaps(dataset) {
    if (!dataset || !Array.isArray(dataset.candles)) fail("Normalized dataset required");
    const gaps = [];
    for (let i = 1; i < dataset.candles.length; i += 1) {
      const delta = dataset.candles[i].timestamp - dataset.candles[i - 1].timestamp;
      if (delta > dataset.intervalMs) gaps.push(Object.freeze({
        after: dataset.candles[i - 1].isoTime, before: dataset.candles[i].isoTime,
        elapsedMs: delta, missingIntervalsEstimate: Math.max(0, Math.floor(delta / dataset.intervalMs) - 1)
      }));
    }
    return Object.freeze({ gapCount: gaps.length, gaps: Object.freeze(gaps), note: "Potential gaps only; market closures and provider session rules are not classified automatically." });
  }
  function buildBundle(input) {
    const h1 = alignBidAsk(input.h1Bid, input.h1Ask);
    const m15 = alignBidAsk(input.m15Bid, input.m15Ask);
    const m5 = alignBidAsk(input.m5Bid, input.m5Ask);
    return Object.freeze({
      symbol: "XAUUSD", provider: "Dukascopy", version: VERSION,
      mode: "HISTORICAL RESEARCH ONLY", executionEnabled: false,
      timeframes: Object.freeze({ H1: h1, M15: m15, M5: m5 }),
      fullyAligned: h1.fullyAligned && m15.fullyAligned && m5.fullyAligned,
      spreadPolicy: "CANDLE BID/ASK OHLC PRESERVED SEPARATELY; SPREAD METRICS REQUIRE SYNCHRONIZED TICK QUOTES"
    });
  }
  return Object.freeze({ version: VERSION, mode: "HISTORICAL RESEARCH ONLY", parseCsv, parseTime, normalizeRows, normalizeCsv, alignBidAsk, normalizeTicks, buildM5SpreadPoints, summarizeGaps, buildBundle });
});
