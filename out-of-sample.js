(function () {
  "use strict";
  function invalid(reason) {
    return { valid:false, reason, mode:"OUT-OF-SAMPLE HISTORICAL VALIDATION ONLY" };
  }
  function timestamp(value) {
    if (typeof value !== "string") return null;
    const m=value.match(/^(\d{4})\.(\d{2})\.(\d{2}) (\d{2}):(\d{2}):(\d{2})$/);
    if (!m) return null;
    const p=m.slice(1).map(Number);
    const d=new Date(Date.UTC(p[0],p[1]-1,p[2],p[3],p[4],p[5]));
    if (d.getUTCFullYear()!==p[0] || d.getUTCMonth()!==p[1]-1 || d.getUTCDate()!==p[2] ||
        d.getUTCHours()!==p[3] || d.getUTCMinutes()!==p[4] || d.getUTCSeconds()!==p[5]) return null;
    return d.getTime();
  }
  function boundary(value) {
    if (typeof value!=="string" || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return null;
    const ms=Date.parse(value+"T00:00:00Z");
    return Number.isFinite(ms) && new Date(ms).toISOString().slice(0,10)===value ? ms : null;
  }
  function run(data, windows, options) {
    if (!data || !Array.isArray(data.h1) || !Array.isArray(data.m15) || !Array.isArray(data.m5))
      return invalid("Complete H1, M15 and M5 historical candle arrays are required.");
    if (typeof data.newsBlocked!=="boolean") return invalid("News status must be explicitly defined.");
    if (!Array.isArray(windows) || windows.length<2)
      return invalid("At least two separate chronological out-of-sample windows are required.");
    const minimumClosedTrades = options && options.minimumClosedTrades !== undefined
      ? options.minimumClosedTrades : 30;
    if (!Number.isInteger(minimumClosedTrades) || minimumClosedTrades < 1) {
      return invalid("minimumClosedTrades must be a positive integer.");
    }
    const engine=typeof window!=="undefined" && window.GoldGuardBacktest;
    const reporter=typeof window!=="undefined" && window.GoldGuardPerformanceReport;
    if (!engine || typeof engine.run!=="function" || !reporter || typeof reporter.create!=="function")
      return invalid("Backtest engine or performance report module is missing.");
    const folds=[];
    let previousEnd=null;
    for (let i=0;i<windows.length;i++) {
      const w=windows[i], start=boundary(w && w.start), end=boundary(w && w.end);
      if (start===null || end===null || end<=start) return invalid("Invalid date boundaries in out-of-sample window "+(i+1)+".");
      if (previousEnd!==null && start<previousEnd) return invalid("Out-of-sample windows overlap or are not chronological.");
      if (end-start>31*86400000) return invalid("Each out-of-sample window is limited to 31 calendar days.");
      previousEnd=end;
      const slice={};
      for (const key of ["h1","m15","m5"]) {
        let prior=null;
        slice[key]=[];
        for (const candle of data[key]) {
          const time=timestamp(candle && candle.Timestamp);
          if (time===null) return invalid(key.toUpperCase()+" contains an invalid timestamp.");
          if (prior!==null && time<=prior) return invalid(key.toUpperCase()+" candles are not strictly chronological.");
          prior=time;
          if (time>=start && time<end) slice[key].push(candle);
        }
      }
      const id=w.id || "OOS-"+(i+1);
      if (slice.h1.length<50 || slice.m15.length<12 || slice.m5.length<3)
        return invalid(id+" has insufficient candles for the engine warm-up requirements.");
      if (slice.m5.some(c=>!Number.isFinite(c.Spread) || c.Spread<0))
        return invalid(id+" contains missing or invalid M5 spread.");
      const backtest=engine.run({
        symbol:data.symbol || "XAUUSD", h1:slice.h1, m15:slice.m15, m5:slice.m5,
        newsBlocked:data.newsBlocked, executionCosts:data.executionCosts
      });
      if (!backtest || backtest.valid!==true)
        return invalid(id+" backtest failed: "+(backtest && backtest.reason || "unknown engine error"));
      const report=reporter.create(backtest);
      if (!report || report.valid!==true)
        return invalid(id+" report failed: "+(report && report.reason || "unknown report error"));
      const closedTrades = backtest.totalTrades;
      if (!Number.isInteger(closedTrades) || closedTrades < 0) {
        return invalid(id + " returned an invalid closed-trade count.");
      }
      const sampleSizeStatus = closedTrades >= minimumClosedTrades
        ? "MINIMUM_SAMPLE_THRESHOLD_MET" : "INSUFFICIENT_SAMPLE_SIZE";
      folds.push({
        id, start:w.start, endExclusive:w.end,
        candleCounts:{h1:slice.h1.length,m15:slice.m15.length,m5:slice.m5.length},
        closedTrades, report,
        sampleSize: {
          minimumClosedTrades,
          actualClosedTrades: closedTrades,
          status: sampleSizeStatus,
          warning: sampleSizeStatus === "INSUFFICIENT_SAMPLE_SIZE"
            ? "Too few closed trades for the configured minimum sample threshold. Do not treat this fold as reliable evidence of strategy performance."
            : "Configured minimum trade-count threshold met; this alone does not establish statistical significance or profitability."
        },
        assumptions:[
          "Only candles in this fold's [start, end) interval are passed to the engine.",
          "Engine warm-up occurs inside this fold; no earlier-fold candles are borrowed.",
          "Open positions are not carried into the next fold.",
          "Each fold starts with the engine's standard independent starting equity.",
          "News-block state is constant for this fold, not a historical calendar replay."
        ]
      });
    }
    return {
      valid:true, version:"1.0", mode:"OUT-OF-SAMPLE HISTORICAL VALIDATION ONLY",
      methodology:"INDEPENDENT CHRONOLOGICAL WINDOWS", folds,
      combinedMetrics:null,
      explanation:"Fold results remain separate. This harness does not tune parameters, carry positions across windows, or claim net profitability where commission conversion is unavailable."
    };
  }
  const api=Object.freeze({version:"1.0",run});
  if (typeof module!=="undefined" && module.exports) module.exports=api;
  if (typeof window!=="undefined") window.GoldGuardOutOfSample=api;
})();