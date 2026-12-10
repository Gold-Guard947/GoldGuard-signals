# GoldGuard 11-Window Strategy Family Comparison — 2026-12-10

- Branch: `strategy-family-dev-comparison`
- Workflow: [Run #6 — 11-window comparison](https://github.com/Gold-Guard947/GoldGuard-signals/actions/runs/48502744210)
- Workflow conclusion: SUCCESS; all 11 matrix jobs completed successfully and uploaded their artifacts.
- Classification: retrospective development comparison only; not a holdout and not production approval.
- Execution assumptions: XAUUSD Dukascopy Bid/Ask candles and synchronized M5 tick spreads; next-M5-open entry; 0.05 price-unit adverse slippage per side; fixed 0.01 lot in the comparison harness; 0.5% nominal risk and 1:2 target settings.
- Critical cost caveat: commission is configured as zero/unverified and is not deducted from the reported R. These are price-cost-adjusted R results, not fully net results.

## Pooled results from the 11 workflow job summaries

Pooled trade counts and R below are summed from each job's strategy summary line. The samples are separated windows and do not represent a continuous equity curve. Win/loss totals are trade outcome counts; R is the reported price-cost-adjusted result.

| Strategy family | Trades | Wins | Losses | Win rate | Price-cost-adjusted R |
|---|---:|---:|---:|---:|---:|
| Existing SMC/ICT baseline | 172 | 45 | 127 | 26.16% | -38.9664R |
| Trend-pullback | 89 | 28 | 61 | 31.46% | -5.7258R |
| Mean-reversion | 18 | 5 | 13 | 27.78% | -3.2046R |
| Volatility-breakout | 20 | 5 | 15 | 25.00% | -5.1292R |

Expectancy (R per trade, descriptive pooled arithmetic):
- SMC/ICT baseline: approximately -0.2265R/trade.
- Trend-pullback: approximately -0.0643R/trade.
- Mean-reversion: approximately -0.1780R/trade.
- Volatility-breakout: approximately -0.2565R/trade.

None of the four families was positive in the expanded 11-window sample at the selected 0.05 slippage setting. Trend-pullback remains less negative than the other families in this pooled sample, but it is not profitable on this evidence and must not be called a winner.

## Per-window trend-pullback results

| Window | Wins/Losses | Trades | Price-cost-adjusted R |
|---|---:|---:|---:|
| Aug 3–15 2026 | 1/6 | 7 | -4.0357R |
| Mar 3–17 2025 | 1/9 | 10 | -7.0953R |
| Oct 19–31 2026 | 6/11 | 17 | +0.8797R |
| Sep 7–19 2026 | 3/4 | 7 | +1.9475R |
| May 5–19 2025 | 2/4 | 6 | -0.0529R |
| Jan 6–20 2025 | 1/5 | 6 | -3.0871R |
| Nov 2–14 2026 | 3/4 | 7 | +1.9614R |
| Sep 1–15 2025 | 3/6 | 9 | -0.0782R |
| Nov 3–17 2025 | 2/4 | 6 | -0.0350R |
| Nov 16–28 2026 | 3/3 | 6 | +2.9623R |
| Jul 7–21 2025 | 3/5 | 8 | +0.9075R |

Trend-pullback was positive in only four of eleven windows and negative in seven. Its earlier five-window positive result did not survive this wider sample, demonstrating why the original five windows were insufficient to select a candidate.

## Interpretation and decision

1. The expanded sample materially weakens the case for trend-pullback. It is the least negative family by pooled R, but still loses 5.73R over 89 trades before commission.
2. The baseline is substantially negative across these windows, consistent with earlier diagnostics.
3. Mean-reversion and volatility-breakout have low trade counts and negative pooled R. No family merits promotion.
4. The 11 windows are not independent untouched holdout data: six 2025 windows and five 2026 windows have already been examined in earlier research. This comparison is development evidence only.
5. The fixed 0.01 lot harness does not prove that the engine enforces 0.5% cash risk. The new risk-sizing module is isolated and tested, not yet integrated into the backtest engine.
6. No result is commission-net, and Dukascopy quote history is not an Exness fill record.

**Decision: reject all four families for deployment on current evidence. Do not promote trend-pullback. Do not modify `main`.**

## Risk sizing module validation checkpoint

The separate `risk-sizing.js` module was added as a pure research calculator. It requires explicit equity, risk percent, stop distance, tick size, account-currency tick value, broker volume limits/step, round-turn commission, currency identifiers, and an explicit commission conversion rate. It rounds volume down and fails closed when required inputs are missing or the minimum volume would exceed the risk budget.

The dedicated GitHub Actions workflow [Risk Sizing Unit Tests run #2](https://github.com/Gold-Guard947/GoldGuard-signals/actions/runs/48512810261) completed successfully: **17 passed, 0 failed**.

This module is not yet connected to the backtest engine. The 17 passing tests establish the calculator's tested arithmetic and rejection behavior for supplied inputs; they do not verify actual Exness contract specifications or execution costs.

## Next controlled engineering steps

1. Add independently verified XAUUSD contract metadata and account-currency tick value; do not guess Exness specifications.
2. Add a trade-level P/L ledger that reconciles gross price P/L, commission, FX conversion, net P/L, risk cash, and net R.
3. Integrate position sizing only behind explicit validated instrument metadata, with missing data failing closed.
4. Add regression tests proving the backtest's equity curve and drawdown use net P/L.
5. Rerun existing regression suites and strategy comparisons with the new accounting engine.
6. Only after that, freeze a candidate and preregister a genuinely untouched chronological holdout.

Research remains historical/manual only. No live market feed, broker connection, or automated execution is enabled.
