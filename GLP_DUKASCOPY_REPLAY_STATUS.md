# GLP + Dukascopy Replay Status — 2026-12-09

## Decision

**GLP has not yet been performance-tested on the real Dukascopy dataset with a verified historical economic-news calendar.** The new integration test is deliberately fail-closed: it sends real Dukascopy XAUUSD candles and tick-derived M5 spreads through the GLP backtest engine while no reviewed news calendar is connected. The expected result is zero trades and WAIT decisions.

## Existing real Dukascopy evidence

The latest extended provider artifact on branch `provider-proof-dukascopy` was generated for 2026-10-19 inclusive to 2026-10-31 exclusive (UTC), using dukascopy-node 1.52.0.

- H1 Bid/Ask: 228 aligned candles.
- M15 Bid/Ask: 912 aligned candles.
- M5 Bid/Ask: 2,736 aligned candles.
- Synchronized tick quotes: 3,419,184.
- M5 candles with tick-derived spread: 100% (2,736/2,736).
- Tick spread median: 0.527 price units; p95: 0.610; p99: 0.938; maximum: 5.818.
- No broker point size was inferred. Dukascopy quote spreads are not assumed to equal Exness execution spreads.

The existing generic Backtest Engine V1.3 report on that data recorded 14 trades, 6 wins and 8 losses. **This is not a GLP result.** It explicitly had no historical news filter, zero slippage and zero commission placeholders. It must not be represented as net or broker-verified performance.

## New GLP integration

- `dukascopy-historical-bridge.js` now exposes `buildGlpReplayInput`, which preserves Dukascopy candles, explicit execution-cost settings, a timestamped news callback, and source metadata.
- If no historical news calendar is supplied, the callback returns `verified:false` and `coverage:"incomplete"` for every timestamp. The GLP engine must therefore WAIT.
- The new `test-dukascopy-glp-replay-fail-closed.js` checks real downloaded candle/tick files, full M5 spread coverage, timestamped news lookups, zero trades without news evidence, and execution readiness remaining false.
- `.github/workflows/dukascopy-glp-fail-closed.yml` downloads the October 19–31 historical data and runs that test, then uploads a fail-closed report and source data.

## CI status

The GLP unit/safety workflow run #33 passed all seven test commands plus the new replay script syntax check. This is a software/contract test only; it did not execute the new full historical-data download workflow.

## Required next gate

Run the manual workflow `GoldGuard GLP Real Dukascopy Fail-Closed Replay` from GitHub Actions on branch `glp-v1-research`. Inspect the generated artifact and confirm that all GLP decision timestamps are queried and no trade can pass while calendar coverage is missing.

Only after a genuine, authorized, independently reviewed historical economic-calendar export is available should a separate news-aware GLP holdout replay be run. The importer’s internal hashes and pagination checks are integrity checks, not independent proof of provider authenticity or completeness.

No parameters are being tuned against the October data. No strategy is approved for live capital. Manual MT5/demo research only.
