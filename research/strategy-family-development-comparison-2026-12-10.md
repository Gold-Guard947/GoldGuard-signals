# GoldGuard XAUUSD Strategy-Family Development Comparison

Date: 2026-12-10  
Branch: `strategy-family-dev-comparison`  
Workflow: [Run #3 — five-window strategy-family comparison](https://github.com/Gold-Guard947/GoldGuard-signals/actions/runs/48493193340)  
Classification: exploratory development comparison only. No strategy approved for production, demo, or live use.

## Executive result

Five previously examined 2026 development windows were replayed with four strategy families on the same XAUUSD historical Bid/Ask candles and synchronized tick-derived M5 spreads. All five workflow jobs passed and uploaded artifacts. This is evidence that the comparison pipeline executed; it is not evidence of a profitable or reliable trading edge.

Windows (UTC, end exclusive):
- 2026-08-03 to 2026-08-15
- 2026-09-07 to 2026-09-19
- 2026-10-19 to 2026-10-31
- 2026-11-02 to 2026-11-14
- 2026-11-16 to 2026-11-28

The windows are not a fresh holdout. They overlap prior baseline analysis and the November candidate holdout. They are for development diagnostics only.

## Pooled results

Pooled values below are calculated from the five per-window trade logs. Profit factor is total positive R divided by absolute total negative R. Net R is price-based R after spread and slippage in the execution engine; monetary commission is not deducted.

### 0.05 price-unit adverse slippage per side

| Strategy family | Trades | Wins | Losses | Win rate | Pooled PF | Pooled R |
|---|---:|---:|---:|---:|---:|---:|
| Existing SMC/ICT baseline | 65 | 21 | 44 | 32.31% | 0.944 | -2.478R |
| Trend-pullback | 44 | 16 | 28 | 36.36% | 1.132 | +3.715R |
| Mean-reversion | 4 | 2 | 2 | 50.00% | 1.978 | +1.971R |
| Volatility-breakout | 10 | 3 | 7 | 30.00% | 0.851 | -1.046R |

### Slippage sensitivity

| Strategy family | Slippage 0.00: trades / R / PF | Slippage 0.05: trades / R / PF | Slippage 0.10: trades / R / PF |
|---|---|---|---|
| Existing SMC/ICT baseline | 65 / -2.000R / 0.955 | 65 / -2.478R / 0.944 | 65 / -2.946R / 0.934 |
| Trend-pullback | 44 / +7.000R / 1.259 | 44 / +3.715R / 1.132 | 44 / +0.435R / 1.015 |
| Mean-reversion | 4 / +2.000R / 2.000 | 4 / +1.971R / 1.978 | 4 / +1.941R / 1.956 |
| Volatility-breakout | 10 / -1.000R / 0.857 | 10 / -1.046R / 0.851 | 10 / -1.091R / 0.846 |

The trend-pullback family's apparent edge deteriorates materially as slippage increases: from +7R with zero slippage to +0.435R at 0.10 per side, before monetary commission. Its weakest window (Aug 3–15) was 1 win / 6 losses and -4.036R at 0.05 slippage. It is not yet robust.

Mean-reversion's +1.971R is based on only four trades. That sample is far too small to infer an edge. The other two families were negative at the 0.05 slippage setting.

## Per-window results at 0.05 slippage

| Window start | SMC/ICT (trades, R) | Trend-pullback (trades, R) | Mean-reversion (trades, R) | Volatility-breakout (trades, R) |
|---|---:|---:|---:|---:|
| Aug 3 | 3, -0.020R | 7, -4.036R | 0, 0R | 0, 0R |
| Sep 7 | 21, -9.155R | 7, +1.948R | 1, +1.994R | 3, -0.014R |
| Oct 19 | 14, +3.862R | 17, +0.880R | 2, +0.984R | 2, +0.990R |
| Nov 2 | 12, +2.926R | 7, +1.961R | 0, 0R | 1, -1.008R |
| Nov 16 | 15, -0.090R | 6, +2.962R | 1, -1.007R | 4, -1.014R |

A zero-trade window is not a win or evidence of safety; it means that the family did not generate a completed trade in that sample.

## Execution and research limitations

- Tick-derived M5 spread coverage was 100% in all five windows.
- The execution engine used next-M5-open entries, historical spread, configured adverse slippage, and conservative SL-first / gap handling.
- Commission was explicitly set to zero as an unverified placeholder. It is not included in the reported R or equity results.
- The 0.05 and 0.10 slippage values are stress assumptions, not broker-measured Exness fills.
- Dukascopy historical quotes are not Exness Standard execution records.
- Historical news protection was not applied; the test passed `newsBlocked: false` throughout.
- The family rules are exploratory implementations, not yet independently verified against hand-labelled chart examples.
- The five windows are small, separated, and previously examined. They cannot serve as an untouched holdout.
- The report's win rate and R are gross of monetary commission; do not interpret them as net account performance.

## Decision

**No strategy family is approved. Do not change `main`, the phone signal engine, or dashboard defaults.**

Trend-pullback is the only family with a modest positive pooled result at the middle slippage setting, but the margin nearly disappears under the higher slippage stress and one development window is materially negative. Its current evidence is insufficient for promotion. Mean-reversion has too few trades to assess. The baseline and volatility-breakout remain negative in the pooled sample.

## Next phase

1. Independently audit the signal timing, stop placement, and quote-side semantics for every family, including hand-checked examples.
2. Fix commission accounting and replace the zero placeholder with a transparent, configurable monetary cost model; report when commission cannot be converted to account risk currency.
3. Expand chronological development samples without tuning on the eventual holdout.
4. If a candidate survives those checks, freeze its exact rules and pre-register a new, untouched chronological holdout before opening its results.
5. Require positive net expectancy after realistic costs, adequate trade count, acceptable drawdown, and consistency across multiple independent windows before any demo consideration.

No live feed, broker account connection, or automated execution is enabled. GoldGuard remains historical research / manual research mode.
