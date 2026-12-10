# GoldGuard XAUUSD 2025 Cross-Year Baseline Validation — Readout

**Workflow:** [Run #1 — 2025 Cross-Year Baseline Validation](https://github.com/Gold-Guard947/GoldGuard-signals/actions/runs/48479407787)  
**Branch:** `2025-cross-year-baseline-validation`  
**Tested workflow commit:** `d2a8d9a93176e5f0271c1c6e513b14d44425cdd5`  
**Decision:** The unchanged baseline fails this cross-year robustness check. Keep it research-only; do not promote to live or production use.

## Executive result

All six pre-registered 2025 windows completed successfully. Bid/Ask alignment and 100% M5 tick-derived spread coverage passed in every window. The unchanged GoldGuard baseline produced **23 wins and 83 losses across 106 completed trades**, for **-37R total** and approximately **-0.349R expectancy per completed trade**.

Five of six windows were negative. The observed win rate was **21.70%**, below the 33.33% theoretical break-even win rate for a 1:2 reward-to-risk payoff before additional execution costs.

| Window (UTC, end exclusive) | Completed trades | Wins | Losses | Win rate | R result | Zero-slippage/commission-placeholder return | Max drawdown |
|---|---:|---:|---:|---:|---:|---:|---:|
| Jan 6–20 | 19 | 6 | 13 | 31.58% | -1R | -0.5446% | 2.4824% |
| Mar 3–17 | 18 | 4 | 14 | 22.22% | -6R | -2.9918% | 3.9307% |
| May 5–19 | 20 | 4 | 16 | 20.00% | -8R | -3.9594% | 3.9594% |
| Jul 7–21 | 20 | 1 | 19 | 5.00% | -17R | -8.1752% | 8.1752% |
| Sep 1–15 | 18 | 4 | 14 | 22.22% | -6R | -2.9918% | 5.3645% |
| Nov 3–17 | 11 | 4 | 7 | 36.36% | +1R | +0.4725% | 1.9924% |
| **Total / aggregate** | **106** | **23** | **83** | **21.70%** | **-37R** | **Do not sum window returns** | **Do not combine window drawdowns** |

R totals are calculated from the completed trade outcomes at the engine's fixed +2R winner / -1R loser payoff. July also had an open position at the end of the sample; it is not included in the completed-trade W/L and R totals. Window percentage returns and drawdowns are separate window statistics and must not be added together or represented as a single continuous portfolio curve.

## Data quality and coverage

- Provider: Dukascopy historical XAUUSD.
- Six 14-calendar-day UTC windows were fixed in the pre-registration.
- Total downloaded M5 candles across windows: 16,537.
- Total synchronized ticks: 15,645,093.
- Bid/Ask candle alignment passed in all six windows.
- M5 tick-derived spread coverage: 100% in all six windows.
- Median synchronized tick spread by window (raw price units): January 0.520; March 0.537; May 0.770; July 0.560; September 0.600; November 0.610.
- No broker point size was assumed; raw price spread was retained.
- The data and quotes are Dukascopy historical references, not verified Exness executable prices.

## Execution-cost sensitivity

The baseline replay includes each M5 candle's tick-derived spread. Its zero-slippage and zero-commission setting is a placeholder, not a realistic verified broker-cost model. Separate illustrative adverse slippage tests were run at 0.05 and 0.10 raw price units per execution side. The slippage sensitivity was directionally worse in the five negative windows.

| Window | 0.05 slippage return | 0.10 slippage return |
|---|---:|---:|
| January | -0.7203% | -0.8878% |
| March | -3.1135% | -3.2308% |
| May | -4.0525% | -4.1432% |
| July | -8.3447% | -8.5065% |
| September | -3.1051% | -3.2142% |
| November | +1.4316% | +1.3868% |

**Important sensitivity caveat:** the November slippage scenarios generated 12 trades versus 11 in the zero-slippage placeholder scenario. The sensitivity report explicitly disclosed sample variation; its higher November return must not be interpreted as slippage improving performance. Commission stress was reported separately in USD and not deducted from percentage equity because account-currency conversion and verified broker terms were unavailable. No Exness cost claim is made.

## Interpretation

This separate-year test is a meaningful warning against treating the earlier 2026 development observations or November 2026 baseline result as evidence of a durable edge. The baseline's 2025 result is materially negative, particularly in July. The result does not prove that every possible SMC/ICT strategy is unworkable; it shows that this exact current GoldGuard rule set, as implemented and replayed here, has not demonstrated robustness.

No new BUY/SELL, session, sweep-depth, EMA-gap, or other filter should be selected from this same 2025 sample and then described as independently validated. That would convert this validation sample into development data.

## Decision and safeguards

1. **Do not promote the current baseline.** Keep the signal engine research-only and do not connect it to live execution.
2. **Do not tune on these six windows.** Record the negative result as-is; do not search thresholds until the same data turns positive.
3. Keep the rejected 0.40 ATR candidate rejected.
4. Keep `main` unchanged.
5. Before a new strategy candidate is considered, define its rationale and rules on development data, pre-register a genuinely untouched future/chronological holdout, and include verified target-broker spread, slippage, commission, and historical news protection.
6. Require positive net expectancy, adequate trade count, acceptable drawdown, and consistency across distinct regimes. A workflow pass is not a profitability certificate.

## Limitations

- Six 14-day windows and 106 completed trades are still a limited sample, not a full-year continuous backtest.
- No historical news filter was applied because a verified news dataset is not connected.
- Non-zero slippage and commission inputs are illustrative, not verified Exness conditions.
- The November slippage sensitivity had a trade-count change and must be interpreted with its disclosed sample variation.
- This is historical simulation only. No live feed, account connection, or automated execution is enabled.
