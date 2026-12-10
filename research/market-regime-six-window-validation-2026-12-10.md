# GoldGuard XAUUSD six-window historical validation readout

- Readout date: 2026-12-10
- Repository branch: `provider-proof-dukascopy`
- Source commit: `1c0751d5ea394e0062b13610c06ee8f3d54731f4`
- Multi-window workflow: [run #14](https://github.com/Gold-Guard947/GoldGuard-signals/actions/runs/48475445176) — all six jobs passed
- Extended Bid/Ask and tick consistency: [run #89](https://github.com/Gold-Guard947/GoldGuard-signals/actions/runs/48475445209) — passed
- Engine: GoldGuard Backtest Engine V1.3
- Instrument/provider: XAUUSD / Dukascopy
- Mode: historical simulation only

## Scope and data integrity

Six separate 12-day UTC windows were replayed: May 4–16, June 1–13, July 6–18, August 3–15, September 7–19, and October 19–31 2026 (end dates exclusive).

Each window contains 2,736 M5 candles, 912 M15 candles, and 228 H1 candles. Across the six windows this is 16,416 M5 candles and 20,839,581 synchronized tick records. Every window reported 100% M5 tick-derived spread coverage (2,736/2,736 candles).

The spread input is derived from synchronized Dukascopy Ask-Bid ticks. No broker point size was assumed. These are not Exness quotes and do not establish broker equivalence or guaranteed executable prices.

## Baseline replay results

The baseline includes the historical tick-derived spread, but uses zero slippage and zero commission as explicit test placeholders. Those zero values are not verified broker costs. No historical news filter was applied.

| Window | Trades | Wins | Losses | Win rate | Trade R total | Baseline gross return | Combined illustrative stress gross return |
|---|---:|---:|---:|---:|---:|---:|---:|
| May 4–16 | 10 | 4 | 6 | 40.00% | +2R | +0.9774% | +0.9220% |
| June 1–13 | 14 | 4 | 10 | 28.57% | -2R | -1.0271% | -1.0895% |
| July 6–18 | 20 | 4 | 16 | 20.00% | -8R | -3.9594% | -4.1008% |
| August 3–15 | 3 | 1 | 2 | 33.33% | 0R | -0.0075% | -0.0272% |
| September 7–19 | 21 | 4 | 17 | 19.05% | -9R | -4.4396% | -4.5872% |
| October 19–31 | 14 | 6 | 8 | 42.86% | +4R | +1.9795% | +1.8405% |
| **Total** | **82** | **23** | **59** | **28.05%** | **-13R** | — | — |

The combined trade-level expectancy is -13R / 82 = approximately -0.1585R per trade. With a nominal 1:2 loss-to-win payoff, the theoretical break-even win rate before costs is 33.33%; the observed 28.05% is below that level.

Window percentage returns are deliberately not summed or compounded here. These are separate, non-contiguous samples, each with its own replay equity baseline, not one continuous portfolio history.

## Cost sensitivity

The combined illustrative stress case applies 0.10 price units of adverse slippage per execution side and a $7 per-lot round-turn commission assumption. Commission is reported separately and is not deducted from the risk-normalized percentage equity figures. These are sensitivity assumptions, not verified Exness Standard costs.

Across windows, the stress case worsened each reported gross return. It did not rescue the negative windows. The commission amount must be interpreted separately; no net account-currency performance claim is made.

## Research interpretation

1. The strategy did not demonstrate robust positive performance across the six sampled windows. Four windows had negative baseline gross returns; May and October were positive.
2. The 82-trade pooled result is negative at -13R. This is an important failure signal, not a basis for claiming a profitable edge.
3. July and September are particularly weak samples and need diagnosis before any strategy changes are accepted.
4. August contains only three trades and is too small to carry meaningful weight by itself.
5. Sweep-depth threshold experiments are exploratory. Better-looking subsets at higher thresholds contain very few trades; they are not approved production filters and may reflect selection noise.
6. The current results do not include a historical news block, verified broker-specific slippage, or verified broker-specific commission. Dukascopy feed data cannot be treated as Exness execution data.
7. All workflow checks passing means the data/replay/reporting pipeline completed its checks. It does not mean the trading strategy passed performance validation.

## Decision

**NO-GO for live trading or production signal claims.** Keep GoldGuard in historical research / manual research mode. Keep execution readiness false and do not promote this strategy or add filters to production based on these samples.

## Next research phase

- Preserve this six-window readout as the baseline.
- Inspect trade-level feature diagnostics across all six windows to identify failure modes that recur across months, not just one favorable subset.
- Form candidate hypotheses on a training subset, freeze the rules, and test them on untouched holdout windows.
- Require realistic broker-specific costs, news handling, and a materially larger sample before considering any promotion.
- Report both the original baseline and every candidate variant; do not replace or hide weak results.

---
Generated from the six workflow artifacts and completed job logs. Historical research only; no investment recommendation, broker equivalence, or profitability guarantee.
