# Dukascopy November Holdout Audit — GLP Research Decision

**Decision: Reject the frozen M15_SWEEP_DEPTH_AND_REJECTION_V3 filter. Do not promote it.**

This audit combines the two separately reported, non-overlapping November windows using the published trade logs at 0.05 price-unit slippage per side. These are small research samples, not a statistically sufficient profitability proof.

| UTC window | Strategy | Trades | Wins | Losses | Win rate | Net R | Profit factor (R) |
|---|---|---:|---:|---:|---:|---:|---:|
| Nov 02–13 | Baseline | 12 | 5 | 7 | 41.67% | +2.9257 | 1.4156 |
| Nov 02–13 | Frozen V3 | 4 | 0 | 4 | 0% | -4.0249 | 0.0000 |
| Nov 16–27 | Baseline | 15 | 5 | 10 | 33.33% | -0.0896 | 0.9911 |
| Nov 16–27 | Frozen V3 | 10 | 3 | 7 | 30.00% | -1.0557 | 0.8501 |
| Combined | Baseline | 27 | 10 | 17 | 37.04% | +2.8361 | 1.1658 |
| Combined | Frozen V3 | 14 | 3 | 11 | 21.43% | -5.0806 | 0.5410 |

Combined profit factor is recomputed from the underlying per-trade R multiples (sum of positive R divided by absolute sum of negative R). Combined net R is the sum of the two window net R values.

## Important limitations
- Actual Dukascopy tick-derived spread was used.
- The report explicitly states that commission and a historical economic-news filter were not included.
- Slippage was modeled at 0.05 price units per side for the table above.
- The two holdout windows cover only 24 calendar days in November and have low trade counts.
- This result evaluates the frozen V3 filter, **not GLP V1.0.1**. Do not transfer its metrics to GLP.

## Engineering decision
1. Retire V3 as a candidate; do not tune it on these holdout windows.
2. Keep GLP V1.0.1 isolated on `glp-v1-research`; `main` and live execution remain untouched.
3. Before GLP profitability testing, source and validate a timestamped historical economic calendar. The replay must return WAIT where event coverage is missing or incomplete.
4. Fix the Dukascopy-to-GLP replay adapter contract and verify that strategy-provided entry, stop, and target are not silently overwritten by the generic engine.
5. Run GLP on new untouched date ranges with realistic spread, slippage, commission and conservative fill ordering. Publish trade count, net expectancy, PF, drawdown and all WAIT/rejection reasons.
6. Do not describe software test success as evidence of profitability or readiness for live capital.

**Current status:** V3 rejected. GLP is a software research candidate only. No strategy is approved for live money.
