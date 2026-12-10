# GoldGuard strategy research — implementation audit and next experiment

Date: 2026-12-10
Branch: 2025-cross-year-baseline-validation
Status: research only; no production changes

## Confirmed research state

The frozen XAUUSD baseline recorded 106 completed trades across six pre-registered 2025 windows: 23 wins, 83 losses, -37R. Both BUY and SELL subsets were negative. No directional, session, sweep-depth, rejection, or confirmation filter is validated. The 0.40 ATR sweep-depth candidate remains rejected after the November holdout.

## Strategy-family comparison code found

The branch contains:
- `test-dukascopy-strategy-family-competition.js`
- `.github/workflows/dukascopy-strategy-family-competition.yml`

The comparison script defines four research-only variants: existing SMC/ICT baseline, trend-pullback, mean-reversion, and volatility-breakout. It uses the branch's Backtest Engine V1.3 PRICE spread mode and compares the variants on identical downloaded data. The script includes slippage sensitivity at 0, 0.05, and 0.10 price units per side. Commission is currently zero/unverified, historical news protection is not applied, and the report explicitly marks execution readiness false.

## Workflow trigger audit

The competition workflow is configured for push events on branch `provider-proof-dukascopy` when relevant source paths change, plus manual `workflow_dispatch`. The current 2025 research branch is `2025-cross-year-baseline-validation`. Therefore, the workflow will not automatically run from a commit on the current branch. Do not report a competition run as started or completed until a matching Actions run actually exists.

Its current matrix covers five 2026 windows (Aug, Sep, Oct, and two November windows). These windows are development/diagnostic data already examined in earlier research; they are not an untouched holdout. Any family comparison on them is exploratory candidate selection only.

## Code-level audit findings to verify before strategy promotion

1. Signal timing: the historical backtest has a `closedCandles` helper that filters bars using timeframe end time against decision time. Confirm each timeframe is sliced at the same decision timestamp and that H1/M15/M5 bars are all complete before signal evaluation.
2. Signal-engine semantics: H1 EMA20/EMA50 bias is computed over the full supplied H1 history; M15 sweep compares the latest candle with the prior ten candles; M5 confirmation compares the latest candle with the immediately preceding candle. Confirm those are the intended closed-bar definitions and ensure the same signal can be reproduced by the phone dashboard without bar-index ambiguity.
3. Entry semantics: signal engine's preview entry is the latest M5 close, while the historical engine executes pending signals at the next M5 open. Treat the backtest's next-open fill as the performance result; never display the preview close as an executable fill.
4. Stop and target: baseline stop is the current M15 sweep candle extreme, and target is twice the absolute distance from the next M5 open fill. Verify the stop remains on the correct side after spread/slippage and reject invalid or excessively wide risk distances.
5. Exposure: backtest currently allows at most one open trade and keeps one pending entry. Verify whether signals are suppressed while a trade is open, and report unfilled signals and end-of-window open trades. Do not assume trade independence from a spacing statistic alone.
6. Costs: historical tick-derived spread is price-based in V1.3. Commission is a zero placeholder in the competition script and must be explicitly stress-tested in account currency before any broker claims. Dukascopy spreads are not Exness fills.
7. News: the competition currently sets `newsBlocked:false` for the entire sample. It is not a news-aware strategy test and cannot support a claim of major-news protection.

## Decision and controlled next step

- Keep `main` unchanged.
- Do not promote any feature filter or strategy family from these retrospective samples.
- Treat the existing four-family comparison as development-only. First confirm the workflow branch trigger and the report schema, then run the comparison on a predeclared development sample.
- Select at most one candidate based on net expectancy, profit factor, drawdown, adequate trade count, window consistency, and cost stress—not win rate alone.
- Freeze that candidate before a new chronological holdout that has not been inspected or used for candidate design.
- Require nonzero realistic commission, slippage, and a documented news-data policy before a strategy can be considered for demo validation.

No live feed, connected account, automatic execution, or production readiness is enabled.
