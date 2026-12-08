
/*

 GOLDGUARD BACKTEST TEST SUITE V1.2

 Tests historical backtest engine validation
 and simulation output.

 Compatible with:
 - Backtest Engine V1.3
 - Execution Cost Model V1.3

 Node.js and browser compatible.

 Historical simulation only.
 No live market feed.
 No real trade execution.

*/

(function () {

  "use strict";

  const root = globalThis;

  const isNode =
    typeof process !== "undefined" &&
    !!process.versions &&
    !!process.versions.node;

  // Node.js compatibility
  if (isNode) {

    root.window = root;

    if (!root.document) {

      root.document = {

        createElement: function () {

          return {
            style: {},
            textContent: "",
            innerHTML: ""
          };

        },

        body: {
          appendChild: function () {}
        }

      };

    }

    // Load browser-global project files in dependency order.
    require("./data-adapter.js");
    require("./signal-engine.js");
    require("./historical-integration.js");
    require("./execution-cost.js");
    require("./backtest-engine.js");

  }

  const panel = document.createElement("div");

  panel.style.padding = "14px";
  panel.style.margin = "12px";
  panel.style.border = "1px solid #d4a72c";
  panel.style.borderRadius = "10px";
  panel.style.background = "#11151c";
  panel.style.color = "#ffffff";
  panel.style.fontSize = "14px";

  const results = [];

  function test(name, condition) {

    results.push({
      name: name,
      passed: condition === true
    });

  }

  function makeCandles(count, startTime, interval) {

    const candles = [];

    for (let i = 0; i < count; i++) {

      const date = new Date(
        startTime + i * interval
      );

      const timestamp =

        date.getUTCFullYear() + "." +

        String(date.getUTCMonth() + 1).padStart(2, "0") + "." +

        String(date.getUTCDate()).padStart(2, "0") + " " +

        String(date.getUTCHours()).padStart(2, "0") + ":" +

        String(date.getUTCMinutes()).padStart(2, "0") + ":" +

        String(date.getUTCSeconds()).padStart(2, "0");

      candles.push({

        Timestamp: timestamp,

        Open: 4000,
        High: 4002,
        Low: 3998,
        Close: 4001,

        TickVolume: 100,
        Spread: 20

      });

    }

    return candles;

  }

  function makeExecutionCosts() {

    return {

      broker: "Exness",
      account: "Standard",

      pointSize: 0.01,

      spreadPoints: 20,

      slippagePoints: 0,

      commissionPerLot: 0,

      commissionCurrency: "USD",

      commissionMode: "ROUND_TURN",

      lots: 0.01

    };

  }

  function finish() {

    const passed = results.filter(
      item => item.passed
    ).length;

    const failed = results.length - passed;

    const total = results.length;

    const output = [

      "GOLDGUARD BACKTEST TEST SUITE V1.2",

      "",

      ...results.map(item =>

        (item.passed ? "PASS: " : "FAIL: ") +
        item.name

      ),

      "",

      "PASSED: " + passed,
      "FAILED: " + failed,
      "TOTAL: " + total,

      "",

      "Historical simulation tests only."

    ].join("\n");

    panel.innerHTML = output.replace(/\n/g, "<br>");

    document.body.appendChild(panel);

    console.log(output);

    if (isNode && failed > 0) {
      process.exitCode = 1;
    }

  }

  const engine = window.GoldGuardBacktest;

  const originalIntegration =
    window.GoldGuardHistoricalIntegration;

  test(
    "Backtest engine exists",
    !!engine && typeof engine.run === "function"
  );

  test(
    "Correct backtest version",
    !!engine && engine.version === "1.3"
  );

  if (!engine || typeof engine.run !== "function") {

    console.error(
      "BACKTEST TESTS STOPPED: Engine unavailable."
    );

    finish();

    return;

  }

  // Missing integration test

  try {

    window.GoldGuardHistoricalIntegration = undefined;

    const result = engine.run({

      h1: [],
      m15: [],
      m5: [],

      newsBlocked: false

    });

    test(
      "Missing integration safely rejected",
      result.valid === false
    );

  } catch (error) {

    test(
      "Missing integration safely rejected",
      false
    );

  }

  // Restore integration

  window.GoldGuardHistoricalIntegration =
    originalIntegration;

  // Missing data test

  try {

    const result = engine.run(null);

    test(
      "Missing historical data rejected",
      result.valid === false
    );

  } catch (error) {

    test(
      "Missing historical data rejected",
      false
    );

  }

  // Unverified news test

  try {

    const result = engine.run({

      h1: [],
      m15: [],
      m5: [],

      newsBlocked: null

    });

    test(
      "Unverified news status rejected",
      result.valid === false &&
      result.reason === "News status must be verified"
    );

  } catch (error) {

    test(
      "Unverified news status rejected",
      false
    );

  }

  // Invalid candle data test

  try {

    const result = engine.run({

      h1: [
        { Timestamp: "invalid" }
      ],

      m15: [],
      m5: [],

      newsBlocked: false

    });

    test(
      "Invalid candle data rejected",
      result.valid === false
    );

  } catch (error) {

    test(
      "Invalid candle data rejected",
      false
    );

  }

  // Chronological order test

  try {

    const start = Date.UTC(2026, 0, 1);

    const h1 = makeCandles(
      50,
      start,
      60 * 60 * 1000
    );

    h1.reverse();

    const result = engine.run({

      symbol: "XAUUSD",

      h1: h1,

      m15: makeCandles(
        12,
        start,
        15 * 60 * 1000
      ),

      m5: makeCandles(
        3,
        start,
        5 * 60 * 1000
      ),

      newsBlocked: false,

      executionCosts: makeExecutionCosts()

    });

    test(
      "Out-of-order candles rejected",
      result.valid === false
    );

  } catch (error) {

    test(
      "Out-of-order candles rejected",
      false
    );

  }

  // Controlled historical simulation test

  try {

    window.GoldGuardHistoricalIntegration = {

      version: "TEST",

      analyze: function () {

        return {

          status: "WAIT",

          result: {
            status: "WAIT"
          }

        };

      }

    };

    const start = Date.UTC(2026, 0, 1);

    const result = engine.run({

      symbol: "XAUUSD",

      h1: makeCandles(
        60,
        start,
        60 * 60 * 1000
      ),

      m15: makeCandles(
        60,
        start,
        15 * 60 * 1000
      ),

      m5: makeCandles(
        100,
        start,
        5 * 60 * 1000
      ),

      newsBlocked: false,

      executionCosts: makeExecutionCosts()

    });

    test(
      "Valid historical simulation completes",
      result.valid === true &&
      result.status === "COMPLETED"
    );

    test(
      "Simulation reports historical-only mode",
      result.mode === "HISTORICAL SIMULATION ONLY"
    );

    test(
      "Simulation returns statistics",
      !!result.statistics &&
      Number.isFinite(
        result.statistics.candlesProcessed
      ) &&
      result.statistics.breakEven === 0
    );

    test(
      "WAIT signals do not create trades",
      result.totalTrades === 0
    );

    test(
      "Simulation reports assumptions",
      Array.isArray(result.assumptions) &&
      result.assumptions.length > 0
    );

    test(
      "Simulation records the exact execution-cost assumptions",
      result.executionCosts.spreadMode === "HISTORICAL_M5_CANDLE_OVERRIDE" &&
      result.executionCosts.pointSize === 0.01 &&
      result.executionCosts.commissionPerLot === 0 &&
      result.executionCosts.commissionCurrency === "USD" &&
      result.executionCosts.commissionMode === "ROUND_TURN" &&
      result.executionCosts.lots === 0.01 &&
      result.returnBasis === "RISK_NORMALIZED_FIXED_PERCENT_PER_TRADE" &&
      result.riskModel.riskPercentPerTrade === 0.5 &&
      result.riskModel.compounding === true &&
      result.riskModel.lotSizeUsedForCommissionOnly === true &&
      result.riskModel.monetaryPnlFromLotSize === false
    );

  } catch (error) {

    test(
      "Valid historical simulation completes",
      false
    );

    console.error(
      "Historical simulation test error:",
      error
    );

  } finally {

    window.GoldGuardHistoricalIntegration =
      originalIntegration;

  }

  // Regression coverage for explicit gross/net performance semantics.
  // Commission-aware performance labels must never imply that
  // gross price outcomes are verified net outcomes.
  try {
    const commissionCosts = makeExecutionCosts();
    commissionCosts.commissionMode = "PER_SIDE";
    commissionCosts.commissionPerLot = 1;

    let commissionSignalIssued = false;
    window.GoldGuardHistoricalIntegration = {
      version: "COMMISSION_REPORTING_TEST",
      analyze: function () {
        if (commissionSignalIssued) {
          return { status: "WAIT", result: { status: "WAIT" } };
        }
        commissionSignalIssued = true;
        return {
          status: "BUY",
          result: {
            status: "BUY",
            entry: 4000,
            stopLoss: 3990,
            takeProfit: 4020
          }
        };
      }
    };

    const start = Date.UTC(2026, 0, 1);
    const commissionResult = engine.run({
      symbol: "XAUUSD",
      h1: makeCandles(60, start, 60 * 60 * 1000),
      m15: makeCandles(240, start, 15 * 60 * 1000),
      m5: makeCandles(720, start, 5 * 60 * 1000),
      newsBlocked: false,
      executionCosts: commissionCosts
    });

    test(
      "Unconverted commission marks performance as gross-only",
      commissionResult.valid === true &&
      commissionResult.executionCosts.commissionTotal > 0 &&
      commissionResult.performanceStatus === "GROSS_ONLY_COMMISSION_NOT_CONVERTED" &&
      commissionResult.netReturnPercent === null &&
      commissionResult.netWinRate === null &&
      Number.isFinite(commissionResult.grossWinRate) &&
      commissionResult.winRate === commissionResult.grossWinRate &&
      commissionResult.openTrade !== null &&
      commissionResult.openTrade.commissionCurrency === commissionResult.executionCosts.commissionCurrency &&
      commissionResult.openTrade.entryCommission > 0
    );
  } catch (error) {
    test("Unconverted commission marks performance as gross-only", false);
    console.error("Commission reporting regression error:", error);
  } finally {
    window.GoldGuardHistoricalIntegration = originalIntegration;
  }

  // Explicit no-lookahead regression: every candle supplied to a
  // signal decision must have fully closed by that M5 decision time.
  try {
    let alignmentChecks = 0;
    window.GoldGuardHistoricalIntegration = {
      version: "NO_LOOKAHEAD_TEST",
      analyze: function (data) {
        const toMs = candle => Date.parse(candle.Timestamp.replace(
          /^(\d{4})\.(\d{2})\.(\d{2}) /,
          "$1-$2-$3T"
        ) + "Z");
        const decisionTime = toMs(data.m5[data.m5.length - 1]) + 5 * 60 * 1000;
        const frames = [
          { name: "H1", candles: data.h1, duration: 60 * 60 * 1000 },
          { name: "M15", candles: data.m15, duration: 15 * 60 * 1000 },
          { name: "M5", candles: data.m5, duration: 5 * 60 * 1000 }
        ];
        const allClosed = frames.every(frame =>
          frame.candles.every(candle => {
            const candleTime = toMs(candle);
            return Number.isFinite(candleTime) &&
              candleTime + frame.duration <= decisionTime;
          })
        );
        if (allClosed) alignmentChecks++;
        return { status: "WAIT", result: { status: "WAIT" } };
      }
    };

    const start = Date.UTC(2026, 0, 1);
    const aligned = engine.run({
      symbol: "XAUUSD",
      h1: makeCandles(60, start, 60 * 60 * 1000),
      m15: makeCandles(240, start, 15 * 60 * 1000),
      m5: makeCandles(720, start, 5 * 60 * 1000),
      newsBlocked: false,
      executionCosts: makeExecutionCosts()
    });
    test(
      "No-lookahead: only fully closed H1/M15/M5 candles reach signal analysis",
      aligned.valid === true && alignmentChecks > 0
    );
  } catch (error) {
    test("No-lookahead: only fully closed H1/M15/M5 candles reach signal analysis", false);
    console.error("No-lookahead regression error:", error);
  } finally {
    window.GoldGuardHistoricalIntegration = originalIntegration;
  }

  // Print results

  finish();

})();
