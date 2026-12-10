# GoldGuard XAUUSD 2025 Cross-Year Baseline Validation — Pre-registration

**Branch:** `2025-cross-year-baseline-validation`  
**Purpose:** Test whether the unchanged GoldGuard XAUUSD baseline has repeatable historical behavior in a separate calendar year.  
**Mode:** Historical simulation only.  
**Production status:** No promotion; `main` remains unchanged.

## Why this test

The six development windows from May–October 2026 and the November 2026 holdout have now been inspected. The November holdout did not validate the locked 0.40 ATR sweep-depth candidate. The unchanged baseline produced +3R across 27 completed November trades before realistic broker costs, but the result varied between windows and is too small to establish profitability.

This next test uses 2025 data that has not been used in the recorded 2026 development/November experiment. It is a cross-year historical replication, not a forward test and not proof of future performance.

## Locked windows (UTC; end date exclusive)

The six windows are fixed before the run and spaced through the calendar year:

| Label | Start inclusive | End exclusive |
|---|---|---|
| January | 2025-01-06 | 2025-01-20 |
| March | 2025-03-03 | 2025-03-17 |
| May | 2025-05-05 | 2025-05-19 |
| July | 2025-07-07 | 2025-07-21 |
| September | 2025-09-01 | 2025-09-15 |
| November | 2025-11-03 | 2025-11-17 |

Each window is 14 calendar days. No window may be substituted because its results are inconvenient or data conditions are difficult. A window with incomplete or invalid data must be reported as unavailable/failed, not silently replaced.

## Locked strategy and analysis

- Run the unchanged Signal Engine V1.0 and Backtest Engine V1.3.
- H1 EMA20/EMA50 directional context, M15 liquidity sweep, M5 confirmation; 0.5% nominal risk and 1:2 target as already implemented.
- No new filters, parameter changes, threshold sweeps, or candidate comparisons.
- No direction, hour, or feature filter may be selected from these results and then reported as if independently validated on the same windows.
- Descriptive trade diagnostics may be generated, but they are not an optimization license.
- Compare completed trades, wins/losses, R expectancy, drawdown, open trades at window end, and per-window consistency. Do not add percentage returns across separate windows as if they were one continuous equity curve.

## Data and cost controls

- Download Dukascopy XAUUSD Bid and Ask H1/M15/M5 candles and synchronized tick history.
- Require full Bid/Ask alignment and 100% M5 tick-derived spread coverage.
- Preserve spread in raw price units; do not assume a broker point size.
- Use actual per-M5-candle median synchronized Ask-Bid spread in the historical replay.
- Run separate illustrative slippage and commission sensitivity; clearly label assumptions as hypothetical, not Exness-verified.
- No historical news filter is applied because a verified historical news feed is not connected.
- Do not represent Dukascopy quotes as Exness executable quotes.

## Decision rules

This run is a robustness audit, not a hunt for a threshold that makes the backtest green.

- If the baseline is negative or inconsistent across windows, retain research-only status and investigate model limitations before proposing any strategy changes.
- If the baseline is positive, do not promote it on this evidence alone. Require a larger untouched sample, verified target-broker execution costs, historical news protection, and a documented risk/drawdown review.
- Technical workflow success means data and code completed the prescribed checks; it does not mean the strategy is profitable.
- No live account connection, live market feed, or automated trade execution is enabled.

## Explicitly out of scope

- No change to `main`.
- No production signal-engine modification.
- No trade execution.
- No promise of a target win rate or guaranteed return.
