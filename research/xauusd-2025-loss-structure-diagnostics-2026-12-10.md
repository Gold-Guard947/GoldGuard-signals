# GoldGuard XAUUSD 2025 Loss-Structure Diagnostics

**Scope:** Retrospective descriptive analysis of the 106 completed baseline trades in the six pre-registered 2025 windows.  
**Source run:** [2025 Cross-Year Baseline Validation](https://github.com/Gold-Guard947/GoldGuard-signals/actions/runs/48479407787)  
**Branch:** `2025-cross-year-baseline-validation`  
**Classification:** Exploratory diagnostics only — not a strategy optimization or validation of any filter.

## 1. Baseline context

Across the six windows the unchanged baseline recorded 106 completed trades: 23 wins and 83 losses, a 21.70% win rate and -37R using the engine's +2R/-1R outcomes. All 83 losing trades exited at stop loss and all 23 winners exited at take profit. This outcome structure reflects the fixed payoff model; it does not establish that the market offers a stable edge.

## 2. Directional breakdown

| Direction / H1 bias | Trades | Wins | Losses | Win rate | R |
|---|---:|---:|---:|---:|---:|
| BUY / bullish bias | 70 | 17 | 53 | 24.29% | -19R |
| SELL / bearish bias | 36 | 6 | 30 | 16.67% | -18R |
| **Total** | **106** | **23** | **83** | **21.70%** | **-37R** |

Both directions were negative. The results do not support simply disabling BUY or SELL signals. Directional composition also varied materially by window: May was predominantly SELL while November was BUY-only. Small per-window direction samples make any directional conclusion unstable.

## 3. Feature averages: winners versus losers

| Feature | Winner mean (n=23) | Loser mean (n=83) | Descriptive difference |
|---|---:|---:|---|
| H1 EMA gap / ATR | 1.4386 | 1.2042 | Winners somewhat higher |
| H1 fast EMA slope / ATR | 0.3121 | 0.2125 | Winners somewhat higher |
| M15 sweep depth / ATR | 0.3591 | 0.3069 | Small difference |
| M15 rejection ratio | 6.6645 | 9.2021 | Losers higher; highly skewed |
| M5 body / range | 0.6162 | 0.6085 | Almost no separation |
| M5 breakout / ATR | 0.2898 | 0.3987 | Losers higher |

These are pooled means of trades from six deliberately separated windows. Feature values may be skewed and are not independent observations. Some values (especially rejection ratio) can become very large when the denominator is small. The differences are hypotheses for further measurement, not thresholds. The earlier 0.40 ATR sweep-depth candidate was already rejected on the November holdout and must remain rejected.

## 4. Entry-hour description (UTC)

| UTC hour band | Trades | Wins | Losses | R |
|---|---:|---:|---:|---:|
| 00:00–03:59 | 10 | 2 | 8 | -6R |
| 04:00–05:59 | 7 | 4 | 3 | +5R |
| 06:00–11:59 | 22 | 8 | 14 | +2R |
| 12:00–15:59 | 31 | 5 | 26 | -16R |
| 16:00–19:59 | 8 | 0 | 8 | -8R |
| 20:00–23:59 | 17 | 3 | 14 | -8R |

The apparent stronger 04:00–05:59 band contains only seven trades. The hour bands are post-hoc groupings and may be affected by the chosen windows, market regime, and trade overlap. They must not be used as a session filter without a new pre-registered, untouched sample.

## 5. Trade clustering

Across the chronological list of 106 trades, the median time between successive signal timestamps was 330 minutes. One adjacent pair was 15 minutes or less apart; 17 adjacent pairs were within 60 minutes. This simple spacing statistic does not detect correlated exposure across overlapping positions or repeated market conditions. A dedicated exposure/concurrency audit is still required before assuming trades are independent.

## 6. What the evidence does and does not say

### Supported observations
- The current baseline lost money in five of six 2025 windows and was -37R overall.
- Both BUY and SELL subsets were negative.
- M5 body-to-range averages were nearly identical for winners and losers, so this feature showed little separation in this pooled sample.
- M15 rejection ratio and M5 breakout/ATR were higher on average among losses, but both distributions are skew-sensitive.
- The 12:00–15:59 UTC band had 31 trades and -16R in these samples; this is descriptive, not a proven time-of-day effect.

### Not supported
- No feature threshold is validated.
- No BUY/SELL side should be disabled based on this analysis.
- No session should be blocked based on these windows.
- No win-rate or profitability guarantee can be inferred.
- No candidate can be promoted to the signal engine or live use from these retrospective comparisons.

## 7. Next research design

Before coding a strategy change, inspect trade-level event sequencing and execution assumptions:

1. Verify that each signal is based only on completed H1/M15/M5 bars and that no future candle or look-ahead data enters the decision.
2. Audit the liquidity-sweep definition, rejection-ratio denominator, and M5 confirmation semantics with hand-checked examples.
3. Audit overlapping/open-position behavior, trade concurrency, and whether a new signal is permitted while a position is already active.
4. Separate market-regime labels (trend, range, volatility expansion/contraction) from the signal features; predefine them without using outcome labels.
5. Only then define one economically motivated candidate on development data and pre-register a later untouched chronological holdout.

No parameters were changed. No new filter is proposed. No changes were made to `main`. Historical research only; no connected news feed, broker-verified costs, live account, or execution readiness.
