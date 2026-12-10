# GoldGuard Market Regime Intelligence — Initial Readout

**Status:** Research only. Not a strategy approval or production change.  
**Branch:** `provider-proof-dukascopy`  
**Engine:** Backtest Engine V1.3  
**Source:** Dukascopy synchronized Bid/Ask candles and ticks  
**Windows:** 2026-08-03 to 2026-08-15; 2026-09-07 to 2026-09-19; 2026-10-19 to 2026-10-31 (end dates exclusive).

## Run verification

The Multi-Window Historical Validation workflow completed successfully for all three windows. The Market Regime Intelligence V1.0 step succeeded in each window, and the separate GoldGuard Backtest Tests workflow completed successfully.

## Sample size and window results

| Window | Trades | Wins | Losses | Win rate | Baseline gross return | Illustrative stress gross return |
|---|---:|---:|---:|---:|---:|---:|
| August sample | 3 | 1 | 2 | 33.33% | -0.0075% | -0.0272% |
| September sample | 21 | 4 | 17 | 19.05% | -4.4396% | -4.5872% |
| October sample | 14 | 6 | 8 | 42.86% | +1.9795% | +1.8405% |
| **Combined descriptive count** | **38** | **11** | **27** | **28.95%** | **Do not sum** | **Do not sum** |

The trade-level R multiples sum to -5R before treating the separately reported commissions as equity deductions. The gross-return figures above are per-window outputs; they should not be added or presented as a continuous portfolio return because the tested windows are separated in calendar time.

## Descriptive group results

These groups are not independent experiments and were not pre-registered. They are exploratory summaries of the same 38 trades.

| Dimension | Group | Trades | Wins | Losses | Win rate | Total R |
|---|---|---:|---:|---:|---:|---:|
| Direction | BUY | 17 | 4 | 13 | 23.53% | -5R |
| Direction | SELL | 21 | 7 | 14 | 33.33% | 0R |
| Session (UTC) | Asia 00–06 | 19 | 6 | 13 | 31.58% | -1R |
| Session (UTC) | London 07–12 | 9 | 1 | 8 | 11.11% | -6R |
| Session (UTC) | New York 13–20 | 7 | 2 | 5 | 28.57% | -1R |
| Session (UTC) | Rollover 21–23 | 3 | 2 | 1 | 66.67% | +3R |
| H1 slope | Bearish | 21 | 7 | 14 | 33.33% | 0R |
| H1 slope | Bullish | 17 | 4 | 13 | 23.53% | -5R |
| H1 EMA gap | 0.5–1.0 ATR | 12 | 7 | 5 | 58.33% | +9R |
| H1 EMA gap | 1.0–2.0 ATR | 11 | 2 | 9 | 18.18% | -5R |
| H1 EMA gap | At least 2.0 ATR | 6 | 1 | 5 | 16.67% | -3R |
| H1 EMA gap | Below 0.5 ATR | 9 | 1 | 8 | 11.11% | -6R |
| M15 sweep depth | Below 0.1 ATR | 11 | 0 | 11 | 0.00% | -11R |
| M15 sweep depth | 0.1–0.2 ATR | 6 | 1 | 5 | 16.67% | -3R |
| M15 sweep depth | 0.2–0.4 ATR | 14 | 6 | 8 | 42.86% | +4R |
| M15 sweep depth | At least 0.4 ATR | 7 | 4 | 3 | 57.14% | +5R |
| M15 rejection ratio | 1–3 | 11 | 6 | 5 | 54.55% | +7R |
| M15 rejection ratio | 3–5 | 2 | 1 | 1 | 50.00% | +1R |
| M15 rejection ratio | At least 5 | 12 | 1 | 11 | 8.33% | -9R |
| M15 rejection ratio | Below 1 | 13 | 3 | 10 | 23.08% | -4R |

## What this tells us — and what it does not

1. The current baseline is not robust across the sampled periods: September was notably weak while October was positive. This is a reason to investigate regime sensitivity, not to claim an edge.
2. Shallow M15 sweeps below 0.1 ATR were associated with 11 losses in 11 trades. This is a research hypothesis only; it is not approved as a hard entry filter.
3. H1 EMA separation of 0.5–1.0 ATR and M15 rejection ratio of 1–3 look more constructive in this sample, but the groups are small and partly concentrated in the same windows. They may be correlated with each other and with market conditions.
4. The apparent rollover result is only 3 trades and must not be used to recommend trading rollover.
5. Directional and session splits do not justify a BUY-only or SELL-only rule.

## Material limitations

- Only 38 trades across three separated 12-day samples; this is not enough for reliable regime conclusions.
- The three windows do not represent continuous multi-month history.
- The UTC session buckets are approximate and do not adjust for daylight-saving changes.
- Historical news protection is not applied.
- Commission is reported separately and is not deducted from equity.
- The illustrative stress return is not a fully net broker-executable result.
- Dukascopy quote spreads are not a guarantee of Exness Standard execution costs.
- No live account, live feed, or execution validation exists.

## Decision

**Do not change the production signal engine. Do not activate a sweep, session, direction, or EMA-gap filter.**

Next research phase:
1. Extend the same frozen engine and diagnostic to more months, including both trending and range-bound periods.
2. Freeze candidate hypotheses before opening a fresh, untouched holdout.
3. Report trade counts, costs, net expectancy, profit factor, drawdown, and uncertainty by window.
4. Keep commissions inside the equity curve before any performance claim.
5. Require a materially larger sample and stability across independent windows before considering a controlled demo-only candidate.

A passing workflow means the code ran successfully; it does not mean the strategy is profitable or execution-ready.
