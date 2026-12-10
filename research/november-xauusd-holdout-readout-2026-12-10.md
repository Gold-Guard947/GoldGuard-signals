# GoldGuard XAUUSD November Holdout Readout

**Run:** [GitHub Actions run #1](https://github.com/Gold-Guard947/GoldGuard-signals/actions/runs/48477704843)  
**Branch:** `november-holdout-protocol`  
**Commit tested:** `6da54b98e731f02cba9dde69a1dbc0c05b69171b`  
**Decision:** Reject the locked 0.40 ATR candidate; retain the unchanged baseline for further research only. No production promotion.

## Executive result

The two pre-registered November windows completed successfully. Both passed Bid/Ask alignment, synchronized tick validation, and 100% M5 tick-derived spread coverage. The technical workflow passed, but the candidate did not improve trading performance.

| UTC window (end exclusive) | Baseline completed trades | Baseline W/L | Baseline R | 0.40 ATR candidate trades | Candidate W/L | Candidate R |
|---|---:|---:|---:|---:|---:|---:|
| Nov 2–14 | 12 | 5 / 7 | +3R | 2 | 0 / 2 | -2R |
| Nov 16–28 | 15 | 5 / 10 | 0R | 3 | 1 / 2 | 0R |
| **Total completed trades** | **27** | **10 / 17** | **+3R** | **5** | **1 / 4** | **-2R** |

R totals use the fixed trade outcomes in the reports: winners +2R and losses -1R. The first baseline window also had one open SELL at the end of the sample; it is not included in completed-trade statistics or the +3R total.

## Baseline cost sensitivity

The baseline reports use actual per-M5-candle median synchronized Dukascopy Ask-Bid tick spread. Slippage values below are illustrative, not broker-verified. Commission is reported separately and not converted into account-equity impact.

| Window | Zero-slippage placeholder return | 0.05 price-unit slippage per side | 0.10 price-unit slippage per side |
|---|---:|---:|---:|
| Nov 2–14 | +1.4772% | +1.4396% | +1.4026% |
| Nov 16–28 | -0.0374% | -0.0822% | -0.1265% |

At the illustrative 0.10 slippage setting, max drawdown was 2.5030% in the first window and 2.5248% in the second. Commission stress cases reported USD 0.42 and USD 0.525 respectively at USD 3.50/lot round-turn and 0.01 lots; the combined stress case reported USD 0.84 and USD 1.05 respectively. These amounts were not included in equity because the conversion into account risk was not established. They are not Exness-verified costs.

## Locked candidate evaluation

The candidate was the pre-registered minimum M15 liquidity-sweep depth of 0.40 ATR. The threshold sweep was disabled; only this locked candidate was evaluated.

- Nov 2–14: 20 candidate-eligible signals evaluated, 17 rejected, 3 accepted, 2 completed trades, 0 wins / 2 losses, -2R, reported gross return -0.9975%.
- Nov 16–28: 21 candidate-eligible signals evaluated, 18 rejected, 3 accepted, 3 completed trades, 1 win / 2 losses, 0R, reported gross return -0.0075%.
- Across both windows: 5 completed candidate trades, 1 win / 4 losses, -2R.

The candidate cut the trade count sharply but did not produce a positive expectancy in this holdout. It is rejected and must not be added to the production signal engine.

## Data and execution safeguards

- Provider: Dukascopy; instrument: XAUUSD.
- Nov 2–14: 229 H1, 916 M15, 2,748 M5 candles; 5,126,771 synchronized ticks.
- Nov 16–28: 225 H1, 897 M15, 2,691 M5 candles; 6,713,543 synchronized ticks.
- Both windows: 100% M5 tick-derived spread coverage.
- No broker point size assumed; spreads preserved in raw price units.
- No historical news block applied; news data not connected.
- Baseline zero slippage/zero commission is a placeholder, not verified broker execution.
- Execution readiness remained false; no live feed, account connection, or trade execution.

## Interpretation and next action

This is a small two-window sample, not proof that the unchanged baseline is profitable. The candidate was chosen after reviewing earlier May–October development data, so this chronological holdout is not a fully independent external replication. The baseline's +3R completed-trade result is encouraging relative to the candidate but is too small to justify live use.

**Decision:** keep the 0.40 ATR filter rejected, keep `main` unchanged, and preserve this report as a negative candidate result. Before considering any future strategy promotion, obtain a larger untouched chronological sample, verified target-broker spread/slippage/commission assumptions, a historical news filter, and stable positive net expectancy with acceptable drawdown across separate regimes.
