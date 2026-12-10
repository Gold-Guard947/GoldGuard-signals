# GoldGuard six-window feature stability diagnostic

- Date: 2026-12-10
- Branch: `provider-proof-dukascopy`
- Baseline readout: `research/market-regime-six-window-validation-2026-12-10.md`
- Source workflow: [six-window validation run #14](https://github.com/Gold-Guard947/GoldGuard-signals/actions/runs/48475445176)
- Classification: descriptive post-run diagnostics only; no production filter approval

## Pooled trade-level feature observations

The six window artifacts contain 82 closed trades (23 wins, 59 losses, -13R). Pooled descriptive buckets:

| Feature bucket | Trades | Wins | Losses | Win rate | R total |
|---|---:|---:|---:|---:|---:|
| M15 sweep depth < 0.10 ATR | 24 | 3 | 21 | 12.50% | -15R |
| M15 sweep depth 0.10–0.20 ATR | 19 | 5 | 14 | 26.32% | -4R |
| M15 sweep depth 0.20–0.40 ATR | 23 | 7 | 16 | 30.43% | -2R |
| M15 sweep depth >= 0.40 ATR | 16 | 8 | 8 | 50.00% | +8R |
| H1 EMA gap 0.00–0.50 ATR | 24 | 4 | 20 | 16.67% | -12R |
| H1 EMA gap 0.50–1.00 ATR | 18 | 10 | 8 | 55.56% | +12R |
| H1 EMA gap 1.00–2.00 ATR | 27 | 6 | 21 | 22.22% | -9R |
| H1 EMA gap >= 2.00 ATR | 13 | 3 | 10 | 23.08% | -4R |
| M15 rejection ratio < 1 | 28 | 7 | 21 | 25.00% | -7R |
| M15 rejection ratio 1–3 | 20 | 8 | 12 | 40.00% | +4R |
| M15 rejection ratio 3–5 | 4 | 2 | 2 | 50.00% | +2R |
| M15 rejection ratio >= 5 | 30 | 6 | 24 | 20.00% | -12R |

These are overlapping, retrospective feature buckets, not independent strategy trials. The same trades appear in multiple feature dimensions. The most attractive-looking groups are still small and were identified after examining the completed samples.

## Chronological diagnostic split — not an untouched holdout

For a stability check only, May–July were grouped as an earlier development period and August–October as a later period. This split is **not a true untouched holdout**, because all six windows and their feature patterns have already been inspected.

| Candidate description | May–July | August–October |
|---|---:|---:|
| All baseline trades | 12W / 32L, -8R from 44 trades | 11W / 27L, -5R from 38 trades |
| Sweep depth >= 0.40 ATR | 4W / 5L, +3R from 9 trades | 4W / 3L, +5R from 7 trades |
| Sweep depth >= 0.20 ATR | 5W / 13L, -3R from 18 trades | 10W / 11L, +9R from 21 trades |
| H1 EMA gap 0.50–1.00 ATR | 3W / 3L, +3R from 6 trades | 7W / 5L, +9R from 12 trades |
| M15 rejection ratio 1–3 | 2W / 7L, -3R from 9 trades | 6W / 5L, +7R from 11 trades |

The later split contains some favorable small subsets, but the baseline remains negative in both periods. A seven-trade result cannot establish a reliable filter.

## Window-by-window warning for sweep depth >= 0.40 ATR

| Window | Trades retained | Wins / losses | R total |
|---|---:|---:|---:|
| May | 1 | 1 / 0 | +2R |
| June | 4 | 1 / 3 | -1R |
| July | 4 | 2 / 2 | 0R |
| August | 1 | 0 / 1 | -1R |
| September | 5 | 3 / 2 | +4R |
| October | 1 | 1 / 0 | +2R |

The result is not uniformly positive across windows and depends on very few trades per window. Do not treat >=0.40 ATR as an established edge.

## Research decision and next experiment

- Keep the production strategy and signal engine unchanged.
- Do not add a minimum sweep-depth, EMA-gap, or rejection-ratio gate to production.
- Register a candidate experiment before running it on new data: compare the unchanged baseline against a small, pre-declared set of sweep-depth gates (including no gate and 0.40 ATR) with the exact same signal, entry, stop, target, spread, and replay assumptions.
- Use a genuinely untouched later date range for confirmation; do not choose thresholds after viewing its outcomes.
- Report trade count, win/loss count, R expectancy, drawdown, spread/slippage sensitivity, and month-by-month stability. Reject any candidate whose apparent improvement depends on a tiny sample or one favorable month.
- Add historical news data and broker-specific execution assumptions only when independently sourced and validated.

**Status: research hypothesis only. Execution readiness remains false.**
